import { eq } from "drizzle-orm";
import type {
  CandidateCase,
  CandidatesResponse,
  Channel,
  LeakageCategory,
} from "../../shared/types";
import type { AppDb } from "../db/seed-service";
import {
  courierRules,
  feeRules,
  orders,
  returns,
  skuMaster,
} from "../db/schema";

export interface PrescreenOrderInput {
  orderId: string;
  channel: string;
  orderDate: string;
  completedDate: string | null;
  status: string;
  sku: string;
  qty: number;
  itemPrice: number;
  sellerVoucher: number;
  adminFee: number;
  serviceFee: number;
  paymentFee: number;
  courier: string;
  awb: string;
  chargedWeightG: number;
  shippingFeeCharged: number;
  buyerPaidShipping: number;
  settlementAmount: number | null;
  settlementDate: string | null;
}

export interface PrescreenReturnInput {
  returnId: string;
  orderId: string;
  requestDate: string;
  reason: string;
  reasonText: string;
  buyerEvidence: string;
  refundAmount: number;
  status: string;
  refundedAt: string | null;
  warehouseReceivedAt: string | null;
  conditionOnReceipt: string | null;
}

export interface PrescreenSkuInput {
  sku: string;
  name: string;
  category: string;
  weightG: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  packagingG: number;
  hpp: number;
}

export interface PrescreenFeeRuleInput {
  channel: string;
  category: string;
  component: string;
  rate: number;
  maxAmount: number | null;
  program: string;
}

export interface PrescreenCourierRuleInput {
  courier: string;
  pricePerKg: number;
  minKg: number;
}

function diffDays(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.floor((to - from) / (1000 * 60 * 60 * 24));
}

export function calculateExpectedWeightAndShipping(
  sku: PrescreenSkuInput,
  qty: number,
  courier: PrescreenCourierRuleInput,
) {
  const actualWeightG = sku.weightG * qty + sku.packagingG;
  const actualWeightKg = actualWeightG / 1000;
  const volumetricTotalKg =
    ((sku.lengthCm * sku.widthCm * sku.heightCm) / 6000) * qty;
  const billedKg = Math.max(
    courier.minKg,
    Math.ceil(Math.max(actualWeightKg, volumetricTotalKg)),
  );
  const expectedShippingFee = billedKg * courier.pricePerKg;
  return {
    actualWeightG,
    volumetricTotalKg: Number(volumetricTotalKg.toFixed(3)),
    billedKg,
    billedWeightG: billedKg * 1000,
    expectedShippingFee,
  };
}

export function calculateExpectedOrderFees(
  channel: string,
  category: string,
  itemTotal: number,
  rules: PrescreenFeeRuleInput[],
) {
  const calc = (component: string) => {
    const rule = rules.find(
      (r) =>
        r.channel === channel &&
        r.category === category &&
        r.component === component,
    );
    if (!rule) return 0;
    const raw = Math.round(itemTotal * rule.rate);
    return rule.maxAmount !== null ? Math.min(raw, rule.maxAmount) : raw;
  };
  const adminFee = calc("admin");
  const serviceFee = calc("service");
  const paymentFee = calc("payment");
  return {
    adminFee,
    serviceFee,
    paymentFee,
    totalFees: adminFee + serviceFee + paymentFee,
  };
}

