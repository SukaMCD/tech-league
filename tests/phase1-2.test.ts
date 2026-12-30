import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import Papa from "papaparse";
import {
  OrderCsvRowSchema,
  ReturnCsvRowSchema,
  isValidIsoDate,
  isValidPeriod,
  type GroundTruthManifest,
} from "../src/shared/types";
import {
  DEMO_DATASET_REFERENCE_DATE,
  SEED_COURIER_RULES,
  SEED_FEE_RULES,
  SEED_SKUS,
  generateDemoDataset,
} from "../src/worker/db/seed-data";
import { isHttpsRequest } from "../src/worker/routes/demo";
import {
  diffIsoDays,
  runDeterministicPrescreening,
  todayIsoDateUtc,
} from "../src/worker/services/prescreening";

const ROOT = process.cwd();

function toPrescreenInputs() {
  const { orders, returns, groundTruth } = generateDemoDataset();
  return {
    groundTruth,
    orders: orders.map((o) => ({
      orderId: o.order_id,
      channel: o.channel,
      orderDate: o.order_date,
      completedDate: o.completed_date ?? null,
      status: o.status,
      sku: o.sku,
      qty: o.qty,
      itemPrice: o.item_price,
      sellerVoucher: o.seller_voucher,
      adminFee: o.admin_fee,
      serviceFee: o.service_fee,
      paymentFee: o.payment_fee,
      courier: o.courier,
      awb: o.awb,
      chargedWeightG: o.charged_weight_g,
      shippingFeeCharged: o.shipping_fee_charged,
      buyerPaidShipping: o.buyer_paid_shipping,
      settlementAmount: o.settlement_amount ?? null,
      settlementDate: o.settlement_date ?? null,
    })),
    returns: returns.map((r) => ({
      returnId: r.return_id,
      orderId: r.order_id,
      requestDate: r.request_date,
      reason: r.reason,
      reasonText: r.reason_text,
      buyerEvidence: r.buyer_evidence,
      refundAmount: r.refund_amount,
      status: r.status,
      refundedAt: r.refunded_at ?? null,
      warehouseReceivedAt: r.warehouse_received_at ?? null,
      conditionOnReceipt: r.condition_on_receipt ?? null,
    })),
  };
}

test("date and period validators reject malformed calendar dates", () => {
  assert.equal(isValidIsoDate("2026-12-27"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-02-31"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("27-12-2026"), false);
  assert.equal(isValidIsoDate(""), false);

  assert.equal(isValidPeriod("2026-12"), true);
  assert.equal(isValidPeriod("2027-01"), true);
  assert.equal(isValidPeriod("2026-00"), false);
  assert.equal(isValidPeriod("2026-13"), false);
  assert.equal(isValidPeriod("2026-12-01"), false);

  assert.equal(diffIsoDays("2026-12-20", "2026-12-27"), 7);
  assert.equal(diffIsoDays("not-a-date", "2026-12-27"), null);
  assert.equal(diffIsoDays("2026-02-31", "2026-12-27"), null);
});

test("seed demo returns have chronological dates and match seed CSV files", () => {
  const { orders, returns, groundTruth } = generateDemoDataset();

  for (const ret of returns) {
    assert.equal(isValidIsoDate(ret.request_date), true, ret.return_id);
    if (ret.refunded_at) {
      assert.equal(isValidIsoDate(ret.refunded_at), true, ret.return_id);
      assert.ok(
        ret.refunded_at >= ret.request_date,
        `${ret.return_id}: refunded_at (${ret.refunded_at}) must be >= request_date (${ret.request_date})`,
      );
    }
    if (ret.warehouse_received_at) {
      assert.equal(
        isValidIsoDate(ret.warehouse_received_at),
        true,
        ret.return_id,
      );
      assert.ok(
        ret.warehouse_received_at >= ret.request_date,
        `${ret.return_id}: warehouse_received_at (${ret.warehouse_received_at}) must be >= request_date (${ret.request_date})`,
      );
      if (ret.refunded_at) {
        assert.ok(
          ret.warehouse_received_at >= ret.refunded_at,
          `${ret.return_id}: warehouse_received_at must be >= refunded_at`,
        );
      }
    }
  }

  const ordersCsv = fs.readFileSync(
    path.join(ROOT, "seed/orders_settlement_demo.csv"),
    "utf8",
  );
  const returnsCsv = fs.readFileSync(
    path.join(ROOT, "seed/returns_demo.csv"),
    "utf8",
  );
  const gtJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, "seed/ground_truth.json"), "utf8"),
  ) as GroundTruthManifest;

  const parsedOrders = Papa.parse<Record<string, unknown>>(ordersCsv, {
    header: true,
    skipEmptyLines: true,
  });
  const parsedReturns = Papa.parse<Record<string, unknown>>(returnsCsv, {
    header: true,
    skipEmptyLines: true,
  });

  assert.equal(parsedOrders.errors.length, 0);
  assert.equal(parsedReturns.errors.length, 0);
  assert.equal(parsedOrders.data.length, orders.length);
  assert.equal(parsedReturns.data.length, returns.length);

  parsedReturns.data.forEach((raw, idx) => {
    const normalized = {
      ...raw,
      refunded_at: raw.refunded_at || null,
      warehouse_received_at: raw.warehouse_received_at || null,
      condition_on_receipt: raw.condition_on_receipt || null,
    };
    const parsed = ReturnCsvRowSchema.parse(normalized);
    assert.deepEqual(parsed, returns[idx], `CSV return row ${idx + 2} mismatch`);
  });

  parsedOrders.data.forEach((raw, idx) => {
    const normalized = {
      ...raw,
      completed_date: raw.completed_date || null,
      settlement_amount:
        raw.settlement_amount === "" ? null : raw.settlement_amount,
      settlement_date: raw.settlement_date || null,
    };
    const parsed = OrderCsvRowSchema.parse(normalized);
    assert.deepEqual(parsed, orders[idx], `CSV order row ${idx + 2} mismatch`);
  });

  assert.deepEqual(groundTruth, gtJson);
});

