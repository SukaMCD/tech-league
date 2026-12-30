import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import {
  ActionDecisionRequestSchema,
  type ActionDecisionResponse,
  type ActionExecutionResult,
  type CaseVerdict,
  type Channel,
  type EnrichedProposedAction,
  type LeakageCategory,
  type ProposedActionStatus,
  type ProposedActionType,
  type RiskLevel,
} from "../../shared/types";
import { getDb } from "../db";
import {
  agentSteps,
  auditRuns,
  cases,
  proposedActions,
} from "../db/schema";
import { writeAuditLog } from "../db/seed-service";
import { replanAfterRejection } from "../agent/orchestrator";
import {
  decideRefundExecutor,
  sendNotificationExecutor,
  submitDisputeTicketExecutor,
} from "../services/executors";

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const actionRoutes = new Hono<{ Bindings: Env }>();

actionRoutes.get("/api/actions", async (c) => {
  const db = getDb(c.env.DB);
  const statusFilter = c.req.query("status");
  const runIdFilter = c.req.query("runId");

  const conditions = [];
  if (statusFilter) {
    conditions.push(eq(proposedActions.status, statusFilter));
  }
  if (runIdFilter) {
    conditions.push(eq(proposedActions.runId, runIdFilter));
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(proposedActions)
          .where(and(...conditions))
      : await db.select().from(proposedActions);

  const allCases = await db.select().from(cases);
  const caseMap = new Map(allCases.map((cs) => [cs.id, cs]));

  const actions: EnrichedProposedAction[] = rows.reverse().map((a) => {
    const linked = a.caseId ? caseMap.get(a.caseId) : undefined;
    return {
      id: a.id,
      runId: a.runId,
      caseId: a.caseId,
      actionType: a.actionType as ProposedActionType,
      payload: safeParseJson<Record<string, unknown>>(a.payloadJson, {}),
      rationale: a.rationale,
      riskLevel: a.riskLevel as RiskLevel,
      status: a.status as ProposedActionStatus,
      decidedBy: a.decidedBy,
      decidedAt: a.decidedAt,
      decisionNote: a.decisionNote,
      editedPayload: safeParseJson<Record<string, unknown> | null>(
        a.editedPayloadJson,
        null,
      ),
      caseSummary: linked
        ? {
            id: linked.id,
            category: linked.category as LeakageCategory,
            orderId: linked.orderId,
            returnId: linked.returnId,
            expectedAmount: linked.expectedAmount,
            actualAmount: linked.actualAmount,
            lossAmount: linked.lossAmount,
            verdict: linked.verdict as CaseVerdict,
            status: linked.status,
          }
        : null,
      pdfPreviewUrl: linked ? `/api/cases/${linked.id}/pdf` : null,
    };
  });

  const pendingCount = actions.filter((a) => a.status === "pending").length;
  return c.json({ actions, pendingCount });
});

actionRoutes.post("/api/actions/:id/decision", async (c) => {
  const db = getDb(c.env.DB);
  const actionId = c.req.param("id");
  const rawBody: unknown = await c.req.json().catch(() => null);
  const parsed = ActionDecisionRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return c.json(
      {
        error: "Keputusan approval tidak valid.",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const [action] = await db
    .select()
    .from(proposedActions)
    .where(eq(proposedActions.id, actionId))
    .limit(1);

  if (!action) {
    return c.json({ error: `Aksi '${actionId}' tidak ditemukan.` }, 404);
  }

  if (action.status !== "pending") {
    return c.json(
      {
        error: `Aksi '${actionId}' sudah diproses dengan status '${action.status}'.`,
      },
      409,
    );
  }

  const { decision, note, edited_payload } = parsed.data;
  const originalPayload = safeParseJson<Record<string, unknown>>(
    action.payloadJson,
    {},
  );
  const decidedAt = new Date().toISOString();

  // =========================================================================
  // BRANCH 1: REJECT -> trigger genuine LLM Re-planning
  // =========================================================================
  if (decision === "reject") {
    const rejectionReason = note!;
    await db
      .update(proposedActions)
      .set({
        status: "rejected",
        decidedBy: "owner-demo",
        decidedAt,
        decisionNote: rejectionReason,
      })
      .where(eq(proposedActions.id, actionId));

    await writeAuditLog(db, {
      actor: "user",
      event: "action_rejected",
      refType: "proposed_action",
      refId: actionId,
      before: { status: "pending", payload: originalPayload },
      after: { status: "rejected", reason: rejectionReason },
    });

    const replan = await replanAfterRejection({
      db,
      env: c.env,
      runId: action.runId,
      actionId,
      rejectionReason,
    });

    const response: ActionDecisionResponse = {
      actionId,
      decision: "reject",
      status: "rejected",
      replan,
    };
    return c.json(response);
  }

  // =========================================================================
  // BRANCH 2: APPROVE or MODIFY -> Run Server-Only Executors
  // =========================================================================
  const effectivePayload: Record<string, unknown> =
    decision === "modify" && edited_payload
      ? { ...originalPayload, ...edited_payload }
      : originalPayload;

  await db
    .update(proposedActions)
    .set({
      status: decision === "modify" ? "modified" : "approved",
      decidedBy: "owner-demo",
      decidedAt,
      decisionNote: note ?? null,
      editedPayloadJson:
        decision === "modify" && edited_payload
          ? JSON.stringify(effectivePayload)
          : null,
    })
    .where(eq(proposedActions.id, actionId));

  await writeAuditLog(db, {
    actor: "user",
    event: decision === "modify" ? "action_modified" : "action_approved",
    refType: "proposed_action",
    refId: actionId,
    before: { status: "pending", payload: originalPayload },
    after: {
      status: decision === "modify" ? "modified" : "approved",
      payload: effectivePayload,
      note: note ?? null,
    },
  });

  // Persist human_decision + execution steps into agent_steps
  const [lastStep] = await db
    .select({ seq: agentSteps.seq })
    .from(agentSteps)
    .where(eq(agentSteps.runId, action.runId))
    .orderBy(desc(agentSteps.seq))
    .limit(1);
  let seq = (lastStep?.seq ?? 0) + 1;

  await db.insert(agentSteps).values({
    id: `step_${crypto.randomUUID().slice(0, 10)}`,
    runId: action.runId,
    seq,
    type: "human_decision",
    name: `${decision}_action`,
    inputJson: JSON.stringify({
      actionId,
      decision,
      note: note ?? null,
      editedPayload: decision === "modify" ? effectivePayload : null,
    }),
    outputJson: null,
    durationMs: 0,
    createdAt: decidedAt,
  });

  const execStart = Date.now();
  let execution: ActionExecutionResult;

  try {
    if (action.actionType === "submit_dispute") {
      const targetCaseId =
        action.caseId ??
        (Array.isArray(effectivePayload.caseIds)
          ? String(effectivePayload.caseIds[0])
          : "");
      const [caseRow] = targetCaseId
        ? await db
            .select()
            .from(cases)
            .where(eq(cases.id, targetCaseId))
            .limit(1)
        : [];

      const rawChannel = String(effectivePayload.channel ?? "shopee");
      const channel: Channel =
        rawChannel === "tokopedia" || rawChannel === "tiktok"
          ? rawChannel
          : "shopee";

      // Use user's edited amount on modify, otherwise authoritative server case loss
      const amount =
        decision === "modify" && typeof effectivePayload.amount === "number"
          ? Math.max(1, Math.round(effectivePayload.amount))
          : caseRow?.lossAmount ??
            Math.max(1, Number(effectivePayload.amount ?? 0));

      const reason =
        typeof effectivePayload.reason === "string" &&
        effectivePayload.reason.trim().length > 0
          ? effectivePayload.reason.trim()
          : action.rationale;

      execution = await submitDisputeTicketExecutor({
        db,
        env: c.env,
        actionId,
        caseId: targetCaseId,
        channel,
        amount,
        reason,
      });
    } else if (action.actionType === "decide_refund") {
      const returnId = String(
        effectivePayload.return_id ?? effectivePayload.returnId ?? "",
      );
      const refundDecision =
        effectivePayload.decision === "accept" ? "accept" : "reject";
      const reason =
        typeof effectivePayload.reason === "string"
          ? effectivePayload.reason
          : note;

      execution = await decideRefundExecutor({
        db,
        env: c.env,
        actionId,
        caseId: action.caseId,
        returnId,
        decision: refundDecision,
        note: reason,
      });
    } else {
      const notifs = await sendNotificationExecutor({
        db,
        env: c.env,
        actionId,
        subject: String(
          effectivePayload.subject ?? "Notifikasi Audit Settleprofit",
        ),
        message: String(effectivePayload.message ?? action.rationale),
      });
      execution = { notifications: notifs };
    }

    await db
      .update(proposedActions)
      .set({ status: "executed" })
      .where(eq(proposedActions.id, actionId));

    seq += 1;
    await db.insert(agentSteps).values({
      id: `step_${crypto.randomUUID().slice(0, 10)}`,
      runId: action.runId,
      seq,
      type: "execution",
      name: `execute_${action.actionType}`,
      inputJson: JSON.stringify(effectivePayload),
      outputJson: JSON.stringify(execution),
      durationMs: Date.now() - execStart,
      createdAt: new Date().toISOString(),
    });

    // If no pending actions remain for this run, mark audit_runs completed
    const remainingPending = await db
      .select({ id: proposedActions.id })
      .from(proposedActions)
      .where(
        and(
          eq(proposedActions.runId, action.runId),
          eq(proposedActions.status, "pending"),
        ),
      );

    await db
      .update(auditRuns)
      .set({
        stepCount: seq,
        ...(remainingPending.length === 0 ? { status: "completed" } : {}),
      })
      .where(eq(auditRuns.id, action.runId));

    const response: ActionDecisionResponse = {
      actionId,
      decision,
      status: "executed",
      execution,
    };
    return c.json(response);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Eksekutor gagal dijalankan.";
    await db
      .update(proposedActions)
      .set({ status: "failed", decisionNote: msg })
      .where(eq(proposedActions.id, actionId));

    await writeAuditLog(db, {
      actor: "system",
      event: "action_execution_failed",
      refType: "proposed_action",
      refId: actionId,
      after: { error: msg },
    });

    return c.json({ error: msg, status: "failed" }, 500);
  }
});