export function runDeterministicPrescreening(params: {
  batchId: string;
  orders: PrescreenOrderInput[];
  returns: PrescreenReturnInput[];
  skus: PrescreenSkuInput[];
  feeRules: PrescreenFeeRuleInput[];
  courierRules: PrescreenCourierRuleInput[];
  referenceDate?: string;
}): CandidatesResponse {
  const referenceDate = params.referenceDate ?? "2026-12-27";
  const skuMap = new Map(params.skus.map((s) => [s.sku, s]));
  const courierMap = new Map(params.courierRules.map((c) => [c.courier, c]));
  const orderMap = new Map(params.orders.map((o) => [o.orderId, o]));

  const candidates: CandidateCase[] = [];
  let seq = 1;
  const nextId = (cat: LeakageCategory) =>
    `cand_${cat}_${String(seq++).padStart(3, "0")}`;

  for (const order of params.orders) {
    if (order.status === "CANCELLED") continue;
    const sku = skuMap.get(order.sku);
    const courier = courierMap.get(order.courier);
    const channel = order.channel as Channel;

    // -----------------------------------------------------------------------
    // L1: Selisih berat / ongkir
    // -----------------------------------------------------------------------
    if (sku && courier) {
      const weight = calculateExpectedWeightAndShipping(
        sku,
        order.qty,
        courier,
      );
      const shippingDiff = order.shippingFeeCharged - weight.expectedShippingFee;
      if (order.chargedWeightG > weight.billedWeightG && shippingDiff >= 2000) {
        candidates.push({
          candidateId: nextId("L1"),
          category: "L1",
          subtype: "shipping_weight_overcharge",
          orderId: order.orderId,
          returnId: null,
          channel,
          sku: order.sku,
          expectedAmount: weight.expectedShippingFee,
          actualAmount: order.shippingFeeCharged,
          estimatedLoss: shippingDiff,
          summary: `Berat ditagih ${order.chargedWeightG}g > berat seharusnya ${weight.billedWeightG}g (selisih ongkir Rp${shippingDiff.toLocaleString("id-ID")})`,
          details: {
            awb: order.awb,
            courier: order.courier,
            actualWeightG: weight.actualWeightG,
            volumetricTotalKg: weight.volumetricTotalKg,
            expectedBilledWeightG: weight.billedWeightG,
            chargedWeightG: order.chargedWeightG,
            expectedShippingFee: weight.expectedShippingFee,
            shippingFeeCharged: order.shippingFeeCharged,
          },
        });
      }
    }

    // -----------------------------------------------------------------------
    // L2: Potongan biaya platform berlebih / duplikat
    // -----------------------------------------------------------------------
    if (sku && order.status === "COMPLETED") {
      const itemTotal = order.itemPrice * order.qty;
      const expected = calculateExpectedOrderFees(
        order.channel,
        sku.category,
        itemTotal,
        params.feeRules,
      );
      const actualTotalFees =
        order.adminFee + order.serviceFee + order.paymentFee;
      const feeDiff = actualTotalFees - expected.totalFees;

      const isDuplicateAdmin =
        expected.adminFee > 0 && order.adminFee >= expected.adminFee * 2 - 50;
      const isDuplicateService =
        expected.serviceFee > 0 &&
        order.serviceFee >= expected.serviceFee * 2 - 50;
      const isDuplicatePayment =
        expected.paymentFee > 0 &&
        order.paymentFee >= expected.paymentFee * 2 - 50;
      const hasDuplicate =
        isDuplicateAdmin || isDuplicateService || isDuplicatePayment;

      if (feeDiff >= 1000 || hasDuplicate) {
        const duplicateComponents = [
          isDuplicateAdmin ? "admin_fee" : null,
          isDuplicateService ? "service_fee" : null,
          isDuplicatePayment ? "payment_fee" : null,
        ].filter(Boolean);

        candidates.push({
          candidateId: nextId("L2"),
          category: "L2",
          subtype: hasDuplicate ? "duplicate_platform_fee" : "fee_overcharge",
          orderId: order.orderId,
          returnId: null,
          channel,
          sku: order.sku,
          expectedAmount: expected.totalFees,
          actualAmount: actualTotalFees,
          estimatedLoss: Math.max(0, feeDiff),
          summary: hasDuplicate
            ? `Potongan ganda terdeteksi (${duplicateComponents.join(", ")}), selisih Rp${feeDiff.toLocaleString("id-ID")}`
            : `Total potongan biaya Rp${actualTotalFees.toLocaleString("id-ID")} melebihi tarif seharusnya Rp${expected.totalFees.toLocaleString("id-ID")}`,
          details: {
            itemTotal,
            expected,
            actual: {
              adminFee: order.adminFee,
              serviceFee: order.serviceFee,
              paymentFee: order.paymentFee,
              totalFees: actualTotalFees,
            },
            duplicateComponents,
          },
        });
      }
    }

    // -----------------------------------------------------------------------
    // L4: Dana tidak cair / kurang cair tanpa penjelas
    // -----------------------------------------------------------------------
    if (order.status === "COMPLETED") {
      const itemTotal = order.itemPrice * order.qty;
      const shippingSellerBear =
        order.shippingFeeCharged - order.buyerPaidShipping;
      const expectedSettlementFromCharged =
        itemTotal -
        order.sellerVoucher -
        order.adminFee -
        order.serviceFee -
        order.paymentFee -
        shippingSellerBear;

      if (order.settlementAmount === null) {
        const daysSinceCompleted = order.completedDate
          ? diffDays(order.completedDate, referenceDate)
          : 0;
        if (daysSinceCompleted > 5) {
          candidates.push({
            candidateId: nextId("L4"),
            category: "L4",
            subtype: "missing_settlement",
            orderId: order.orderId,
            returnId: null,
            channel,
            sku: order.sku,
            expectedAmount: expectedSettlementFromCharged,
            actualAmount: 0,
            estimatedLoss: expectedSettlementFromCharged,
            summary: `Pesanan selesai ${daysSinceCompleted} hari lalu (${order.completedDate}) tanpa baris pencairan settlement`,
            details: {
              completedDate: order.completedDate,
              daysSinceCompleted,
              expectedSettlement: expectedSettlementFromCharged,
            },
          });
        }
      } else {
        const shortfall = expectedSettlementFromCharged - order.settlementAmount;
        if (shortfall >= 1000) {
          candidates.push({
            candidateId: nextId("L4"),
            category: "L4",
            subtype: "settlement_shortfall",
            orderId: order.orderId,
            returnId: null,
            channel,
            sku: order.sku,
            expectedAmount: expectedSettlementFromCharged,
            actualAmount: order.settlementAmount,
            estimatedLoss: shortfall,
            summary: `Nominal settlement cair kurang Rp${shortfall.toLocaleString("id-ID")} tanpa komponen potongan penjelas`,
            details: {
              settlementDate: order.settlementDate,
              expectedSettlement: expectedSettlementFromCharged,
              actualSettlement: order.settlementAmount,
              shortfall,
            },
          });
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // L3: Retur bermasalah (L3a, L3b, L3c)
  // -------------------------------------------------------------------------
  for (const ret of params.returns) {
    const order = orderMap.get(ret.orderId);
    const channel = (order?.channel ?? "shopee") as Channel;
    const sku = order?.sku ?? "UNKNOWN";

    // L3a: REFUNDED > 7 hari namun barang belum diterima gudang
    if (ret.status === "REFUNDED" && !ret.warehouseReceivedAt && ret.refundedAt) {
      const daysSinceRefund = diffDays(ret.refundedAt, referenceDate);
      if (daysSinceRefund > 7) {
        candidates.push({
          candidateId: nextId("L3"),
          category: "L3",
          subtype: "L3a_unreturned_item",
          orderId: ret.orderId,
          returnId: ret.returnId,
          channel,
          sku,
          expectedAmount: ret.refundAmount,
          actualAmount: 0,
          estimatedLoss: ret.refundAmount,
          summary: `Retur ${ret.returnId} sudah direfund ${daysSinceRefund} hari lalu namun barang belum kembali ke gudang`,
          details: {
            refundedAt: ret.refundedAt,
            daysSinceRefund,
            reason: ret.reason,
            buyerEvidence: ret.buyerEvidence,
          },
        });
        continue;
      }
    }

    // L3b: REFUNDED rusak/tidak sesuai tanpa bukti kuat atau diterima dalam kondisi GOOD
    if (
      ret.status === "REFUNDED" &&
      (ret.buyerEvidence === "none" || ret.conditionOnReceipt === "GOOD")
    ) {
      candidates.push({
        candidateId: nextId("L3"),
        category: "L3",
        subtype: "L3b_weak_evidence_or_good_condition",
        orderId: ret.orderId,
        returnId: ret.returnId,
        channel,
        sku,
        expectedAmount: ret.refundAmount,
        actualAmount: 0,
        estimatedLoss: ret.refundAmount,
        summary: `Retur ${ret.returnId} sudah direfund dengan bukti '${ret.buyerEvidence}' dan kondisi gudang '${ret.conditionOnReceipt ?? "N/A"}'`,
        details: {
          reason: ret.reason,
          reasonText: ret.reasonText,
          buyerEvidence: ret.buyerEvidence,
          conditionOnReceipt: ret.conditionOnReceipt,
          warehouseReceivedAt: ret.warehouseReceivedAt,
        },
      });
      continue;
    }

    // L3c: Request retur pending (REQUESTED) yang di luar batas 7 hari atau bukti lemah
    if (ret.status === "REQUESTED") {
      const daysAfterComplete = order?.completedDate
        ? diffDays(order.completedDate, ret.requestDate)
        : 0;
      const outOfWindow = daysAfterComplete > 7;
      const weakEvidence =
        ret.buyerEvidence === "none" || ret.reason === "changed_mind";

      if (outOfWindow || weakEvidence) {
        candidates.push({
          candidateId: nextId("L3"),
          category: "L3",
          subtype: outOfWindow
            ? "L3c_pending_out_of_window"
            : "L3c_pending_weak_evidence",
          orderId: ret.orderId,
          returnId: ret.returnId,
          channel,
          sku,
          expectedAmount: ret.refundAmount,
          actualAmount: 0,
          estimatedLoss: ret.refundAmount,
          summary: `Permintaan retur pending ${ret.returnId} (${ret.reason}, bukti: ${ret.buyerEvidence}${outOfWindow ? `, ${daysAfterComplete} hari pasca selesai` : ""})`,
          details: {
            requestDate: ret.requestDate,
            completedDate: order?.completedDate ?? null,
            daysAfterComplete,
            outOfWindow,
            reason: ret.reason,
            reasonText: ret.reasonText,
            buyerEvidence: ret.buyerEvidence,
          },
        });
      }
    }
  }

  const byCategory: Record<LeakageCategory, number> = {
    L1: 0,
    L2: 0,
    L3: 0,
    L4: 0,
  };
  let totalEstimatedLoss = 0;
  for (const c of candidates) {
    byCategory[c.category] += 1;
    totalEstimatedLoss += c.estimatedLoss;
  }

  return {
    batchId: params.batchId,
    referenceDate,
    totalOrders: params.orders.length,
    totalReturns: params.returns.length,
    totalCandidates: candidates.length,
    totalEstimatedLoss,
    byCategory,
    candidates,
  };
}

export async function prescreenBatchFromDb(
  db: AppDb,
  batchId: string,
  referenceDate?: string,
): Promise<CandidatesResponse> {
  const [batchOrders, batchReturns, allSkus, allFeeRules, allCourierRules] =
    await Promise.all([
      db.select().from(orders).where(eq(orders.batchId, batchId)),
      db.select().from(returns).where(eq(returns.batchId, batchId)),
      db.select().from(skuMaster),
      db.select().from(feeRules),
      db.select().from(courierRules),
    ]);

  return runDeterministicPrescreening({
    batchId,
    orders: batchOrders,
    returns: batchReturns,
    skus: allSkus,
    feeRules: allFeeRules,
    courierRules: allCourierRules,
    referenceDate,
  });
}
