import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  CaseVerdictEnum,
  ChannelEnum,
  LeakageCategoryEnum,
  PlanStepSchema,
  ProposedActionTypeEnum,
  RiskLevelEnum,
  type CandidateCase,
  type PlanStep,
} from "../../shared/types";
import type { AppDb } from "../db/seed-service";
import { writeAuditLog } from "../db/seed-service";
import {
  auditRuns,
  cases,
  courierRules,
  feeRules,
  orders,
  proposedActions,
  returns,
  skuMaster,
} from "../db/schema";
import {
  calculateExpectedOrderFees,
  calculateExpectedWeightAndShipping,
  prescreenBatchFromDb,
} from "../services/prescreening";
import type { LlmToolDefinition } from "./llm-client";

/**
 * Wraps untrusted free-text from CSV fields (e.g., buyer return reason_text)
 * in explicit data delimiters to mitigate prompt injection.
 */
export function wrapUntrustedCsvText(text: string): string {
  const sanitized = text.replace(/<<<|>>>/g, "").trim();
  return `<<<UNTRUSTED_CSV_DATA>>>${sanitized}<<<END_UNTRUSTED_CSV_DATA>>>`;
}

// ============================================================================
// STRICT SEPARATION OF CONCERNS (PRD 8.4 & AGENTS.md Rule 4.1):
// ONLY the 10 read/analysis/draft tools + 1 `request_approval` tool are
// registered for the LLM. Executors (`generateDisputeDossierPdf`,
// `submitDisputeTicket`, `decideRefund`, `sendNotification`) MUST NEVER appear
// in this list.
// ============================================================================

