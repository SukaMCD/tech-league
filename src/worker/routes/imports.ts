import { Hono } from "hono";
import Papa from "papaparse";
import { and, count, desc, eq } from "drizzle-orm";
import type { Env } from "../types";
import {
  LeakageCategoryEnum,
  OrderCsvRowSchema,
  ReturnCsvRowSchema,
  isValidIsoDate,
  isValidPeriod,
  type CsvRowError,
  type ImportBatchSummary,
  type ImportCsvResponse,
  type OrderCsvRow,
  type ReturnCsvRow,
} from "../../shared/types";
import { getDb } from "../db";
import { importBatches, returns } from "../db/schema";
import {
  insertImportBatchWithRows,
  writeAuditLog,
} from "../db/seed-service";
import { DEMO_STORE } from "../db/seed-data";
import { prescreenBatchFromDb } from "../services/prescreening";

const MAX_CSV_ROWS = 500;
const MAX_CSV_BYTES = 1 * 1024 * 1024; // 1 MB per uploaded CSV file
const MAX_MULTIPART_BYTES = MAX_CSV_BYTES * 2 + 256 * 1024;

function normalizeEmptyToNull(
  row: Record<string, unknown>,
  nullableKeys: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const key of nullableKeys) {
    const val = out[key];
    if (
      val === "" ||
      val === undefined ||
      (typeof val === "string" && val.trim() === "")
    ) {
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
    typeof (value as File).text === "function" &&
    "size" in value &&
    typeof (value as File).size === "number"
  );
}

export const importRoutes = new Hono<{ Bindings: Env }>();

