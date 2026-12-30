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

export interface CsvRowError {
  file: "orders" | "returns";
  row: number;
  message: string;
}

export interface ImportBatchSummary {
  id: string;
  storeId: string;
  source: "csv" | "demo";
  period: string;
  rowCount: number;
  returnCount: number;
  createdAt: string;
}

export interface ImportCsvResponse {
  batchId: string;
  storeId: string;
  source: "csv";
  period: string;
  orderCount: number;
  returnCount: number;
  createdAt: string;
}

export interface CandidateCase {
  candidateId: string;
  category: LeakageCategory;
  subtype: string;
  orderId: string;
  returnId: string | null;
  channel: Channel;
  sku: string;
  expectedAmount: number;
  actualAmount: number;
  estimatedLoss: number;
  summary: string;
  details: Record<string, unknown>;
}

export interface CandidatesResponse {
  batchId: string;
  referenceDate: string;
  totalOrders: number;
  totalReturns: number;
  totalCandidates: number;
  totalEstimatedLoss: number;
  byCategory: Record<LeakageCategory, number>;
  candidates: CandidateCase[];
}

export const SandboxDisputeRequestSchema = z.object({
  caseId: z.string().min(1),
  channel: ChannelEnum,
  amount: z.coerce.number().int().positive(),
  reason: z.string().min(3),
  pdfKey: z.string().nullable().optional(),
});
export type SandboxDisputeRequest = z.infer<typeof SandboxDisputeRequestSchema>;

export interface SandboxDisputeTicket {
  id: string;
  caseId: string;
  channel: Channel;
  amount: number;
  reason: string;
  status: DisputeTicketStatus;
  pdfKey: string | null;
  createdAt: string;
  orderId?: string | null;
  category?: LeakageCategory | null;
  pdfUrl?: string;
}

export interface SandboxReturnRecord {
  id: number;
  batchId: string;
  returnId: string;
  orderId: string;
  channel: Channel;
  sku: string;
  requestDate: string;
  reason: ReturnReason;
  reasonText: string;
  buyerEvidence: BuyerEvidence;
  refundAmount: number;
  status: ReturnStatus;
  refundedAt: string | null;
  warehouseReceivedAt: string | null;
  conditionOnReceipt: ReceiptCondition | null;
  decisionNote: string | null;
  decidedAt: string | null;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
}

export const SandboxReturnDecisionSchema = z.object({
  decision: z.enum(["accept", "reject"]),
  note: z.string().optional(),
  caseId: z.string().optional(),
});
export type SandboxReturnDecisionRequest = z.infer<
  typeof SandboxReturnDecisionSchema
>;

export interface CourierTrackingEvent {
  timestamp: string;
  location: string;
  status: string;
  note: string;
}

export interface CourierTrackingResponse {
  awb: string;
  courier: string;
  orderId: string;
  channel: Channel;
  chargedWeightG: number;
  skuExpectedWeightG: number;
  volumetricWeightKg: number;
  weightDiscrepancyG: number;
  deliveredDate: string | null;
  events: CourierTrackingEvent[];
}

export const PlanStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().optional(),
  status: z.enum(["pending", "in_progress", "done"]).default("pending"),
});
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const CreateRunRequestSchema = z.object({
  batchId: z.string().min(1),
  instruction: z.string().min(3).max(1000),
  referenceDate: z.string().optional(),
  execute: z.boolean().optional(),
});
export type CreateRunRequest = z.infer<typeof CreateRunRequestSchema>;

export interface AgentStepRecord {
  id: string;
  runId: string;
  seq: number;
  type: AgentStepType;
  name: string;
  input: unknown;
  output: unknown;
  durationMs: number | null;
  createdAt: string;
}

export interface AuditCaseRecord {
  id: string;
  runId: string;
  category: LeakageCategory;
  orderId: string;
  returnId: string | null;
  expectedAmount: number;
  actualAmount: number;
  lossAmount: number;
  confidence: number;
  verdict: CaseVerdict;
  evidence: Record<string, unknown>;
  status: string;
}

export interface ProposedActionRecord {
  id: string;
  runId: string;
  caseId: string | null;
  actionType: ProposedActionType;
  payload: Record<string, unknown>;
  rationale: string;
  riskLevel: RiskLevel;
  status: ProposedActionStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  editedPayload: Record<string, unknown> | null;
}

export interface AuditRunTotals {
  candidateCount: number;
  casesRecorded: number;
  totalLossDetected: number;
  pendingApprovals: number;
  toolCallsUsed: number;
  providerUsed?: "gemini" | "groq";
  fallbackTriggered?: boolean;
  errorMessage?: string;
}

export interface AuditRunSummary {
  id: string;
  batchId: string;
  instruction: string;
  status: AuditRunStatus;
  plan: PlanStep[];
  totals: AuditRunTotals | null;
  stepCount: number;
  createdAt: string;
}

export interface AuditRunDetail extends AuditRunSummary {
  steps: AgentStepRecord[];
  cases: AuditCaseRecord[];
  proposedActions: ProposedActionRecord[];
}

export const ActionDecisionRequestSchema = z
  .object({
    decision: z.enum(["approve", "modify", "reject"]),
    note: z.string().trim().optional(),
    edited_payload: z.record(z.unknown()).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "reject" && (!data.note || data.note.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Alasan penolakan wajib diisi minimal 3 karakter saat Reject.",
      });
    }
  });
export type ActionDecisionRequest = z.infer<typeof ActionDecisionRequestSchema>;

export interface EnrichedProposedAction extends ProposedActionRecord {
  caseSummary: {
    id: string;
    category: LeakageCategory;
    orderId: string;
    returnId: string | null;
    expectedAmount: number;
    actualAmount: number;
    lossAmount: number;
    verdict: CaseVerdict;
    status: string;
  } | null;
  pdfPreviewUrl: string | null;
}

export interface ActionExecutionResult {
  ticketId?: string;
  pdfUrl?: string;
  returnDecision?: {
    returnId: string;
    status: string;
  };
  notifications: Array<{
    channel: "telegram" | "email";
    status: string;
    target: string;
  }>;
}

export interface ActionDecisionResponse {
  actionId: string;
  decision: "approve" | "modify" | "reject";
  status: ProposedActionStatus;
  execution?: ActionExecutionResult;
  replan?: {
    replanSummary: string;
    newActionIds: string[];
    providerUsed: "gemini" | "groq";
  };
}

export interface DashboardSummaryResponse {
  totalBatches: number;
  totalOrdersImported: number;
  totalRuns: number;
  totalCases: number;
  totalLossDetected: number;
  totalClaimedAmount: number;
  pendingApprovalsCount: number;
  submittedTicketsCount: number;
  byCategory: Array<{
    category: LeakageCategory;
    count: number;
    lossAmount: number;
  }>;
  byChannel: Array<{
    channel: Channel;
    count: number;
    lossAmount: number;
  }>;
  recentRuns: AuditRunSummary[];
}

export interface AuditLogEntry {
  id: string;
  actor: AuditActor;
  event: string;
  refType: string;
  refId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}



