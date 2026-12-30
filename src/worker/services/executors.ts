import { desc, eq } from "drizzle-orm";
import type { ActionExecutionResult, Channel } from "../../shared/types";
import type { Env } from "../types";
import type { AppDb } from "../db/seed-service";
import { writeAuditLog } from "../db/seed-service";
import {
  cases,
  disputeTickets,
  notifications,
  orders,
  returns,
  skuMaster,
  stores,
} from "../db/schema";
import { generateDisputeDossierPdf } from "./pdf-dossier";

// ============================================================================
// SERVER-ONLY EXECUTORS (AGENTS.md Rule 4.1):
// These functions MUST NEVER be registered as LLM tools. They run ONLY inside
// `POST /api/actions/:id/decision` after an explicit human approve/modify.
// ============================================================================

export async function sendNotificationExecutor(params: {
  db: AppDb;
  env: Env;
  actionId: string;
  subject: string;
  message: string;
}): Promise<ActionExecutionResult["notifications"]> {
  const { db, env, actionId, subject, message } = params;
  const results: ActionExecutionResult["notifications"] = [];
  const sentAt = new Date().toISOString();

  // 1. Telegram Bot API (Primary external notification when configured)
  const tgToken = env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChat = env.TELEGRAM_CHAT_ID?.trim();
  if (tgToken && tgChat) {
    let status = "sent";
    let providerResponse = "ok";
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${tgToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: tgChat,
            text: `*${subject}*\n\n${message}`,
            parse_mode: "Markdown",
          }),
        },
      );
      const body = await res.text();
      if (!res.ok) {
        status = "failed";
      }
      providerResponse = body.slice(0, 500);
    } catch (err) {
      status = "failed";
      providerResponse = err instanceof Error ? err.message : "network_error";
    }

    await db.insert(notifications).values({
      id: `notif_${crypto.randomUUID().slice(0, 10)}`,
      actionId,
      channel: "telegram",
      target: tgChat,
      status,
      providerResponse,
      sentAt,
    });
    results.push({ channel: "telegram", status, target: tgChat });
  }

  // 2. Resend Email API (Optional external email when configured)
  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const [store] = await db.select().from(stores).limit(1);
    const toEmail = store?.ownerEmail ?? "rina.demo@glownusa.example";
    const fromEmail = env.RESEND_FROM_EMAIL?.trim() || "onboarding@resend.dev";
    let status = "sent";
    let providerResponse = "ok";
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject,
          text: message,
        }),
      });
      const body = await res.text();
      if (!res.ok) status = "failed";
      providerResponse = body.slice(0, 500);
    } catch (err) {
      status = "failed";
      providerResponse = err instanceof Error ? err.message : "network_error";
    }

    await db.insert(notifications).values({
      id: `notif_${crypto.randomUUID().slice(0, 10)}`,
      actionId,
      channel: "email",
      target: toEmail,
      status,
      providerResponse,
      sentAt,
    });
    results.push({ channel: "email", status, target: toEmail });
  }

  // Record sandbox log entry even if neither external provider secret is configured
  if (results.length === 0) {
    await db.insert(notifications).values({
      id: `notif_${crypto.randomUUID().slice(0, 10)}`,
      actionId,
      channel: "telegram",
      target: "sandbox-console",
      status: "simulated",
      providerResponse:
        "TELEGRAM_BOT_TOKEN / RESEND_API_KEY belum diisi; notifikasi dicatat di log sandbox.",
      sentAt,
    });
    results.push({
      channel: "telegram",
      status: "simulated",
      target: "sandbox-console",
    });
  }

  return results;
}

export async function buildCasePdfBytes(
  db: AppDb,
  caseId: string,
  overrides?: { ticketId?: string; amount?: number; reason?: string },
): Promise<Uint8Array | null> {
  const [caseRow] = await db
    .select()
    .from(cases)
    .where(eq(cases.id, caseId))
    .limit(1);
  if (!caseRow) return null;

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

  let evidence: Record<string, unknown> = {};
  try {
    evidence = JSON.parse(caseRow.evidenceJson) as Record<string, unknown>;
  } catch {
    evidence = {};
  }

  const draft = evidence.draftDispute as
    | { reason?: string; evidenceRefs?: string[] }
    | undefined;

  return generateDisputeDossierPdf({
    ticketId: overrides?.ticketId,
    caseId: caseRow.id,
    category: caseRow.category,
    channel: orderRow?.channel ?? String(evidence.channel ?? "shopee"),
    orderId: caseRow.orderId,
    returnId: caseRow.returnId,
    sku: orderRow?.sku ?? null,
    skuName: skuRow?.name ?? null,
    awb: orderRow?.awb ?? null,
    courier: orderRow?.courier ?? null,
    expectedAmount: caseRow.expectedAmount,
    actualAmount: caseRow.actualAmount,
    claimAmount: overrides?.amount ?? caseRow.lossAmount,
    reason:
      overrides?.reason ??
      draft?.reason ??
      String(evidence.summary ?? "Klaim selisih settlement berdasarkan audit Settleprofit."),
    evidenceSummary: String(
      evidence.summary ?? "Terverifikasi melalui data pesanan, SKU master, dan aturan tarif.",
    ),
    evidenceRefs: draft?.evidenceRefs ?? [
      `Order ID: ${caseRow.orderId}`,
      ...(orderRow?.awb ? [`Resi: ${orderRow.awb} (${orderRow.courier})`] : []),
      ...(caseRow.returnId ? [`Return ID: ${caseRow.returnId}`] : []),
    ],
  });
}

