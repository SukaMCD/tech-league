import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import {
  CreateRunRequestSchema,
  type AuditRunStatus,
  type AuditRunSummary,
  type AuditRunTotals,
  type PlanStep,
} from "../../shared/types";
import { getDb } from "../db";
import { auditRuns, importBatches } from "../db/schema";
import { writeAuditLog } from "../db/seed-service";
import { executeAuditRun, getAuditRunDetail } from "../agent/orchestrator";
import {
  checkRunRateLimit,
  extractClientIp,
  hashClientIp,
} from "../services/rate-limit";

export const runRoutes = new Hono<{ Bindings: Env }>();

runRoutes.get("/api/runs", async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(auditRuns)
    .orderBy(desc(auditRuns.createdAt))
    .limit(20);

  const runs: AuditRunSummary[] = rows.map((r) => ({
    id: r.id,
    batchId: r.batchId,
    instruction: r.instruction,
    status: r.status as AuditRunStatus,
    plan: r.planJson ? (JSON.parse(r.planJson) as PlanStep[]) : [],
    totals: r.totalsJson ? (JSON.parse(r.totalsJson) as AuditRunTotals) : null,
    stepCount: r.stepCount,
    createdAt: r.createdAt,
  }));

  return c.json({ runs });
});

runRoutes.post("/api/runs", async (c) => {
  const db = getDb(c.env.DB);
  const rawBody: unknown = await c.req.json().catch(() => null);
  const parsed = CreateRunRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return c.json(
      {
        error: "Payload audit run tidak valid.",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const { batchId, instruction, referenceDate, execute } = parsed.data;

  const [batch] = await db
    .select()
    .from(importBatches)
    .where(eq(importBatches.id, batchId))
    .limit(1);

  if (!batch) {
    return c.json({ error: `Batch '${batchId}' tidak ditemukan.` }, 404);
  }

  const clientIpHash = await hashClientIp(extractClientIp(c.req.raw.headers));
  const rateCheck = await checkRunRateLimit(db, c.env, clientIpHash);
  c.header("X-RateLimit-Limit", String(rateCheck.limit));
  c.header("X-RateLimit-Remaining", String(rateCheck.remaining));
  c.header("X-RateLimit-Reset", rateCheck.resetAt);

  if (!rateCheck.allowed) {
    await writeAuditLog(db, {
      actor: "system",
      event: "rate_limit_exceeded",
      refType: "rate_limit",
      refId: clientIpHash,
      after: {
        limit: rateCheck.limit,
        used: rateCheck.used,
        resetAt: rateCheck.resetAt,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
    });
    c.header("Retry-After", String(rateCheck.retryAfterSeconds));
    return c.json(
      {
        error: `Batas ${rateCheck.limit} audit run per jam tercapai. Silakan coba lagi dalam ${Math.ceil(rateCheck.retryAfterSeconds / 60)} menit.`,
        rateLimit: {
          limit: rateCheck.limit,
          remaining: 0,
          resetAt: rateCheck.resetAt,
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
      },
      429,
    );
  }

  const runId = `run_${crypto.randomUUID().slice(0, 10)}`;
  const createdAt = new Date().toISOString();

  await db.insert(auditRuns).values({
    id: runId,
    batchId,
    instruction,
    status: "running",
    planJson: JSON.stringify([]),
    totalsJson: null,
    stepCount: 0,
    createdAt,
  });

  await writeAuditLog(db, {
    actor: "user",
    event: "audit_run_started",
    refType: "audit_run",
    refId: runId,
    after: { batchId, instruction, clientIpHash },
  });

  c.header("X-RateLimit-Remaining", String(Math.max(0, rateCheck.remaining - 1)));

  if (execute) {
    const detail = await executeAuditRun({
      db,
      env: c.env,
      runId,
      referenceDate,
    });
    return c.json(detail, 201);
  }

  return c.json(
    {
      id: runId,
      batchId,
      instruction,
      status: "running" as const,
      streamUrl: `/api/runs/${runId}/stream${
        referenceDate ? `?referenceDate=${encodeURIComponent(referenceDate)}` : ""
      }`,
      createdAt,
    },
    201,
  );
});

runRoutes.get("/api/runs/:id", async (c) => {
  const db = getDb(c.env.DB);
  const runId = c.req.param("id");
  const detail = await getAuditRunDetail(db, runId);

  if (!detail) {
    return c.json({ error: `Audit run '${runId}' tidak ditemukan.` }, 404);
  }

  return c.json(detail);
});

runRoutes.get("/api/runs/:id/stream", async (c) => {
  const db = getDb(c.env.DB);
  const runId = c.req.param("id");
  const referenceDate = c.req.query("referenceDate");

  const existing = await getAuditRunDetail(db, runId);
  if (!existing) {
    return c.json({ error: `Audit run '${runId}' tidak ditemukan.` }, 404);
  }

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: "status",
      data: JSON.stringify({
        runId,
        status: existing.status,
        plan: existing.plan,
      }),
    });

    // If this run hasn't executed yet, execute live while streaming each step
    if (existing.status === "running" && existing.stepCount === 0) {
      const finalDetail = await executeAuditRun({
        db,
        env: c.env,
        runId,
        referenceDate,
        onStep: async (step) => {
          await stream.writeSSE({
            id: String(step.seq),
            event: "step",
            data: JSON.stringify(step),
          });
        },
      });

      await stream.writeSSE({
        event: "status",
        data: JSON.stringify({
          runId,
          status: finalDetail.status,
          plan: finalDetail.plan,
          totals: finalDetail.totals,
          casesCount: finalDetail.cases.length,
          pendingApprovals: finalDetail.proposedActions.filter(
            (a) => a.status === "pending",
          ).length,
        }),
      });

      await stream.writeSSE({
        event: "done",
        data: JSON.stringify({ runId, status: finalDetail.status }),
      });
      return;
    }

    // Otherwise replay persisted steps from D1
    for (const step of existing.steps) {
      await stream.writeSSE({
        id: String(step.seq),
        event: "step",
        data: JSON.stringify(step),
      });
    }

    await stream.writeSSE({
      event: "done",
      data: JSON.stringify({
        runId,
        status: existing.status,
        totals: existing.totals,
      }),
    });
  });
});