test("prescreening on demo dataset matches ground truth subtypes, totals, and traps", () => {
  const { orders, returns, groundTruth } = toPrescreenInputs();
  const result = runDeterministicPrescreening({
    batchId: "batch_test_demo",
    orders,
    returns,
    skus: SEED_SKUS,
    feeRules: SEED_FEE_RULES,
    courierRules: SEED_COURIER_RULES,
    referenceDate: DEMO_DATASET_REFERENCE_DATE,
  });

  assert.equal(result.referenceDate, "2026-12-27");
  assert.equal(result.totalCandidates, 16);
  assert.deepEqual(result.byCategory, { L1: 6, L2: 4, L3: 4, L4: 2 });
  assert.equal(result.totalClaimableLoss, 504846);
  assert.equal(result.totalPendingReturnExposure, 225000);
  assert.equal(result.totalEstimatedLoss, 729846);
  assert.equal(result.dataWarnings.length, 0);

  // Verify L2 subtype labels match ground truth
  const l2ByOrder = new Map(
    result.candidates
      .filter((c) => c.category === "L2")
      .map((c) => [c.orderId, c]),
  );
  assert.equal(l2ByOrder.get("TKP-2612-0008")?.subtype, "admin_fee_overcharge");
  assert.equal(l2ByOrder.get("SHP-2612-0022")?.subtype, "duplicate_service_fee");
  assert.equal(l2ByOrder.get("TTK-2612-0036")?.subtype, "payment_fee_overcharge");
  assert.equal(l2ByOrder.get("TTK-2612-0048")?.subtype, "multi_fee_overcharge");

  // Verify traps are NOT flagged
  const trapIds = new Set(groundTruth.traps.map((t) => t.order_id));
  for (const cand of result.candidates) {
    assert.equal(
      trapIds.has(cand.orderId),
      false,
      `Trap order ${cand.orderId} should not be flagged`,
    );
  }
});