export async function submitDisputeTicketExecutor(params: {
  db: AppDb;
  env: Env;
  actionId: string;
  caseId: string;
  channel: Channel;
  amount: number;
  reason: string;
}): Promise<ActionExecutionResult> {
  const { db, env, actionId, caseId, channel, amount, reason } = params;

  const channelCode =
    channel === "shopee" ? "SHP" : channel === "tokopedia" ? "TKP" : "TTK";
  const ticketId = `DSP-${channelCode}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const pdfKey = `dossier-${caseId}-${ticketId}.pdf`;
  const createdAt = new Date().toISOString();

  const pdfBytes = await buildCasePdfBytes(db, caseId, {
    ticketId,
    amount,
    reason,
  });

  await db.insert(disputeTickets).values({
    id: ticketId,
    caseId,
    channel,
    amount,
    reason,
    status: "submitted",
    pdfKey,
    pdfBlob: pdfBytes ? Buffer.from(pdfBytes) : null,
    createdAt,
  });

  await db
    .update(cases)
    .set({ status: "submitted" })
    .where(eq(cases.id, caseId));

  await writeAuditLog(db, {
    actor: "system",
    event: "dispute_ticket_executed",
    refType: "dispute_ticket",
    refId: ticketId,
    after: { actionId, caseId, channel, amount, pdfKey },
  });

  const notifResults = await sendNotificationExecutor({
    db,
    env,
    actionId,
    subject: `Tiket Banding Terkirim: ${ticketId}`,
    message: `Channel: ${channel.toUpperCase()}\nCase ID: ${caseId}\nNominal Klaim: Rp ${amount.toLocaleString("id-ID")}\nAlasan: ${reason}`,
  });

  return {
    ticketId,
    pdfUrl: `/api/cases/${caseId}/pdf`,
    notifications: notifResults,
  };
}

export async function decideRefundExecutor(params: {
  db: AppDb;
  env: Env;
  actionId: string;
  caseId: string | null;
  returnId: string;
  decision: "accept" | "reject";
  note?: string;
}): Promise<ActionExecutionResult> {
  const { db, env, actionId, caseId, returnId, decision, note } = params;

  const [retRow] = await db
    .select()
    .from(returns)
    .where(eq(returns.returnId, returnId))
    .orderBy(desc(returns.id))
    .limit(1);

  if (!retRow) {
    throw new Error(`Retur '${returnId}' tidak ditemukan saat eksekusi keputusan refund.`);
  }

  const nextStatus = decision === "accept" ? "REFUNDED" : "REJECTED";
  const todayIso = new Date().toISOString().slice(0, 10);

  await db
    .update(returns)
    .set({
      status: nextStatus,
      refundedAt: decision === "accept" ? todayIso : retRow.refundedAt,
    })
    .where(eq(returns.id, retRow.id));

  if (caseId) {
    await db
      .update(cases)
      .set({ status: "resolved" })
      .where(eq(cases.id, caseId));
  }

  await writeAuditLog(db, {
    actor: "system",
    event: "refund_decision_executed",
    refType: "return",
    refId: returnId,
    before: { status: retRow.status },
    after: { actionId, decision, status: nextStatus, note: note ?? null },
  });

  const notifResults = await sendNotificationExecutor({
    db,
    env,
    actionId,
    subject: `Keputusan Retur ${returnId}: ${nextStatus}`,
    message: `Order ID: ${retRow.orderId}\nKeputusan: ${decision.toUpperCase()} (${nextStatus})\nNominal: Rp ${retRow.refundAmount.toLocaleString("id-ID")}${note ? `\nCatatan: ${note}` : ""}`,
  });

  return {
    returnDecision: { returnId, status: nextStatus },
    notifications: notifResults,
  };
}