export const AGENT_TOOL_DEFINITIONS: LlmToolDefinition[] = [
  {
    name: "create_plan",
    description:
      "Buat rencana audit terstruktur (sub-tasks) sebelum memulai investigasi. Selalu panggil tool ini pertama kali.",
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          description: "Daftar langkah kerja audit (3-6 langkah ringkas).",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "ID langkah, mis. step-1" },
              title: { type: "string", description: "Judul langkah kerja" },
              category: {
                type: "string",
                description: "Kategori terkait (L1/L2/L3/L4/HITL)",
              },
            },
            required: ["id", "title"],
          },
        },
      },
      required: ["steps"],
    },
  },
  {
    name: "list_candidate_cases",
    description:
      "Ambil daftar kandidat kebocoran hasil pre-screening deterministik pada batch saat ini. Opsional filter kategori L1/L2/L3/L4.",
    parameters: {
      type: "object",
      properties: {
        batch_id: { type: "string", description: "ID batch impor" },
        category: {
          type: "string",
          enum: ["L1", "L2", "L3", "L4"],
          description: "Filter kategori opsional",
        },
      },
      required: ["batch_id"],
    },
  },
  {
    name: "get_order_detail",
    description: "Ambil detail lengkap pesanan dan data settlement dari D1.",
    parameters: {
      type: "object",
      properties: {
        order_id: { type: "string", description: "Nomor pesanan, mis. SHP-2612-0005" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "get_sku_master",
    description:
      "Ambil data master SKU (berat aktual, dimensi P×L×T, berat kemasan, kategori, HPP).",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "Kode SKU, mis. SRM-ACNE-30" },
      },
      required: ["sku"],
    },
  },
  {
    name: "calculate_billed_weight",
    description:
      "Hitung berat aktual, berat volumetrik, berat tagih seharusnya, dan ongkir seharusnya secara deterministik.",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "Kode SKU" },
        qty: { type: "integer", description: "Jumlah unit" },
        courier: { type: "string", description: "Kode kurir, mis. JNE-REG" },
      },
      required: ["sku", "qty", "courier"],
    },
  },
  {
    name: "calculate_expected_fees",
    description:
      "Hitung rincian potongan biaya platform (admin, service, payment) yang seharusnya berdasarkan fee_rules.",
    parameters: {
      type: "object",
      properties: {
        channel: { type: "string", enum: ["shopee", "tokopedia", "tiktok"] },
        category: { type: "string", description: "Kategori SKU (skincare/makeup/accessories)" },
        item_total: { type: "integer", description: "Total harga barang (item_price * qty)" },
        programs: {
          type: "array",
          items: { type: "string" },
          description: "Program opsional yang diikuti toko",
        },
      },
      required: ["channel", "category", "item_total"],
    },
  },
  {
    name: "inspect_return",
    description:
      "Periksa detail pengajuan retur, alasan pembeli, bukti, status penerimaan gudang, dan kondisi barang.",
    parameters: {
      type: "object",
      properties: {
        return_id: { type: "string", description: "ID retur, mis. RET-0001" },
      },
      required: ["return_id"],
    },
  },
  {
    name: "get_courier_tracking",
    description:
      "Ambil riwayat pelacakan dan catatan berat timbang hub dari Sandbox Courier API berdasarkan nomor resi (AWB).",
    parameters: {
      type: "object",
      properties: {
        awb: { type: "string", description: "Nomor resi kurir" },
      },
      required: ["awb"],
    },
  },
  {
    name: "record_finding",
    description:
      "Simpan temuan kasus yang sudah diverifikasi ke database. Server akan menghitung ulang nominal kerugian Rupiah secara deterministik.",
    parameters: {
      type: "object",
      properties: {
        order_id: { type: "string", description: "Nomor pesanan terkait" },
        category: { type: "string", enum: ["L1", "L2", "L3", "L4"] },
        return_id: { type: "string", description: "ID retur jika kategori L3" },
        verdict: {
          type: "string",
          enum: ["claim", "write_off", "manual_review", "refund_decision"],
        },
        confidence: {
          type: "number",
          description: "Skor keyakinan 0.0 sampai 1.0",
        },
        evidence_summary: {
          type: "string",
          description: "Ringkasan bukti hasil investigasi tool",
        },
      },
      required: ["order_id", "category", "verdict", "confidence", "evidence_summary"],
    },
  },
  {
    name: "draft_dispute",
    description:
      "Susun draf klaim banding terstruktur untuk kasus yang telah dicatat (belum dikirim, aman tanpa approval).",
    parameters: {
      type: "object",
      properties: {
        case_id: { type: "string", description: "ID kasus hasil record_finding" },
        reason: { type: "string", description: "Argumen formal klaim banding" },
        evidence_refs: {
          type: "array",
          items: { type: "string" },
          description: "Daftar referensi bukti (AWB, SKU, perhitungan, tanggal)",
        },
      },
      required: ["case_id", "reason", "evidence_refs"],
    },
  },
  {
    name: "request_approval",
    description:
      "Minta persetujuan manusia (Human-in-the-Loop) untuk mengeksekusi aksi berisiko (kirim klaim banding / putuskan refund / kirim notifikasi). Memanggil tool ini menjeda run untuk menunggu keputusan pemilik toko.",
    parameters: {
      type: "object",
      properties: {
        action_type: {
          type: "string",
          enum: ["submit_dispute", "decide_refund", "send_notification"],
        },
        case_ids: {
          type: "array",
          items: { type: "string" },
          description: "Daftar case_id yang terkait dengan aksi ini",
        },
        payload: {
          type: "object",
          description:
            "Detail usulan aksi (mis. { channel, reason, decision: 'reject'|'accept', return_id, order_id }). Nominal Rupiah akan diverifikasi ulang server.",
        },
        rationale: {
          type: "string",
          description: "Penjelasan singkat kenapa aksi ini disarankan ke pemilik toko",
        },
        risk_level: {
          type: "string",
          enum: ["low", "medium", "high"],
        },
      },
      required: ["action_type", "case_ids", "payload", "rationale", "risk_level"],
    },
  },
];

// ============================================================================
// Zod validation schemas for every tool call argument
// ============================================================================

const CreatePlanArgsSchema = z.object({
  steps: z.array(PlanStepSchema).min(1).max(10),
});

const ListCandidatesArgsSchema = z.object({
  batch_id: z.string().min(1),
  category: LeakageCategoryEnum.optional(),
});

const GetOrderDetailArgsSchema = z.object({
  order_id: z.string().min(1),
});

const GetSkuMasterArgsSchema = z.object({
  sku: z.string().min(1),
});

const CalculateBilledWeightArgsSchema = z.object({
  sku: z.string().min(1),
  qty: z.coerce.number().int().positive(),
  courier: z.string().min(1),
});

const CalculateExpectedFeesArgsSchema = z.object({
  channel: ChannelEnum,
  category: z.string().min(1),
  item_total: z.coerce.number().int().nonnegative(),
  programs: z.array(z.string()).optional(),
});

const InspectReturnArgsSchema = z.object({
  return_id: z.string().min(1),
});

const GetCourierTrackingArgsSchema = z.object({
  awb: z.string().min(1),
});

const RecordFindingArgsSchema = z.object({
  order_id: z.string().min(1),
  category: LeakageCategoryEnum,
  return_id: z.string().nullable().optional(),
  verdict: CaseVerdictEnum,
  confidence: z.coerce.number().min(0).max(1),
  evidence_summary: z.string().min(3),
});