importRoutes.get("/api/imports", async (c) => {
  const db = getDb(c.env.DB);
  const storeId = DEMO_STORE.id;

  const [batches, returnCountRows] = await Promise.all([
    db
      .select()
      .from(importBatches)
      .where(eq(importBatches.storeId, storeId))
      .orderBy(desc(importBatches.createdAt)),
    db
      .select({
        batchId: returns.batchId,
        total: count(),
      })
      .from(returns)
      .innerJoin(importBatches, eq(returns.batchId, importBatches.id))
      .where(eq(importBatches.storeId, storeId))
      .groupBy(returns.batchId),
  ]);

  const returnCounts = new Map<string, number>();
  for (const row of returnCountRows) {
    returnCounts.set(row.batchId, row.total);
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
  const storeId = DEMO_STORE.id;

  const contentLengthHeader = c.req.header("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
      return c.json(
        {
          error: "Ukuran total unggahan melebihi batas maksimal.",
          rowErrors: [],
        },
        413,
      );
    }
  }

  const formData = await c.req.formData().catch(() => null);
  if (!formData) {
    return c.json(
      {
        error: "Permintaan harus menggunakan multipart/form-data dengan berkas CSV.",
        rowErrors: [],
      },
      400,
    );
  }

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

  if (ordersFile.size === 0) {
    return c.json(
      { error: "Berkas CSV pesanan kosong.", rowErrors: [] },
      400,
    );
  }

  if (ordersFile.size > MAX_CSV_BYTES) {
    return c.json(
      {
        error: `Ukuran berkas CSV pesanan melebihi batas maksimal ${MAX_CSV_BYTES / (1024 * 1024)} MB.`,
        rowErrors: [],
      },
      413,
    );
  }

  if (isUploadedFile(returnsFile) && returnsFile.size > MAX_CSV_BYTES) {
    return c.json(
      {
        error: `Ukuran berkas CSV retur melebihi batas maksimal ${MAX_CSV_BYTES / (1024 * 1024)} MB.`,
        rowErrors: [],
      },
      413,
    );
  }

  if (
    typeof periodInput === "string" &&
    periodInput.trim().length > 0 &&
    !isValidPeriod(periodInput.trim())
  ) {
    return c.json(
      {
        error: `Format periode '${periodInput.trim()}' tidak valid. Gunakan format YYYY-MM.`,
        rowErrors: [],
      },
      400,
    );
  }

  const ordersText = await ordersFile.text();
  const parsedOrders = Papa.parse<Record<string, unknown>>(ordersText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });

  if (parsedOrders.data.length === 0 && parsedOrders.errors.length === 0) {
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
  const seenOrderIds = new Set<string>();
  const seenReturnIds = new Set<string>();

  for (const err of parsedOrders.errors) {
    rowErrors.push({
      file: "orders",
      row: typeof err.row === "number" ? err.row + 2 : 1,
      message: `Kesalahan parsing CSV (${err.code}): ${err.message}`,
    });
  }

  parsedOrders.data.forEach((raw, idx) => {
    const rowNum = idx + 2; // 1-indexed + header
    const normalized = normalizeEmptyToNull(raw, [
      "completed_date",
      "settlement_amount",
      "settlement_date",
    ]);
    const res = OrderCsvRowSchema.safeParse(normalized);
    if (!res.success) {
      rowErrors.push({
        file: "orders",
        row: rowNum,
        message: res.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
      return;
    }
    if (seenOrderIds.has(res.data.order_id)) {
      rowErrors.push({
        file: "orders",
        row: rowNum,
        message: `order_id '${res.data.order_id}' duplikat di dalam berkas pesanan.`,
      });
      return;
    }
    seenOrderIds.add(res.data.order_id);
    validOrders.push(res.data);
  });

  if (isUploadedFile(returnsFile) && returnsFile.size > 0) {
    const returnsText = await returnsFile.text();
    const parsedReturns = Papa.parse<Record<string, unknown>>(returnsText, {
      header: true,
      skipEmptyLines: "greedy",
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

    for (const err of parsedReturns.errors) {
      rowErrors.push({
        file: "returns",
        row: typeof err.row === "number" ? err.row + 2 : 1,
        message: `Kesalahan parsing CSV (${err.code}): ${err.message}`,
      });
    }

    parsedReturns.data.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const normalized = normalizeEmptyToNull(raw, [
        "refunded_at",
        "warehouse_received_at",
        "condition_on_receipt",
      ]);
      const res = ReturnCsvRowSchema.safeParse(normalized);
      if (!res.success) {
        rowErrors.push({
          file: "returns",
          row: rowNum,
          message: res.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        });
        return;
      }
      if (seenReturnIds.has(res.data.return_id)) {
        rowErrors.push({
          file: "returns",
          row: rowNum,
          message: `return_id '${res.data.return_id}' duplikat di dalam berkas retur.`,
        });
        return;
      }
      seenReturnIds.add(res.data.return_id);
      validReturns.push(res.data);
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

  await insertImportBatchWithRows(db, {
    batchId,
    storeId,
    source: "csv",
    period,
    createdAt,
    orders: validOrders,
    returns: validReturns,
  });

  await writeAuditLog(db, {
    actor: "user",
    event: "import_csv_uploaded",
    refType: "import_batch",
    refId: batchId,
    after: {
      storeId,
      period,
      orderCount: validOrders.length,
      returnCount: validReturns.length,
    },
  });

  const response: ImportCsvResponse = {
    batchId,
    storeId,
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
  const storeId = DEMO_STORE.id;
  const batchId = c.req.param("batchId");
  const categoryParam = c.req.query("category");
  const referenceDate = c.req.query("referenceDate")?.trim();

  if (referenceDate && !isValidIsoDate(referenceDate)) {
    return c.json(
      {
        error: `Parameter referenceDate '${referenceDate}' tidak valid. Gunakan format YYYY-MM-DD.`,
      },
      400,
    );
  }

  const existing = await db
    .select({ id: importBatches.id })
    .from(importBatches)
    .where(and(eq(importBatches.id, batchId), eq(importBatches.storeId, storeId)))
    .limit(1);

  if (existing.length === 0) {
    return c.json({ error: `Batch '${batchId}' tidak ditemukan.` }, 404);
  }

  const result = await prescreenBatchFromDb(db, batchId, referenceDate || undefined);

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
    const totalEstimatedLoss = filtered.reduce(
      (s, item) => s + item.estimatedLoss,
      0,
    );
    const totalClaimableLoss = filtered
      .filter((item) => item.claimable)
      .reduce((s, item) => s + item.estimatedLoss, 0);
    const totalPendingReturnExposure = filtered
      .filter((item) => !item.claimable)
      .reduce((s, item) => s + item.estimatedLoss, 0);

    return c.json({
      ...result,
      totalCandidates: filtered.length,
      totalEstimatedLoss,
      totalClaimableLoss,
      totalPendingReturnExposure,
      candidates: filtered,
    });
  }

  return c.json(result);
});
