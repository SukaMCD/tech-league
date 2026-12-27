import { Hono } from "hono";
import Papa from "papaparse";
import { desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import {
  LeakageCategoryEnum,
  OrderCsvRowSchema,
  ReturnCsvRowSchema,
  type CsvRowError,
  type ImportBatchSummary,
  type ImportCsvResponse,
  type OrderCsvRow,
  type ReturnCsvRow,
} from "../../shared/types";
import { getDb } from "../db";
import { importBatches, orders, returns } from "../db/schema";
import { DEMO_STORE } from "../db/seed-data";
import { ensureMasterDataSeeded, writeAuditLog } from "../db/seed-service";
import { prescreenBatchFromDb } from "../services/prescreening";

const MAX_CSV_ROWS = 500;

function normalizeEmptyToNull(
  row: Record<string, unknown>,
  nullableKeys: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const key of nullableKeys) {
    if (out[key] === "" || out[key] === undefined) {
      out[key] = null;
    }
  }
  return out;
}

function isUploadedFile(value: unknown): value is File {
  return (
    value !== null &&
    typeof value === "object" &&
    "text" in value &&
    typeof (value as File).text === "function"
  );
}

export const importRoutes = new Hono<{ Bindings: Env }>();

importRoutes.get("/api/imports", async (c) => {
  const db = getDb(c.env.DB);
  const batches = await db
    .select()
    .from(importBatches)
    .orderBy(desc(importBatches.createdAt));

  const allReturns = await db
    .select({ batchId: returns.batchId })
    .from(returns);
  const returnCounts = new Map<string, number>();
  for (const r of allReturns) {
    returnCounts.set(r.batchId, (returnCounts.get(r.batchId) ?? 0) + 1);
  }

  const summaries: ImportBatchSummary[] = batches.map((b) => ({
    id: b.id,
    storeId: b.storeId,
    source: b.source as "csv" | "demo",
    period: b.period,
    rowCount: b.rowCount,
    returnCount: returnCounts.get(b.id) ?? 0,
    createdAt: b.createdAt,
  }));

  return c.json({ batches: summaries });
});

importRoutes.post("/api/imports/csv", async (c) => {
  const db = getDb(c.env.DB);
  await ensureMasterDataSeeded(db);

  const formData = await c.req.formData();
  const ordersFile: unknown = formData.get("orders");
  const returnsFile: unknown = formData.get("returns");
  const periodInput: unknown = formData.get("period");

  if (!isUploadedFile(ordersFile)) {
    return c.json(
      {
        error: "Berkas CSV pesanan ('orders') wajib diunggah.",
        rowErrors: [],
      },
      400,
    );
  }

  const ordersText = await ordersFile.text();
  const parsedOrders = Papa.parse<Record<string, unknown>>(ordersText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (parsedOrders.data.length === 0) {
    return c.json(
      { error: "Berkas CSV pesanan kosong.", rowErrors: [] },
      400,
    );
  }
  if (parsedOrders.data.length > MAX_CSV_ROWS) {
    return c.json(
      {
        error: `Maksimal ${MAX_CSV_ROWS} baris pesanan per batch pada versi demo.`,
        rowErrors: [],
      },
      400,
    );
  }

  const rowErrors: CsvRowError[] = [];
  const validOrders: OrderCsvRow[] = [];
  const validReturns: ReturnCsvRow[] = [];

  parsedOrders.data.forEach((raw, idx) => {
    const normalized = normalizeEmptyToNull(raw, [
      "completed_date",
      "settlement_amount",
      "settlement_date",
    ]);
    const res = OrderCsvRowSchema.safeParse(normalized);
    if (!res.success) {
      rowErrors.push({
        file: "orders",
        row: idx + 2, // 1-indexed + header
        message: res.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
    } else {
      validOrders.push(res.data);
    }
  });

  if (isUploadedFile(returnsFile) && returnsFile.size > 0) {
    const returnsText = await returnsFile.text();
    const parsedReturns = Papa.parse<Record<string, unknown>>(returnsText, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });

    if (parsedReturns.data.length > MAX_CSV_ROWS) {
      return c.json(
        {
          error: `Maksimal ${MAX_CSV_ROWS} baris retur per batch pada versi demo.`,
          rowErrors: [],
        },
        400,
      );
    }

    parsedReturns.data.forEach((raw, idx) => {
      const normalized = normalizeEmptyToNull(raw, [
        "refunded_at",
        "warehouse_received_at",
        "condition_on_receipt",
      ]);
      const res = ReturnCsvRowSchema.safeParse(normalized);
      if (!res.success) {
        rowErrors.push({
          file: "returns",
          row: idx + 2,
          message: res.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        });
      } else {
        validReturns.push(res.data);
      }
    });
  }

  if (rowErrors.length > 0) {
    return c.json(
      {
        error: `Ditemukan ${rowErrors.length} kesalahan validasi baris CSV.`,
        rowErrors: rowErrors.slice(0, 50),
      },
      400,
    );
  }

  const period =
    typeof periodInput === "string" && periodInput.trim().length > 0
      ? periodInput.trim()
      : validOrders[0].order_date.slice(0, 7);

  const batchId = `batch_csv_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  await db.insert(importBatches).values({
    id: batchId,
    storeId: DEMO_STORE.id,
    source: "csv",
    period,
    rowCount: validOrders.length,
    createdAt,
  });

  // Chunk inserts to stay under D1's 100 bind-parameter limit
  const orderChunkSize = 4;
  for (let i = 0; i < validOrders.length; i += orderChunkSize) {
    const chunk = validOrders.slice(i, i + orderChunkSize);
    await db.insert(orders).values(
      chunk.map((o) => ({
        batchId,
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
    );
  }

  const returnChunkSize = 6;
  for (let i = 0; i < validReturns.length; i += returnChunkSize) {
    const chunk = validReturns.slice(i, i + returnChunkSize);
    await db.insert(returns).values(
      chunk.map((r) => ({
        batchId,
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
    );
  }

  await writeAuditLog(db, {
    actor: "user",
    event: "import_csv_uploaded",
    refType: "import_batch",
    refId: batchId,
    after: {
      period,
      orderCount: validOrders.length,
      returnCount: validReturns.length,
    },
  });

  const response: ImportCsvResponse = {
    batchId,
    storeId: DEMO_STORE.id,
    source: "csv",
    period,
    orderCount: validOrders.length,
    returnCount: validReturns.length,
    createdAt,
  };
  return c.json(response, 201);
});

importRoutes.get("/api/imports/:batchId/candidates", async (c) => {
  const db = getDb(c.env.DB);
  const batchId = c.req.param("batchId");
  const categoryParam = c.req.query("category");
  const referenceDate = c.req.query("referenceDate");

  const existing = await db
    .select()
    .from(importBatches)
    .where(eq(importBatches.id, batchId))
    .limit(1);

  if (existing.length === 0) {
    return c.json({ error: `Batch '${batchId}' tidak ditemukan.` }, 404);
  }

  const result = await prescreenBatchFromDb(db, batchId, referenceDate);

  if (categoryParam) {
    const parsedCat = LeakageCategoryEnum.safeParse(categoryParam);
    if (!parsedCat.success) {
      return c.json(
        { error: "Parameter category harus salah satu dari L1, L2, L3, L4." },
        400,
      );
    }
    const filtered = result.candidates.filter(
      (item) => item.category === parsedCat.data,
    );
    return c.json({
      ...result,
      totalCandidates: filtered.length,
      totalEstimatedLoss: filtered.reduce((s, item) => s + item.estimatedLoss, 0),
      candidates: filtered,
    });
  }

  return c.json(result);
});