test("prescreening defaults referenceDate to today, rejects malformed referenceDate, and warns on bad dates and orphan returns", () => {
  const { orders } = toPrescreenInputs();
  const baseOrder = orders[0];

  const defaultResult = runDeterministicPrescreening({
    batchId: "batch_default_date",
    orders: [baseOrder],
    returns: [],
    skus: SEED_SKUS,
    feeRules: SEED_FEE_RULES,
    courierRules: SEED_COURIER_RULES,
  });
  assert.equal(defaultResult.referenceDate, todayIsoDateUtc());

  assert.throws(() =>
    runDeterministicPrescreening({
      batchId: "batch_bad_ref",
      orders: [baseOrder],
      returns: [],
      skus: SEED_SKUS,
      feeRules: SEED_FEE_RULES,
      courierRules: SEED_COURIER_RULES,
      referenceDate: "2026-02-31",
    }),
  );

  // Orphan return + malformed dates
  const edgeResult = runDeterministicPrescreening({
    batchId: "batch_edge",
    orders: [
      {
        ...baseOrder,
        orderId: "ORD-BAD-DATE",
        completedDate: "2026-02-30",
        settlementAmount: null,
        settlementDate: null,
      },
      {
        ...baseOrder,
        orderId: "ORD-RET-BAD-DATE",
        status: "RETURNED",
      },
    ],
    returns: [
      {
        returnId: "RET-ORPHAN",
        orderId: "ORD-DOES-NOT-EXIST",
        requestDate: "2026-12-10",
        reason: "damaged",
        reasonText: "rusak",
        buyerEvidence: "none",
        refundAmount: 50000,
        status: "REFUNDED",
        refundedAt: "2026-12-11",
        warehouseReceivedAt: null,
        conditionOnReceipt: null,
      },
      {
        returnId: "RET-BAD-REFUND-DATE",
        orderId: "ORD-RET-BAD-DATE",
        requestDate: "2026-12-10",
        reason: "damaged",
        reasonText: "rusak",
        buyerEvidence: "video",
        refundAmount: 50000,
        status: "REFUNDED",
        refundedAt: "invalid-date",
        warehouseReceivedAt: null,
        conditionOnReceipt: null,
      },
    ],
    skus: SEED_SKUS,
    feeRules: SEED_FEE_RULES,
    courierRules: SEED_COURIER_RULES,
    referenceDate: "2026-12-27",
  });

  // Orphan return must NOT produce a fabricated shopee/UNKNOWN candidate
  assert.equal(
    edgeResult.candidates.some((c) => c.returnId === "RET-ORPHAN"),
    false,
  );
  assert.ok(
    edgeResult.dataWarnings.some(
      (w) => w.code === "orphan_return" && w.returnId === "RET-ORPHAN",
    ),
  );
  assert.ok(
    edgeResult.dataWarnings.some(
      (w) => w.code === "malformed_date" && w.orderId === "ORD-BAD-DATE",
    ),
  );
  assert.ok(
    edgeResult.dataWarnings.some(
      (w) => w.code === "malformed_date" && w.returnId === "RET-BAD-REFUND-DATE",
    ),
  );
});

test("isHttpsRequest detects HTTPS via URL and X-Forwarded-Proto without downgrading HTTPS URLs", () => {
  assert.equal(isHttpsRequest("https://settleprofit.workers.dev/api/demo/login"), true);
  assert.equal(
    isHttpsRequest("https://settleprofit.workers.dev/api/demo/login", "http"),
    true,
  );
  assert.equal(isHttpsRequest("http://localhost:5173/api/demo/login"), false);
  assert.equal(
    isHttpsRequest("http://internal/api/demo/login", "https, http"),
    true,
  );
  assert.equal(
    isHttpsRequest("http://internal/api/demo/login", "http"),
    false,
  );
});