const DraftDisputeArgsSchema = z.object({
  case_id: z.string().min(1),
  reason: z.string().min(5),
  evidence_refs: z.array(z.string()).default([]),
});

const RequestApprovalArgsSchema = z.object({
  action_type: ProposedActionTypeEnum,
  case_ids: z.array(z.string().min(1)).min(1),
  payload: z.record(z.unknown()).default({}),
  rationale: z.string().min(5),
  risk_level: RiskLevelEnum,
});

export interface ToolExecutionContext {
  db: AppDb;
  runId: string;
  batchId: string;
  referenceDate: string;
  candidateCache: CandidateCase[] | null;
  approvalRequested: boolean;
  planSteps: PlanStep[];
}

export async function executeAgentTool(
  ctx: ToolExecutionContext,
  toolName: string,
  rawArgs: Record<string, unknown>,
): Promise<{ ok: boolean; data: unknown }> {
  const { db, runId, batchId, referenceDate } = ctx;

  // Ensure candidate cache is loaded when needed for server-side verification
  const getCandidates = async (): Promise<CandidateCase[]> => {
    if (!ctx.candidateCache) {
      const res = await prescreenBatchFromDb(db, batchId, referenceDate);
      ctx.candidateCache = res.candidates;
    }
    return ctx.candidateCache;
  };

  switch (toolName) {
    case "create_plan": {
      const parsed = CreatePlanArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      ctx.planSteps = parsed.data.steps.map((s, idx) => ({
        ...s,
        status: idx === 0 ? "in_progress" : "pending",
      }));
      await db
        .update(auditRuns)
        .set({ planJson: JSON.stringify(ctx.planSteps) })
        .where(eq(auditRuns.id, runId));
      return {
        ok: true,
        data: { saved: true, stepCount: ctx.planSteps.length, steps: ctx.planSteps },
      };
    }

    case "list_candidate_cases": {
      const parsed = ListCandidatesArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const all = await getCandidates();
      const filtered = parsed.data.category
        ? all.filter((c) => c.category === parsed.data.category)
        : all;

      // Wrap any untrusted reasonText in details before passing to LLM
      const safeCandidates = filtered.map((c) => {
        const details = { ...c.details };
        if (typeof details.reasonText === "string") {
          details.reasonText = wrapUntrustedCsvText(details.reasonText);
        }
        return {
          candidateId: c.candidateId,
          category: c.category,
          subtype: c.subtype,
          orderId: c.orderId,
          returnId: c.returnId,
          channel: c.channel,
          sku: c.sku,
          expectedAmount: c.expectedAmount,
          actualAmount: c.actualAmount,
          estimatedLoss: c.estimatedLoss,
          summary: c.summary,
          details,
        };
      });

      return {
        ok: true,
        data: {
          batchId,
          totalCandidates: safeCandidates.length,
          candidates: safeCandidates,
        },
      };
    }

    case "get_order_detail": {
      const parsed = GetOrderDetailArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [order] = await db
        .select()
        .from(orders)
        .where(
          and(eq(orders.batchId, batchId), eq(orders.orderId, parsed.data.order_id)),
        )
        .limit(1);
      if (!order) {
        return { ok: false, data: { error: `Order ${parsed.data.order_id} tidak ditemukan.` } };
      }
      return { ok: true, data: order };
    }

    case "get_sku_master": {
      const parsed = GetSkuMasterArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [sku] = await db
        .select()
        .from(skuMaster)
        .where(eq(skuMaster.sku, parsed.data.sku))
        .limit(1);
      if (!sku) {
        return { ok: false, data: { error: `SKU ${parsed.data.sku} tidak ditemukan.` } };
      }
      return { ok: true, data: sku };
    }

    case "calculate_billed_weight": {
      const parsed = CalculateBilledWeightArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [sku] = await db
        .select()
        .from(skuMaster)
        .where(eq(skuMaster.sku, parsed.data.sku))
        .limit(1);
      const [courier] = await db
        .select()
        .from(courierRules)
        .where(eq(courierRules.courier, parsed.data.courier))
        .limit(1);
      if (!sku || !courier) {
        return {
          ok: false,
          data: { error: "SKU atau aturan kurir tidak ditemukan di database." },
        };
      }
      const calc = calculateExpectedWeightAndShipping(sku, parsed.data.qty, courier);
      return {
        ok: true,
        data: {
          sku: sku.sku,
          qty: parsed.data.qty,
          courier: courier.courier,
          pricePerKg: courier.pricePerKg,
          ...calc,
        },
      };
    }

    case "calculate_expected_fees": {
      const parsed = CalculateExpectedFeesArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const rules = await db.select().from(feeRules);
      const fees = calculateExpectedOrderFees(
        parsed.data.channel,
        parsed.data.category,
        parsed.data.item_total,
        rules,
      );
      return {
        ok: true,
        data: {
          channel: parsed.data.channel,
          category: parsed.data.category,
          itemTotal: parsed.data.item_total,
          ...fees,
        },
      };
    }

    case "inspect_return": {
      const parsed = InspectReturnArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [ret] = await db
        .select()
        .from(returns)
        .where(
          and(
            eq(returns.batchId, batchId),
            eq(returns.returnId, parsed.data.return_id),
          ),
        )
        .limit(1);
      if (!ret) {
        return { ok: false, data: { error: `Retur ${parsed.data.return_id} tidak ditemukan.` } };
      }
      const [order] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.batchId, batchId), eq(orders.orderId, ret.orderId)))
        .limit(1);

      return {
        ok: true,
        data: {
          returnId: ret.returnId,
          orderId: ret.orderId,
          channel: order?.channel ?? "shopee",
          completedDate: order?.completedDate ?? null,
          requestDate: ret.requestDate,
          reason: ret.reason,
          reasonText: wrapUntrustedCsvText(ret.reasonText),
          buyerEvidence: ret.buyerEvidence,
          refundAmount: ret.refundAmount,
          status: ret.status,
          refundedAt: ret.refundedAt,
          warehouseReceivedAt: ret.warehouseReceivedAt,
          conditionOnReceipt: ret.conditionOnReceipt,
          referenceDate,
        },
      };
    }

    case "get_courier_tracking": {
      const parsed = GetCourierTrackingArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [order] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.batchId, batchId), eq(orders.awb, parsed.data.awb)))
        .limit(1);
      if (!order) {
        return { ok: false, data: { error: `Resi ${parsed.data.awb} tidak ditemukan.` } };
      }
      const [sku] = await db
        .select()
        .from(skuMaster)
        .where(eq(skuMaster.sku, order.sku))
        .limit(1);
      const [courier] = await db
        .select()
        .from(courierRules)
        .where(eq(courierRules.courier, order.courier))
        .limit(1);
      const calc =
        sku && courier
          ? calculateExpectedWeightAndShipping(sku, order.qty, courier)
          : null;
      const expectedWeightG = calc?.billedWeightG ?? order.chargedWeightG;
      return {
        ok: true,
        data: {
          awb: order.awb,
          courier: order.courier,
          orderId: order.orderId,
          chargedWeightG: order.chargedWeightG,
          expectedBilledWeightG: expectedWeightG,
          weightDiscrepancyG: order.chargedWeightG - expectedWeightG,
          deliveredDate: order.completedDate,
        },
      };
    }

    case "record_finding": {
      const parsed = RecordFindingArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }

      // SERVER-SIDE ARITHMETIC (AGENTS.md Rule 4.2):
      // Re-verify expectedAmount, actualAmount, and lossAmount deterministically
      // from pre-screening results rather than trusting raw LLM prose.
      const allCandidates = await getCandidates();
      const matched = allCandidates.find(
        (c) =>
          c.orderId === parsed.data.order_id &&
          c.category === parsed.data.category &&
          (!parsed.data.return_id || c.returnId === parsed.data.return_id),
      );

      const expectedAmount = matched?.expectedAmount ?? 0;
      const actualAmount = matched?.actualAmount ?? 0;
      const serverVerifiedLoss = matched?.estimatedLoss ?? 0;

      // Enforce PRD 6.1 default threshold (< Rp2.000 -> write_off)
      const finalVerdict =
        parsed.data.verdict === "claim" && serverVerifiedLoss < 2000
          ? "write_off"
          : parsed.data.verdict;

      const caseId = `case_${parsed.data.category.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;

      await db.insert(cases).values({
        id: caseId,
        runId,
        category: parsed.data.category,
        orderId: parsed.data.order_id,
        returnId: parsed.data.return_id ?? matched?.returnId ?? null,
        expectedAmount,
        actualAmount,
        lossAmount: serverVerifiedLoss,
        confidence: parsed.data.confidence,
        verdict: finalVerdict,
        evidenceJson: JSON.stringify({
          summary: parsed.data.evidence_summary,
          subtype: matched?.subtype ?? "verified",
          channel: matched?.channel ?? "shopee",
          sku: matched?.sku ?? null,
          serverDetails: matched?.details ?? {},
        }),
        status: finalVerdict === "write_off" ? "written_off" : "open",
      });

      await writeAuditLog(db, {
        actor: "agent",
        event: "case_recorded",
        refType: "case",
        refId: caseId,
        after: {
          orderId: parsed.data.order_id,
          category: parsed.data.category,
          verdict: finalVerdict,
          lossAmount: serverVerifiedLoss,
        },
      });

      return {
        ok: true,
        data: {
          caseId,
          orderId: parsed.data.order_id,
          category: parsed.data.category,
          verdict: finalVerdict,
          expectedAmount,
          actualAmount,
          serverVerifiedLoss,
        },
      };
    }

    case "draft_dispute": {
      const parsed = DraftDisputeArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }
      const [existing] = await db
        .select()
        .from(cases)
        .where(and(eq(cases.id, parsed.data.case_id), eq(cases.runId, runId)))
        .limit(1);
      if (!existing) {
        return { ok: false, data: { error: `Case ${parsed.data.case_id} tidak ditemukan.` } };
      }
      let prevEvidence: Record<string, unknown> = {};
      try {
        prevEvidence = JSON.parse(existing.evidenceJson) as Record<string, unknown>;
      } catch {
        prevEvidence = {};
      }
      const updatedEvidence = {
        ...prevEvidence,
        draftDispute: {
          reason: parsed.data.reason,
          amount: existing.lossAmount, // Server-verified amount!
          evidenceRefs: parsed.data.evidence_refs,
          draftedAt: new Date().toISOString(),
        },
      };
      await db
        .update(cases)
        .set({
          evidenceJson: JSON.stringify(updatedEvidence),
          status: "drafted",
        })
        .where(eq(cases.id, existing.id));

      return {
        ok: true,
        data: {
          caseId: existing.id,
          verifiedAmount: existing.lossAmount,
          status: "drafted",
        },
      };
    }

    case "request_approval": {
      const parsed = RequestApprovalArgsSchema.safeParse(rawArgs);
      if (!parsed.success) {
        return { ok: false, data: { error: parsed.error.flatten() } };
      }

      // Verify all referenced cases belong to this run and compute authoritative Rupiah total server-side
      const runCases = await db
        .select()
        .from(cases)
        .where(eq(cases.runId, runId));
      const matchedCases = runCases.filter((c) =>
        parsed.data.case_ids.includes(c.id),
      );
      if (matchedCases.length === 0) {
        return {
          ok: false,
          data: { error: "Tidak ada case_id valid yang ditemukan untuk request_approval." },
        };
      }

      const primaryCase = matchedCases[0];
      const serverVerifiedAmount = matchedCases.reduce(
        (sum, c) => sum + c.lossAmount,
        0,
      );

      let primaryChannel = "shopee";
      try {
        const ev = JSON.parse(primaryCase.evidenceJson) as { channel?: string };
        if (ev.channel) primaryChannel = ev.channel;
      } catch {
        // default shopee
      }

      const enrichedPayload: Record<string, unknown> = {
        ...parsed.data.payload,
        caseIds: matchedCases.map((c) => c.id),
        orderId: primaryCase.orderId,
        returnId: primaryCase.returnId,
        channel:
          typeof parsed.data.payload.channel === "string"
            ? parsed.data.payload.channel
            : primaryChannel,
        amount: serverVerifiedAmount,
      };

      const actionId = `act_${crypto.randomUUID().slice(0, 10)}`;
      await db.insert(proposedActions).values({
        id: actionId,
        runId,
        caseId: primaryCase.id,
        actionType: parsed.data.action_type,
        payloadJson: JSON.stringify(enrichedPayload),
        rationale: parsed.data.rationale,
        riskLevel: parsed.data.risk_level,
        status: "pending",
      });

      ctx.approvalRequested = true;

      await writeAuditLog(db, {
        actor: "agent",
        event: "approval_requested",
        refType: "proposed_action",
        refId: actionId,
        after: {
          actionType: parsed.data.action_type,
          caseIds: matchedCases.map((c) => c.id),
          serverVerifiedAmount,
          riskLevel: parsed.data.risk_level,
        },
      });

      return {
        ok: true,
        data: {
          actionId,
          status: "pending",
          serverVerifiedAmount,
          message:
            "Permintaan persetujuan tersimpan di Approval Inbox. Run akan dijeda untuk menunggu keputusan pemilik toko.",
        },
      };
    }

    default:
      return {
        ok: false,
        data: {
          error: `Tool '${toolName}' tidak terdaftar atau tidak diizinkan untuk agen AI.`,
        },
      };
  }
}
