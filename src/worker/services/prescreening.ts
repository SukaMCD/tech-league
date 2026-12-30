import { eq } from "drizzle-orm";
import {
  isValidIsoDate,
  type CandidateCase,
  type CandidatesResponse,
  type Channel,
  type LeakageCategory,
  type PrescreenDataWarning,
} from "../../shared/types";
import type { AppDb } from "../db/seed-service";
import {
  courierRules,
  feeRules,
  importBatches,
  orders,
  returns,
  skuMaster,
} from "../db/schema";
import { DEMO_DATASET_REFERENCE_DATE } from "../db/seed-data";
import {
  calculateExpectedOrderFees,
  calculateExpectedWeightAndShipping,
} from "./calculations";

export { calculateExpectedOrderFees, calculateExpectedWeightAndShipping };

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

type FeeComponent = "admin" | "service" | "payment";

const DUPLICATE_FEE_TOLERANCE = 50;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function todayIsoDateUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function diffIsoDays(fromIso: string, toIso: string): number | null {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) {
    return null;
  }
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return null;
  }
  return Math.floor((to - from) / MS_PER_DAY);
}

function classifyL2FeeAnomaly(params: {
  expected: { adminFee: number; serviceFee: number; paymentFee: number };
  actual: { adminFee: number; serviceFee: number; paymentFee: number };
}) {
  const entries: Array<{
    component: FeeComponent;
    expected: number;
    actual: number;
    diff: number;
  }> = [
    {
      component: "admin",
      expected: params.expected.adminFee,
      actual: params.actual.adminFee,
      diff: params.actual.adminFee - params.expected.adminFee,
    },
    {
      component: "service",
      expected: params.expected.serviceFee,
      actual: params.actual.serviceFee,
      diff: params.actual.serviceFee - params.expected.serviceFee,
    },
    {
      component: "payment",
      expected: params.expected.paymentFee,
      actual: params.actual.paymentFee,
      diff: params.actual.paymentFee - params.expected.paymentFee,
    },
  ];

  // Duplicate fee means charged approximately 2x the expected tariff, not any >= 2x overcharge or low-value rounding
  const duplicateComponents = entries
    .filter(
      (e) =>
        e.expected > DUPLICATE_FEE_TOLERANCE &&
        e.diff > DUPLICATE_FEE_TOLERANCE &&
        Math.abs(e.actual - e.expected * 2) <=
          Math.min(DUPLICATE_FEE_TOLERANCE, Math.floor(e.expected * 0.25)),
    )
    .map((e) => e.component);

  const overchargedComponents = entries
    .filter((e) => e.diff > DUPLICATE_FEE_TOLERANCE)
    .map((e) => e.component);

  const isPureDuplicate =
    duplicateComponents.length > 0 &&
    overchargedComponents.every((c) => duplicateComponents.includes(c));

  let subtype: string;
  if (isPureDuplicate) {
    subtype =
      duplicateComponents.length === 1
        ? `duplicate_${duplicateComponents[0]}_fee`
        : "duplicate_platform_fee";
  } else if (overchargedComponents.length > 1) {
    subtype = "multi_fee_overcharge";
  } else if (overchargedComponents.length === 1) {
    subtype = `${overchargedComponents[0]}_fee_overcharge`;
  } else {
    subtype = "fee_overcharge";
  }

  return {
    subtype,
    isPureDuplicate,
    duplicateComponents,
    overchargedComponents,
    componentDiffs: {
      adminFee: entries[0].diff,
      serviceFee: entries[1].diff,
      paymentFee: entries[2].diff,
    },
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
  const referenceDate = params.referenceDate ?? todayIsoDateUtc();
  if (!isValidIsoDate(referenceDate)) {
    throw new Error(
      `Tanggal referensi '${referenceDate}' tidak valid. Gunakan format YYYY-MM-DD.`,
    );
  }

  const skuMap = new Map(params.skus.map((s) => [s.sku, s]));
  const courierMap = new Map(params.courierRules.map((c) => [c.courier, c]));
  const orderMap = new Map(params.orders.map((o) => [o.orderId, o]));

  const candidates: CandidateCase[] = [];
  const dataWarnings: PrescreenDataWarning[] = [];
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
          claimable: true,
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

      const classification = classifyL2FeeAnomaly({
        expected,
        actual: {
          adminFee: order.adminFee,
          serviceFee: order.serviceFee,
          paymentFee: order.paymentFee,
        },
      });

      if (
        feeDiff >= 1000 ||
        (feeDiff > DUPLICATE_FEE_TOLERANCE &&
          classification.duplicateComponents.length > 0)
      ) {
        const lossAmount = Math.max(0, feeDiff);
        const dupLabels = classification.duplicateComponents.map(
          (c) => `${c}_fee`,
        );
        const overLabels = classification.overchargedComponents.map(
          (c) => `${c}_fee`,
        );

        candidates.push({
          candidateId: nextId("L2"),
          category: "L2",
          subtype: classification.subtype,
          orderId: order.orderId,
          returnId: null,
          channel,
          sku: order.sku,
          expectedAmount: expected.totalFees,
          actualAmount: actualTotalFees,
          estimatedLoss: lossAmount,
          claimable: true,
          summary: classification.isPureDuplicate
            ? `Potongan ganda terdeteksi (${dupLabels.join(", ")}), selisih Rp${lossAmount.toLocaleString("id-ID")}`
            : `Potongan biaya berlebih (${overLabels.join(", ") || "total"}): Rp${actualTotalFees.toLocaleString("id-ID")} melebihi tarif seharusnya Rp${expected.totalFees.toLocaleString("id-ID")}`,
          details: {
            itemTotal,
            expected,
            actual: {
              adminFee: order.adminFee,
              serviceFee: order.serviceFee,
              paymentFee: order.paymentFee,
              totalFees: actualTotalFees,
            },
            componentDiffs: classification.componentDiffs,
            duplicateComponents: dupLabels,
            overchargedComponents: overLabels,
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
        if (order.completedDate) {
          const daysSinceCompleted = diffIsoDays(
            order.completedDate,
            referenceDate,
          );
          if (daysSinceCompleted === null) {
            dataWarnings.push({
              code: "malformed_date",
              orderId: order.orderId,
              returnId: null,
              message: `Format completed_date '${order.completedDate}' pada order '${order.orderId}' tidak valid.`,
              details: { field: "completed_date", value: order.completedDate },
            });
          } else if (daysSinceCompleted > 5 && expectedSettlementFromCharged > 0) {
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
              claimable: true,
              summary: `Pesanan selesai ${daysSinceCompleted} hari lalu (${order.completedDate}) tanpa baris pencairan settlement`,
              details: {
                completedDate: order.completedDate,
                daysSinceCompleted,
                expectedSettlement: expectedSettlementFromCharged,
              },
            });
          }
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
            claimable: true,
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
    if (!order) {
      dataWarnings.push({
        code: "orphan_return",
        orderId: ret.orderId,
        returnId: ret.returnId,
        message: `Retur '${ret.returnId}' merujuk order '${ret.orderId}' yang tidak ditemukan pada batch ini.`,
        details: {
          status: ret.status,
          refundAmount: ret.refundAmount,
          requestDate: ret.requestDate,
        },
      });
      continue;
    }

    const channel = order.channel as Channel;
    const sku = order.sku;

    // L3a: REFUNDED > 7 hari namun barang belum diterima gudang
    if (ret.status === "REFUNDED" && !ret.warehouseReceivedAt && ret.refundedAt) {
      const daysSinceRefund = diffIsoDays(ret.refundedAt, referenceDate);
      if (daysSinceRefund === null) {
        dataWarnings.push({
          code: "malformed_date",
          orderId: ret.orderId,
          returnId: ret.returnId,
          message: `Format refunded_at '${ret.refundedAt}' pada retur '${ret.returnId}' tidak valid.`,
          details: { field: "refunded_at", value: ret.refundedAt },
        });
      } else if (daysSinceRefund > 7) {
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
          claimable: true,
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
        claimable: true,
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
      let daysAfterComplete: number | null = null;
      if (!isValidIsoDate(ret.requestDate)) {
        dataWarnings.push({
          code: "malformed_date",
          orderId: ret.orderId,
          returnId: ret.returnId,
          message: `Format request_date '${ret.requestDate}' pada retur '${ret.returnId}' tidak valid.`,
          details: { field: "request_date", value: ret.requestDate },
        });
      } else if (order.completedDate) {
        daysAfterComplete = diffIsoDays(order.completedDate, ret.requestDate);
        if (daysAfterComplete === null) {
          dataWarnings.push({
            code: "malformed_date",
            orderId: ret.orderId,
            returnId: ret.returnId,
            message: `Format completed_date '${order.completedDate}' pada order '${order.orderId}' tidak valid.`,
            details: { field: "completed_date", value: order.completedDate },
          });
        }
      }

      const outOfWindow = daysAfterComplete !== null && daysAfterComplete > 7;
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
          claimable: false,
          summary: `Permintaan retur pending ${ret.returnId} (${ret.reason}, bukti: ${ret.buyerEvidence}${outOfWindow ? `, ${daysAfterComplete} hari pasca selesai` : ""})`,
          details: {
            requestDate: ret.requestDate,
            completedDate: order.completedDate,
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
  let totalClaimableLoss = 0;
  let totalPendingReturnExposure = 0;
  for (const c of candidates) {
    byCategory[c.category] += 1;
    totalEstimatedLoss += c.estimatedLoss;
    if (c.claimable) {
      totalClaimableLoss += c.estimatedLoss;
    } else {
      totalPendingReturnExposure += c.estimatedLoss;
    }
  }

  return {
    batchId: params.batchId,
    referenceDate,
    totalOrders: params.orders.length,
    totalReturns: params.returns.length,
    totalCandidates: candidates.length,
    totalEstimatedLoss,
    totalClaimableLoss,
    totalPendingReturnExposure,
    byCategory,
    candidates,
    dataWarnings,
  };
}

export async function prescreenBatchFromDb(
  db: AppDb,
  batchId: string,
  referenceDate?: string,
): Promise<CandidatesResponse> {
  const [
    batchRows,
    batchOrders,
    batchReturns,
    allSkus,
    allFeeRules,
    allCourierRules,
  ] = await Promise.all([
    db
      .select({ source: importBatches.source })
      .from(importBatches)
      .where(eq(importBatches.id, batchId))
      .limit(1),
    db.select().from(orders).where(eq(orders.batchId, batchId)),
    db.select().from(returns).where(eq(returns.batchId, batchId)),
    db.select().from(skuMaster),
    db.select().from(feeRules),
    db.select().from(courierRules),
  ]);

  const trimmedRef = referenceDate?.trim();
  const effectiveReferenceDate =
    trimmedRef && trimmedRef.length > 0
      ? trimmedRef
      : batchRows[0]?.source === "demo"
        ? DEMO_DATASET_REFERENCE_DATE
        : todayIsoDateUtc();

  return runDeterministicPrescreening({
    batchId,
    orders: batchOrders,
    returns: batchReturns,
    skus: allSkus,
    feeRules: allFeeRules,
    courierRules: allCourierRules,
    referenceDate: effectiveReferenceDate,
  });
}
