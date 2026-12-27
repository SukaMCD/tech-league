import {
  blob,
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const stores = sqliteTable("stores", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerEmail: text("owner_email").notNull(),
  telegramChatId: text("telegram_chat_id"),
});

export const skuMaster = sqliteTable("sku_master", {
  sku: text("sku").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  weightG: integer("weight_g").notNull(),
  lengthCm: real("length_cm").notNull(),
  widthCm: real("width_cm").notNull(),
  heightCm: real("height_cm").notNull(),
  packagingG: integer("packaging_g").notNull(),
  hpp: integer("hpp").notNull(),
});

export const feeRules = sqliteTable(
  "fee_rules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    channel: text("channel").notNull(),
    category: text("category").notNull(),
    component: text("component").notNull(), // admin | service | payment
    rate: real("rate").notNull(),
    maxAmount: integer("max_amount"),
    program: text("program").notNull().default("standard"),
  },
  (table) => [
    index("idx_fee_rules_lookup").on(
      table.channel,
      table.category,
      table.component,
    ),
  ],
);

export const courierRules = sqliteTable("courier_rules", {
  courier: text("courier").primaryKey(),
  pricePerKg: integer("price_per_kg").notNull(),
  minKg: integer("min_kg").notNull().default(1),
});

export const importBatches = sqliteTable(
  "import_batches",
  {
    id: text("id").primaryKey(),
    storeId: text("store_id")
      .notNull()
      .references(() => stores.id),
    source: text("source").notNull(), // csv | demo
    period: text("period").notNull(),
    rowCount: integer("row_count").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_import_batches_store").on(table.storeId)],
);

export const orders = sqliteTable(
  "orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: text("batch_id")
      .notNull()
      .references(() => importBatches.id),
    orderId: text("order_id").notNull(),
    channel: text("channel").notNull(), // shopee | tokopedia | tiktok
    orderDate: text("order_date").notNull(),
    completedDate: text("completed_date"),
    status: text("status").notNull(), // COMPLETED | RETURNED | CANCELLED
    sku: text("sku").notNull(),
    qty: integer("qty").notNull(),
    itemPrice: integer("item_price").notNull(),
    sellerVoucher: integer("seller_voucher").notNull().default(0),
    adminFee: integer("admin_fee").notNull().default(0),
    serviceFee: integer("service_fee").notNull().default(0),
    paymentFee: integer("payment_fee").notNull().default(0),
    courier: text("courier").notNull(),
    awb: text("awb").notNull(),
    chargedWeightG: integer("charged_weight_g").notNull(),
    shippingFeeCharged: integer("shipping_fee_charged").notNull(),
    buyerPaidShipping: integer("buyer_paid_shipping").notNull().default(0),
    settlementAmount: integer("settlement_amount"),
    settlementDate: text("settlement_date"),
  },
  (table) => [
    index("idx_orders_batch").on(table.batchId),
    index("idx_orders_order_id").on(table.orderId),
    index("idx_orders_awb").on(table.awb),
  ],
);

export const returns = sqliteTable(
  "returns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: text("batch_id")
      .notNull()
      .references(() => importBatches.id),
    returnId: text("return_id").notNull(),
    orderId: text("order_id").notNull(),
    requestDate: text("request_date").notNull(),
    reason: text("reason").notNull(), // damaged | wrong_item | not_as_described | changed_mind
    reasonText: text("reason_text").notNull().default(""),
    buyerEvidence: text("buyer_evidence").notNull(), // none | photo | video
    refundAmount: integer("refund_amount").notNull(),
    status: text("status").notNull(), // REQUESTED | REFUNDED | REJECTED
    refundedAt: text("refunded_at"),
    warehouseReceivedAt: text("warehouse_received_at"),
    conditionOnReceipt: text("condition_on_receipt"), // GOOD | DAMAGED | MISSING
  },
  (table) => [
    index("idx_returns_batch").on(table.batchId),
    index("idx_returns_order_id").on(table.orderId),
    index("idx_returns_return_id").on(table.returnId),
  ],
);

export const auditRuns = sqliteTable(
  "audit_runs",
  {
    id: text("id").primaryKey(),
    batchId: text("batch_id")
      .notNull()
      .references(() => importBatches.id),
    instruction: text("instruction").notNull(),
    status: text("status").notNull(), // running | awaiting_approval | completed | failed
    planJson: text("plan_json"),
    totalsJson: text("totals_json"),
    stepCount: integer("step_count").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_audit_runs_batch").on(table.batchId)],
);

export const agentSteps = sqliteTable(
  "agent_steps",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => auditRuns.id),
    seq: integer("seq").notNull(),
    type: text("type").notNull(), // plan | thought | tool_call | tool_result | approval_request | human_decision | execution | final
    name: text("name").notNull(),
    inputJson: text("input_json"),
    outputJson: text("output_json"),
    durationMs: integer("duration_ms"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_agent_steps_run_seq").on(table.runId, table.seq)],
);

export const cases = sqliteTable(
  "cases",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => auditRuns.id),
    category: text("category").notNull(), // L1 | L2 | L3 | L4
    orderId: text("order_id").notNull(),
    returnId: text("return_id"),
    expectedAmount: integer("expected_amount").notNull(),
    actualAmount: integer("actual_amount").notNull(),
    lossAmount: integer("loss_amount").notNull(),
    confidence: real("confidence").notNull(),
    verdict: text("verdict").notNull(), // claim | write_off | manual_review | refund_decision
    evidenceJson: text("evidence_json").notNull(),
    status: text("status").notNull().default("open"),
  },
  (table) => [
    index("idx_cases_run").on(table.runId),
    index("idx_cases_order").on(table.orderId),
  ],
);

export const proposedActions = sqliteTable(
  "proposed_actions",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => auditRuns.id),
    caseId: text("case_id").references(() => cases.id),
    actionType: text("action_type").notNull(), // submit_dispute | decide_refund | send_notification
    payloadJson: text("payload_json").notNull(),
    rationale: text("rationale").notNull(),
    riskLevel: text("risk_level").notNull(), // low | medium | high
    status: text("status").notNull().default("pending"), // pending | approved | modified | rejected | executed | failed
    decidedBy: text("decided_by"),
    decidedAt: text("decided_at"),
    decisionNote: text("decision_note"),
    editedPayloadJson: text("edited_payload_json"),
  },
  (table) => [
    index("idx_proposed_actions_run").on(table.runId),
    index("idx_proposed_actions_status").on(table.status),
  ],
);

export const disputeTickets = sqliteTable(
  "dispute_tickets",
  {
    id: text("id").primaryKey(), // nomor tiket sandbox
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    channel: text("channel").notNull(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("submitted"), // submitted | under_review | accepted | rejected
    pdfKey: text("pdf_key"),
    pdfBlob: blob("pdf_blob", { mode: "buffer" }),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_dispute_tickets_case").on(table.caseId)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    actionId: text("action_id")
      .notNull()
      .references(() => proposedActions.id),
    channel: text("channel").notNull(), // email | telegram
    target: text("target").notNull(),
    status: text("status").notNull(),
    providerResponse: text("provider_response"),
    sentAt: text("sent_at").notNull(),
  },
  (table) => [index("idx_notifications_action").on(table.actionId)],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actor: text("actor").notNull(), // agent | user | system
    event: text("event").notNull(),
    refType: text("ref_type").notNull(),
    refId: text("ref_id").notNull(),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_audit_logs_created").on(table.createdAt)],
);