test("prescreening avoids false-positive L2 duplicate fees on low-value normal orders and negative L4 losses", () => {
  const result = runDeterministicPrescreening({
    batchId: "batch_l2_l4_guards",
    orders: [
      {
        // Rp2.500 item: expected admin=150, service=50, payment=38; exact match must NOT flag duplicate_platform_fee
        orderId: "ORD-LOW-VALUE-NORMAL",
        channel: "shopee",
        orderDate: "2026-12-10",
        completedDate: "2026-12-12",
        status: "COMPLETED",
        sku: "SKU-001",
        qty: 1,
        itemPrice: 2500,
        sellerVoucher: 0,
        adminFee: 150,
        serviceFee: 50,
        paymentFee: 38,
        courier: "JNE-REG",
        awb: "AWB-LOW-1",
        chargedWeightG: 1000,
        shippingFeeCharged: 10000,
        buyerPaidShipping: 10000,
        settlementAmount: 2262,
        settlementDate: "2026-12-14",
      },
      {
        // Expected service=100, actual=150 (+50 rounding) must NOT flag duplicate_service_fee
        orderId: "ORD-ROUNDING-50",
        channel: "shopee",
        orderDate: "2026-12-10",
        completedDate: "2026-12-12",
        status: "COMPLETED",
        sku: "SKU-001",
        qty: 1,
        itemPrice: 5000,
        sellerVoucher: 0,
        adminFee: 300,
        serviceFee: 150,
        paymentFee: 75,
        courier: "JNE-REG",
        awb: "AWB-LOW-2",
        chargedWeightG: 1000,
        shippingFeeCharged: 10000,
        buyerPaidShipping: 10000,
        settlementAmount: 4475,
        settlementDate: "2026-12-14",
      },
      {
        // Overdue order whose expected settlement is negative must NOT emit negative L4 claimable loss
        orderId: "ORD-NEG-SETTLEMENT",
        channel: "shopee",
        orderDate: "2026-12-01",
        completedDate: "2026-12-02",
        status: "COMPLETED",
        sku: "SKU-001",
        qty: 1,
        itemPrice: 10000,
        sellerVoucher: 20000,
        adminFee: 600,
        serviceFee: 200,
        paymentFee: 150,
        courier: "JNE-REG",
        awb: "AWB-NEG-1",
        chargedWeightG: 1000,
        shippingFeeCharged: 10000,
        buyerPaidShipping: 10000,
        settlementAmount: null,
        settlementDate: null,
      },
    ],
    returns: [],
    skus: SEED_SKUS,
    feeRules: SEED_FEE_RULES,
    courierRules: SEED_COURIER_RULES,
    referenceDate: "2026-12-27",
  });

  assert.equal(result.totalCandidates, 0);
  assert.equal(result.totalClaimableLoss, 0);
});

test("CSV row schemas reject whitespace-only IDs and blank required numeric fields", () => {
  const blankOrder = OrderCsvRowSchema.safeParse({
    order_id: "   ",
    channel: "shopee",
    order_date: "2026-12-10",
    completed_date: "2026-12-12",
    status: "COMPLETED",
    sku: "SKU-001",
    qty: "1",
    item_price: "",
    seller_voucher: "",
    admin_fee: "",
    service_fee: "",
    payment_fee: "",
    courier: "JNE-REG",
    awb: "AWB-1",
    charged_weight_g: "",
    shipping_fee_charged: "",
    buyer_paid_shipping: "",
    settlement_amount: null,
    settlement_date: null,
  });
  assert.equal(blankOrder.success, false);

  const blankReturn = ReturnCsvRowSchema.safeParse({
    return_id: "   ",
    order_id: "ORD-1",
    request_date: "2026-12-10",
    reason: "damaged",
    reason_text: "",
    buyer_evidence: "none",
    refund_amount: "",
    status: "REQUESTED",
    refunded_at: null,
    warehouse_received_at: null,
    condition_on_receipt: null,
  });
  assert.equal(blankReturn.success, false);

  const trimmedOrder = OrderCsvRowSchema.parse({
    order_id: " ORD-TRIM-1 ",
    channel: "shopee",
    order_date: "2026-12-10",
    completed_date: null,
    status: "COMPLETED",
    sku: " SKU-001 ",
    qty: "2",
    item_price: "50000",
    seller_voucher: "",
    admin_fee: "",
    service_fee: "",
    payment_fee: "",
    courier: " JNE-REG ",
    awb: " AWB-1 ",
    charged_weight_g: "1000",
    shipping_fee_charged: "10000",
    buyer_paid_shipping: "",
    settlement_amount: null,
    settlement_date: null,
  });
  assert.equal(trimmedOrder.order_id, "ORD-TRIM-1");
  assert.equal(trimmedOrder.sku, "SKU-001");
  assert.equal(trimmedOrder.seller_voucher, 0);
});
