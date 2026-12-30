import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import type {
  AuditActor,
  AuditLogEntry,
  AuditRunStatus,
  AuditRunSummary,
  AuditRunTotals,
  Channel,
  DashboardSummaryResponse,
  LeakageCategory,
  PlanStep,
} from "../../shared/types";
import { getDb } from "../db";
import {
  auditLogs,
  auditRuns,
  cases,
  disputeTickets,
  importBatches,
  proposedActions,
} from "../db/schema";

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const dashboardRoutes = new Hono<{ Bindings: Env }>();

dashboardRoutes.get("/api/dashboard/summary", async (c) => {
  const db = getDb(c.env.DB);

  const [batches, runRows, caseRows, actionRows, ticketRows] =
    await Promise.all([
      db.select().from(importBatches),
      db
        .select()
        .from(auditRuns)
        .orderBy(desc(auditRuns.createdAt))
        .limit(10),
      db.select().from(cases),
      db
        .select({
          id: proposedActions.id,
          status: proposedActions.status,
        })
        .from(proposedActions),
      db
        .select({
          id: disputeTickets.id,
          amount: disputeTickets.amount,
        })
        .from(disputeTickets),
    ]);

  const categoryTotals: Record<
    LeakageCategory,
    { count: number; lossAmount: number }
  > = {
    L1: { count: 0, lossAmount: 0 },
    L2: { count: 0, lossAmount: 0 },
    L3: { count: 0, lossAmount: 0 },
    L4: { count: 0, lossAmount: 0 },
  };

  const channelTotals: Record<Channel, { count: number; lossAmount: number }> =
    {
      shopee: { count: 0, lossAmount: 0 },
      tokopedia: { count: 0, lossAmount: 0 },
      tiktok: { count: 0, lossAmount: 0 },
    };

  let totalLossDetected = 0;

  for (const cs of caseRows) {
    totalLossDetected += cs.lossAmount;
    const cat = cs.category as LeakageCategory;
    if (cat in categoryTotals) {
      categoryTotals[cat].count += 1;
      categoryTotals[cat].lossAmount += cs.lossAmount;
    }

    const ev = safeParseJson<{ channel?: string }>(cs.evidenceJson, {});
    const ch = (ev.channel ?? "shopee") as Channel;
    if (ch in channelTotals) {
      channelTotals[ch].count += 1;
      channelTotals[ch].lossAmount += cs.lossAmount;
    }
  }

  const recentRuns: AuditRunSummary[] = runRows.map((r) => ({
    id: r.id,
    batchId: r.batchId,
    instruction: r.instruction,
    status: r.status as AuditRunStatus,
    plan: safeParseJson<PlanStep[]>(r.planJson, []),
    totals: safeParseJson<AuditRunTotals | null>(r.totalsJson, null),
    stepCount: r.stepCount,
    createdAt: r.createdAt,
  }));

  const summary: DashboardSummaryResponse = {
    totalBatches: batches.length,
    totalOrdersImported: batches.reduce((s, b) => s + b.rowCount, 0),
    totalRuns: runRows.length,
    totalCases: caseRows.length,
    totalLossDetected,
    totalClaimedAmount: ticketRows.reduce((s, t) => s + t.amount, 0),
    pendingApprovalsCount: actionRows.filter((a) => a.status === "pending")
      .length,
    submittedTicketsCount: ticketRows.length,
    byCategory: (["L1", "L2", "L3", "L4"] as LeakageCategory[]).map((cat) => ({
      category: cat,
      ...categoryTotals[cat],
    })),
    byChannel: (["shopee", "tokopedia", "tiktok"] as Channel[]).map((ch) => ({
      channel: ch,
      ...channelTotals[ch],
    })),
    recentRuns,
  };

  return c.json(summary);
});

dashboardRoutes.get("/api/audit-logs", async (c) => {
  const db = getDb(c.env.DB);
  const limitParam = Number(c.req.query("limit") ?? "100");
  const limit = Number.isFinite(limitParam)
    ? Math.max(1, Math.min(200, Math.floor(limitParam)))
    : 100;
  const actorFilter = c.req.query("actor")?.trim();
  const refTypeFilter = c.req.query("refType")?.trim();
  const searchFilter = c.req.query("search")?.trim().toLowerCase();

  const conditions = [];
  if (actorFilter && ["agent", "user", "system"].includes(actorFilter)) {
    conditions.push(eq(auditLogs.actor, actorFilter));
  }
  if (refTypeFilter) {
    conditions.push(eq(auditLogs.refType, refTypeFilter));
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(auditLogs)
          .where(and(...conditions))
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit)
      : await db
          .select()
          .from(auditLogs)
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit);

  const logs: AuditLogEntry[] = rows
    .filter((r) => {
      if (!searchFilter) return true;
      const haystack = `${r.event} ${r.refId} ${r.refType} ${r.actor}`.toLowerCase();
      return haystack.includes(searchFilter);
    })
    .map((r) => ({
      id: r.id,
      actor: r.actor as AuditActor,
      event: r.event,
      refType: r.refType,
      refId: r.refId,
      before: safeParseJson(r.beforeJson, null),
      after: safeParseJson(r.afterJson, null),
      createdAt: r.createdAt,
    }));

  return c.json({ logs, total: logs.length });
});
