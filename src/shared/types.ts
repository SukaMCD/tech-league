import { z } from "zod";

export const ChannelEnum = z.enum(["shopee", "tokopedia", "tiktok"]);
export type Channel = z.infer<typeof ChannelEnum>;

export const OrderStatusEnum = z.enum(["COMPLETED", "RETURNED", "CANCELLED"]);
export type OrderStatus = z.infer<typeof OrderStatusEnum>;

export const ReturnReasonEnum = z.enum([
  "damaged",
  "wrong_item",
  "not_as_described",
  "changed_mind",
]);
export type ReturnReason = z.infer<typeof ReturnReasonEnum>;

export const BuyerEvidenceEnum = z.enum(["none", "photo", "video"]);
export type BuyerEvidence = z.infer<typeof BuyerEvidenceEnum>;

export const ReturnStatusEnum = z.enum(["REQUESTED", "REFUNDED", "REJECTED"]);
export type ReturnStatus = z.infer<typeof ReturnStatusEnum>;

export const ReceiptConditionEnum = z.enum(["GOOD", "DAMAGED", "MISSING"]);
export type ReceiptCondition = z.infer<typeof ReceiptConditionEnum>;

export const LeakageCategoryEnum = z.enum(["L1", "L2", "L3", "L4"]);
export type LeakageCategory = z.infer<typeof LeakageCategoryEnum>;

export const CaseVerdictEnum = z.enum([
  "claim",
  "write_off",
  "manual_review",
  "refund_decision",
]);
export type CaseVerdict = z.infer<typeof CaseVerdictEnum>;

export const AuditRunStatusEnum = z.enum([
  "running",
  "awaiting_approval",
  "completed",
  "failed",
]);
export type AuditRunStatus = z.infer<typeof AuditRunStatusEnum>;

export const AgentStepTypeEnum = z.enum([
  "plan",
  "thought",
  "tool_call",
  "tool_result",
  "approval_request",
  "human_decision",
  "execution",
  "final",
]);
export type AgentStepType = z.infer<typeof AgentStepTypeEnum>;

export const ProposedActionTypeEnum = z.enum([
  "submit_dispute",
  "decide_refund",
  "send_notification",
]);
export type ProposedActionType = z.infer<typeof ProposedActionTypeEnum>;

export const ProposedActionStatusEnum = z.enum([
  "pending",
  "approved",
  "modified",
  "rejected",
  "executed",
  "failed",
]);
export type ProposedActionStatus = z.infer<typeof ProposedActionStatusEnum>;

export const RiskLevelEnum = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof RiskLevelEnum>;

export const DisputeTicketStatusEnum = z.enum([
  "submitted",
  "under_review",
  "accepted",
  "rejected",
]);
export type DisputeTicketStatus = z.infer<typeof DisputeTicketStatusEnum>;

export const AuditActorEnum = z.enum(["agent", "user", "system"]);
export type AuditActor = z.infer<typeof AuditActorEnum>;

export const OrderCsvRowSchema = z.object({
  order_id: z.string().min(1),
  channel: ChannelEnum,
  order_date: z.string().min(1),
  completed_date: z.string().nullable().optional(),
  status: OrderStatusEnum,
  sku: z.string().min(1),
  qty: z.coerce.number().int().positive(),
  item_price: z.coerce.number().int().nonnegative(),
  seller_voucher: z.coerce.number().int().nonnegative().default(0),
  admin_fee: z.coerce.number().int().nonnegative().default(0),
  service_fee: z.coerce.number().int().nonnegative().default(0),
  payment_fee: z.coerce.number().int().nonnegative().default(0),
  courier: z.string().min(1),
  awb: z.string().min(1),
  charged_weight_g: z.coerce.number().int().nonnegative(),
  shipping_fee_charged: z.coerce.number().int().nonnegative(),
  buyer_paid_shipping: z.coerce.number().int().nonnegative().default(0),
  settlement_amount: z.coerce.number().int().nullable().optional(),
  settlement_date: z.string().nullable().optional(),
});
export type OrderCsvRow = z.infer<typeof OrderCsvRowSchema>;

export const ReturnCsvRowSchema = z.object({
  return_id: z.string().min(1),
  order_id: z.string().min(1),
  request_date: z.string().min(1),
  reason: ReturnReasonEnum,
  reason_text: z.string().default(""),
  buyer_evidence: BuyerEvidenceEnum,
  refund_amount: z.coerce.number().int().nonnegative(),
  status: ReturnStatusEnum,
  refunded_at: z.string().nullable().optional(),
  warehouse_received_at: z.string().nullable().optional(),
  condition_on_receipt: ReceiptConditionEnum.nullable().optional(),
});
export type ReturnCsvRow = z.infer<typeof ReturnCsvRowSchema>;

export interface HealthResponse {
  status: "ok";
  runtime: string;
  timestamp: string;
}

export interface DemoStoreInfo {
  id: string;
  name: string;
  ownerEmail: string;
  telegramChatId: string | null;
}

export interface DemoLoginResponse {
  authenticated: true;
  store: DemoStoreInfo;
  seededMasterData: boolean;
}

export interface DemoResetResponse {
  reset: true;
  store: DemoStoreInfo;
  counts: {
    skus: number;
    feeRules: number;
    courierRules: number;
  };
}

export interface ImportDemoResponse {
  batchId: string;
  storeId: string;
  source: "demo";
  period: string;
  orderCount: number;
  returnCount: number;
  createdAt: string;
}

export interface GroundTruthCase {
  id: string;
  order_id: string;
  return_id?: string;
  category: LeakageCategory | "TRAP_NORMAL";
  subtype: string;
  expected_loss: number;
  expected_verdict: CaseVerdict | "normal";
  description: string;
}

export interface GroundTruthManifest {
  period: string;
  total_orders: number;
  total_returns: number;
  total_claimable_loss: number;
  anomalies: GroundTruthCase[];
  traps: GroundTruthCase[];
}
