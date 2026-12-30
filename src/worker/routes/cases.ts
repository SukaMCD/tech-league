import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import { getDb } from "../db";
import {
  cases,
  disputeTickets,
  orders,
  returns,
  skuMaster,
} from "../db/schema";
import { buildCasePdfBytes } from "../services/executors";

export const caseRoutes = new Hono<{ Bindings: Env }>();

caseRoutes.get("/api/cases/:id", async (c) => {
  const db = getDb(c.env.DB);
  const caseId = c.req.param("id");

  const [caseRow] = await db
    .select()
    .from(cases)
    .where(eq(cases.id, caseId))
    .limit(1);

  if (!caseRow) {
    return c.json({ error: `Kasus '${caseId}' tidak ditemukan.` }, 404);
  }

  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderId, caseRow.orderId))
    .orderBy(desc(orders.id))
    .limit(1);

  const [skuRow] = orderRow
    ? await db
        .select()
        .from(skuMaster)
        .where(eq(skuMaster.sku, orderRow.sku))
        .limit(1)
    : [];

  const [returnRow] = caseRow.returnId
    ? await db
        .select()
        .from(returns)
        .where(eq(returns.returnId, caseRow.returnId))
        .orderBy(desc(returns.id))
        .limit(1)
    : [];

  const [ticketRow] = await db
    .select({
      id: disputeTickets.id,
      caseId: disputeTickets.caseId,
      channel: disputeTickets.channel,
      amount: disputeTickets.amount,
      reason: disputeTickets.reason,
      status: disputeTickets.status,
      pdfKey: disputeTickets.pdfKey,
      createdAt: disputeTickets.createdAt,
    })
    .from(disputeTickets)
    .where(eq(disputeTickets.caseId, caseId))
    .orderBy(desc(disputeTickets.createdAt))
    .limit(1);

  let evidence: Record<string, unknown> = {};
  try {
    evidence = JSON.parse(caseRow.evidenceJson) as Record<string, unknown>;
  } catch {
    evidence = {};
  }

  return c.json({
    case: {
      id: caseRow.id,
      runId: caseRow.runId,
      category: caseRow.category,
      orderId: caseRow.orderId,
      returnId: caseRow.returnId,
      expectedAmount: caseRow.expectedAmount,
      actualAmount: caseRow.actualAmount,
      lossAmount: caseRow.lossAmount,
      confidence: caseRow.confidence,
      verdict: caseRow.verdict,
      evidence,
      status: caseRow.status,
    },
    order: orderRow ?? null,
    sku: skuRow ?? null,
    returnRecord: returnRow ?? null,
    disputeTicket: ticketRow ?? null,
    pdfUrl: `/api/cases/${caseId}/pdf`,
  });
});

caseRoutes.get("/api/cases/:id/pdf", async (c) => {
  const db = getDb(c.env.DB);
  const caseId = c.req.param("id");

  // Serve persisted PDF blob from dispute_tickets if already executed
  const [ticket] = await db
    .select({
      id: disputeTickets.id,
      pdfKey: disputeTickets.pdfKey,
      pdfBlob: disputeTickets.pdfBlob,
    })
    .from(disputeTickets)
    .where(eq(disputeTickets.caseId, caseId))
    .orderBy(desc(disputeTickets.createdAt))
    .limit(1);

  let bytes: Uint8Array | null = null;
  let filename = `settleprofit-${caseId}.pdf`;

  if (ticket?.pdfBlob) {
    bytes = new Uint8Array(ticket.pdfBlob);
    filename = ticket.pdfKey ?? `settleprofit-${ticket.id}.pdf`;
  } else {
    bytes = await buildCasePdfBytes(db, caseId);
  }

  if (!bytes) {
    return c.json({ error: `Kasus '${caseId}' tidak ditemukan.` }, 404);
  }

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
