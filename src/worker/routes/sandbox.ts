import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import {
  SandboxDisputeRequestSchema,
  SandboxReturnDecisionSchema,
  type BuyerEvidence,
  type Channel,
  type CourierTrackingResponse,
  type DisputeTicketStatus,
  type LeakageCategory,
  type ReceiptCondition,
  type ReturnReason,
  type ReturnStatus,
  type SandboxDisputeTicket,
  type SandboxReturnRecord,
} from "../../shared/types";
import { getDb } from "../db";
import {
  auditLogs,
  cases,
  courierRules,
  disputeTickets,
  orders,
  returns,
  skuMaster,
} from "../db/schema";
import { writeAuditLog } from "../db/seed-service";
import { calculateExpectedWeightAndShipping } from "../services/prescreening";

export const sandboxRoutes = new Hono<{ Bindings: Env }>();

sandboxRoutes.post("/api/sandbox/marketplace/disputes", async (c) => {
  const db = getDb(c.env.DB);
  const rawBody: unknown = await c.req.json().catch(() => null);
  const parsed = SandboxDisputeRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return c.json(
      {
        error: "Payload tiket banding sandbox tidak valid.",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const { caseId, channel, amount, reason, pdfKey } = parsed.data;
  const channelCode =
    channel === "shopee" ? "SHP" : channel === "tokopedia" ? "TKP" : "TTK";
  const ticketId = `DSP-${channelCode}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();

  await db.insert(disputeTickets).values({
    id: ticketId,
    caseId,
    channel,
    amount,
    reason,
    status: "submitted",
    pdfKey: pdfKey ?? null,
    createdAt,
  });

  await db
    .update(cases)
    .set({ status: "submitted" })
    .where(eq(cases.id, caseId));

  await writeAuditLog(db, {
    actor: "system",
    event: "sandbox_dispute_submitted",
    refType: "dispute_ticket",
    refId: ticketId,
    after: { caseId, channel, amount, status: "submitted" },
  });

  const ticket: SandboxDisputeTicket = {
    id: ticketId,
    caseId,
    channel,
    amount,
    reason,
    status: "submitted",
    pdfKey: pdfKey ?? null,
    createdAt,
  };
  return c.json({ ticket }, 201);
});

sandboxRoutes.get("/api/sandbox/marketplace/disputes", async (c) => {
  const db = getDb(c.env.DB);
  const channelFilter = c.req.query("channel")?.trim();
  const statusFilter = c.req.query("status")?.trim();

  const [rows, caseRows] = await Promise.all([
    db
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
      .orderBy(desc(disputeTickets.createdAt)),
    db
      .select({
        id: cases.id,
        orderId: cases.orderId,
        category: cases.category,
      })
      .from(cases),
  ]);

  const caseMap = new Map(caseRows.map((cs) => [cs.id, cs]));

  const tickets: SandboxDisputeTicket[] = rows
    .filter((r) => (!channelFilter || r.channel === channelFilter))
    .filter((r) => (!statusFilter || r.status === statusFilter))
    .map((r) => {
      const linkedCase = caseMap.get(r.caseId);
      return {
        ...r,
        channel: r.channel as Channel,
        status: r.status as DisputeTicketStatus,
        orderId: linkedCase?.orderId ?? null,
        category: linkedCase ? (linkedCase.category as LeakageCategory) : null,
        pdfUrl: `/api/cases/${r.caseId}/pdf`,
      };
    });

  return c.json({ tickets });
});

sandboxRoutes.get("/api/sandbox/marketplace/returns", async (c) => {
  const db = getDb(c.env.DB);
  const channelFilter = c.req.query("channel")?.trim();
  const statusFilter = c.req.query("status")?.trim();

  const [returnRows, orderRows, logRows] = await Promise.all([
    db.select().from(returns).orderBy(desc(returns.id)),
    db
      .select({
        batchId: orders.batchId,
        orderId: orders.orderId,
        channel: orders.channel,
        sku: orders.sku,
      })
      .from(orders),
    db
      .select({
        event: auditLogs.event,
        refId: auditLogs.refId,
        afterJson: auditLogs.afterJson,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.refType, "return"))
      .orderBy(desc(auditLogs.createdAt)),
  ]);

  const orderByBatch = new Map(
    orderRows.map((o) => [`${o.batchId}:${o.orderId}`, o]),
  );
  const orderFallback = new Map(orderRows.map((o) => [o.orderId, o]));

  const latestDecisionByReturn = new Map<
    string,
    { note: string | null; decidedAt: string }
  >();
  for (const log of logRows) {
    if (latestDecisionByReturn.has(log.refId)) continue;
    if (
      log.event !== "sandbox_return_decided" &&
      log.event !== "refund_decision_executed"
    ) {
      continue;
    }
    let note: string | null = null;
    if (log.afterJson) {
      try {
        const parsed = JSON.parse(log.afterJson) as { note?: string | null };
        note = typeof parsed.note === "string" ? parsed.note : null;
      } catch {
        note = null;
      }
    }
    latestDecisionByReturn.set(log.refId, { note, decidedAt: log.createdAt });
  }

  const mapped: SandboxReturnRecord[] = returnRows
    .map((r) => {
      const order =
        orderByBatch.get(`${r.batchId}:${r.orderId}`) ??
        orderFallback.get(r.orderId);
      const decision = latestDecisionByReturn.get(r.returnId);
      return {
        id: r.id,
        batchId: r.batchId,
        returnId: r.returnId,
        orderId: r.orderId,
        channel: (order?.channel ?? "shopee") as Channel,
        sku: order?.sku ?? "UNKNOWN",
        requestDate: r.requestDate,
        reason: r.reason as ReturnReason,
        reasonText: r.reasonText,
        buyerEvidence: r.buyerEvidence as BuyerEvidence,
        refundAmount: r.refundAmount,
        status: r.status as ReturnStatus,
        refundedAt: r.refundedAt,
        warehouseReceivedAt: r.warehouseReceivedAt,
        conditionOnReceipt: r.conditionOnReceipt as ReceiptCondition | null,
        decisionNote: decision?.note ?? null,
        decidedAt: decision?.decidedAt ?? null,
      };
    })
    .filter((r) => (!channelFilter || r.channel === channelFilter))
    .filter((r) => (!statusFilter || r.status === statusFilter));

  return c.json({ returns: mapped });
});

sandboxRoutes.post("/api/sandbox/marketplace/returns/:id/decision", async (c) => {
  const db = getDb(c.env.DB);
  const returnId = c.req.param("id");
  const rawBody: unknown = await c.req.json().catch(() => null);
  const parsed = SandboxReturnDecisionSchema.safeParse(rawBody);

  if (!parsed.success) {
    return c.json(
      {
        error: "Payload keputusan refund tidak valid.",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const existing = await db
    .select()
    .from(returns)
    .where(eq(returns.returnId, returnId))
    .orderBy(desc(returns.id))
    .limit(1);

  if (existing.length === 0) {
    return c.json({ error: `Retur '${returnId}' tidak ditemukan.` }, 404);
  }

  const current = existing[0];
  const nextStatus = parsed.data.decision === "accept" ? "REFUNDED" : "REJECTED";
  const todayIso = new Date().toISOString().slice(0, 10);

  await db
    .update(returns)
    .set({
      status: nextStatus,
      refundedAt: parsed.data.decision === "accept" ? todayIso : current.refundedAt,
    })
    .where(eq(returns.id, current.id));

  if (parsed.data.caseId) {
    await db
      .update(cases)
      .set({ status: "resolved" })
      .where(eq(cases.id, parsed.data.caseId));
  }

  await writeAuditLog(db, {
    actor: "system",
    event: "sandbox_return_decided",
    refType: "return",
    refId: returnId,
    before: { status: current.status },
    after: {
      status: nextStatus,
      decision: parsed.data.decision,
      note: parsed.data.note ?? null,
    },
  });

  return c.json({
    returnId,
    orderId: current.orderId,
    previousStatus: current.status,
    status: nextStatus,
    decision: parsed.data.decision,
    decidedAt: new Date().toISOString(),
  });
});

sandboxRoutes.get("/api/sandbox/courier/tracking/:awb", async (c) => {
  const db = getDb(c.env.DB);
  const awb = c.req.param("awb");

  const matchedOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.awb, awb))
    .orderBy(desc(orders.id))
    .limit(1);

  if (matchedOrders.length === 0) {
    return c.json({ error: `Resi '${awb}' tidak ditemukan di Sandbox Courier.` }, 404);
  }

  const order = matchedOrders[0];
  const [skuRow] = await db
    .select()
    .from(skuMaster)
    .where(eq(skuMaster.sku, order.sku))
    .limit(1);
  const [courierRow] = await db
    .select()
    .from(courierRules)
    .where(eq(courierRules.courier, order.courier))
    .limit(1);

  const weightCalc =
    skuRow && courierRow
      ? calculateExpectedWeightAndShipping(skuRow, order.qty, courierRow)
      : {
          actualWeightG: order.chargedWeightG,
          volumetricTotalKg: Number((order.chargedWeightG / 1000).toFixed(3)),
          billedWeightG: order.chargedWeightG,
        };

  const discrepancyG = order.chargedWeightG - weightCalc.billedWeightG;

  const events = [
    {
      timestamp: `${order.orderDate}T09:15:00+07:00`,
      location: "Hub Tangerang Selatan",
      status: "PICKED_UP",
      note: `Paket di-pickup oleh kurir ${order.courier}. Berat deklarasi penjual: ${weightCalc.actualWeightG}g.`,
    },
    {
      timestamp: `${order.orderDate}T16:40:00+07:00`,
      location: "Sorting Center Jakarta Barat",
      status: "WEIGHED_AT_HUB",
      note:
        discrepancyG > 0
          ? `Pemindaian otomatis hub mencatat berat tagih ${order.chargedWeightG}g (selisih +${discrepancyG}g dari berat tagih SKU ${weightCalc.billedWeightG}g).`
          : `Berat terverifikasi sesuai: ${order.chargedWeightG}g (volumetrik ${weightCalc.volumetricTotalKg} kg).`,
    },
    ...(order.completedDate
      ? [
          {
            timestamp: `${order.completedDate}T14:20:00+07:00`,
            location: "Alamat Penerima (Sintetis)",
            status: "DELIVERED",
            note: "Paket diterima dengan baik oleh penerima.",
          },
        ]
      : []),
  ];

  const payload: CourierTrackingResponse = {
    awb: order.awb,
    courier: order.courier,
    orderId: order.orderId,
    channel: order.channel as Channel,
    chargedWeightG: order.chargedWeightG,
    skuExpectedWeightG: weightCalc.billedWeightG,
    volumetricWeightKg: weightCalc.volumetricTotalKg,
    weightDiscrepancyG: discrepancyG,
    deliveredDate: order.completedDate,
    events,
  };

  return c.json(payload);
});
