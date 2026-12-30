import { count } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { AuditActor, OrderCsvRow, ReturnCsvRow } from "../../shared/types";
import type { getDb } from "./index";
import {
  agentSteps,
  auditLogs,
  auditRuns,
  cases,
  courierRules,
  disputeTickets,
  feeRules,
  importBatches,
  notifications,
  orders,
  proposedActions,
  returns,
  skuMaster,
  stores,
} from "./schema";
import {
  DEMO_STORE,
  SEED_COURIER_RULES,
  SEED_FEE_RULES,
  SEED_SKUS,
  generateDemoDataset,
} from "./seed-data";

export type AppDb = ReturnType<typeof getDb>;

export async function writeAuditLog(
  db: AppDb,
  entry: {
    actor: AuditActor;
    event: string;
    refType: string;
    refId: string;
    before?: unknown;
    after?: unknown;
  },
) {
  await db.insert(auditLogs).values({
    id: `log_${crypto.randomUUID().slice(0, 12)}`,
    actor: entry.actor,
    event: entry.event,
    refType: entry.refType,
    refId: entry.refId,
    beforeJson: entry.before !== undefined ? JSON.stringify(entry.before) : null,
    afterJson: entry.after !== undefined ? JSON.stringify(entry.after) : null,
    createdAt: new Date().toISOString(),
  });
}

export async function ensureMasterDataSeeded(db: AppDb): Promise<boolean> {
  const existingStores = await db.select({ value: count() }).from(stores);
  if ((existingStores[0]?.value ?? 0) > 0) {
    return false;
  }

  await seedMasterTables(db);
  return true;
}

async function seedMasterTables(db: AppDb) {
  await db.insert(stores).values({
    id: DEMO_STORE.id,
    name: DEMO_STORE.name,
    ownerEmail: DEMO_STORE.ownerEmail,
    telegramChatId: DEMO_STORE.telegramChatId,
  });

  const skuChunkSize = 8;
  for (let i = 0; i < SEED_SKUS.length; i += skuChunkSize) {
    const chunk = SEED_SKUS.slice(i, i + skuChunkSize);
    await db.insert(skuMaster).values(
      chunk.map((s) => ({
        sku: s.sku,
        name: s.name,
        category: s.category,
        weightG: s.weightG,
        lengthCm: s.lengthCm,
        widthCm: s.widthCm,
        heightCm: s.heightCm,
        packagingG: s.packagingG,
        hpp: s.hpp,
      })),
    );
  }

  const feeChunkSize = 10;
  for (let i = 0; i < SEED_FEE_RULES.length; i += feeChunkSize) {
    const chunk = SEED_FEE_RULES.slice(i, i + feeChunkSize);
    await db.insert(feeRules).values(
      chunk.map((f) => ({
        channel: f.channel,
        category: f.category,
        component: f.component,
        rate: f.rate,
        maxAmount: f.maxAmount,
        program: f.program,
      })),
    );
  }

  await db.insert(courierRules).values(
    SEED_COURIER_RULES.map((c) => ({
      courier: c.courier,
      pricePerKg: c.pricePerKg,
      minKg: c.minKg,
    })),
  );
}

export async function resetDemoDatabase(db: AppDb) {
  // Delete in child-to-parent order to respect FK constraints
  await db.delete(notifications);
  await db.delete(disputeTickets);
  await db.delete(proposedActions);
  await db.delete(cases);
  await db.delete(agentSteps);
  await db.delete(auditRuns);
  await db.delete(returns);
  await db.delete(orders);
  await db.delete(importBatches);
  await db.delete(auditLogs);
  await db.delete(feeRules);
  await db.delete(courierRules);
  await db.delete(skuMaster);
  await db.delete(stores);

  await seedMasterTables(db);

  await writeAuditLog(db, {
    actor: "system",
    event: "demo_reset",
    refType: "store",
    refId: DEMO_STORE.id,
    after: {
      skus: SEED_SKUS.length,
      feeRules: SEED_FEE_RULES.length,
      courierRules: SEED_COURIER_RULES.length,
    },
  });

  return {
    store: DEMO_STORE,
    counts: {
      skus: SEED_SKUS.length,
      feeRules: SEED_FEE_RULES.length,
      courierRules: SEED_COURIER_RULES.length,
    },
  };
}

export async function insertImportBatchWithRows(
  db: AppDb,
  params: {
    batchId: string;
    storeId: string;
    source: "csv" | "demo";
    period: string;
    createdAt: string;
    orders: OrderCsvRow[];
    returns: ReturnCsvRow[];
  },
) {
  const insertBatchStmt = db.insert(importBatches).values({
    id: params.batchId,
    storeId: params.storeId,
    source: params.source,
    period: params.period,
    rowCount: params.orders.length,
    createdAt: params.createdAt,
  });

  // Chunk inserts to stay under Cloudflare D1's 100 bind-parameter limit per statement
  const chunkStmts: BatchItem<"sqlite">[] = [];
  const orderChunkSize = 4;
  for (let i = 0; i < params.orders.length; i += orderChunkSize) {
    const chunk = params.orders.slice(i, i + orderChunkSize);
    chunkStmts.push(
      db.insert(orders).values(
        chunk.map((o) => ({
          batchId: params.batchId,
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
      ),
    );
  }

  const returnChunkSize = 6;
  for (let i = 0; i < params.returns.length; i += returnChunkSize) {
    const chunk = params.returns.slice(i, i + returnChunkSize);
    chunkStmts.push(
      db.insert(returns).values(
        chunk.map((r) => ({
          batchId: params.batchId,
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
      ),
    );
  }

  await db.batch([insertBatchStmt, ...chunkStmts]);
}

export async function loadDemoBatch(
  db: AppDb,
  storeId: string = DEMO_STORE.id,
) {
  await ensureMasterDataSeeded(db);

  const { orders: demoOrders, returns: demoReturns } = generateDemoDataset();
  const batchId = `batch_demo_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  await insertImportBatchWithRows(db, {
    batchId,
    storeId,
    source: "demo",
    period: "2026-12",
    createdAt,
    orders: demoOrders,
    returns: demoReturns,
  });

  await writeAuditLog(db, {
    actor: "user",
    event: "import_demo_loaded",
    refType: "import_batch",
    refId: batchId,
    after: {
      storeId,
      orderCount: demoOrders.length,
      returnCount: demoReturns.length,
      period: "2026-12",
    },
  });

  return {
    batchId,
    storeId,
    source: "demo" as const,
    period: "2026-12",
    orderCount: demoOrders.length,
    returnCount: demoReturns.length,
    createdAt,
  };
}
