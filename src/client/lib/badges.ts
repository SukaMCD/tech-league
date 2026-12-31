import type {
  AuditRunStatus,
  CaseVerdict,
  DisputeTicketStatus,
  LeakageCategory,
  ProposedActionStatus,
  ReturnStatus,
  RiskLevel,
} from "../../shared/types";

export function categoryBadgeClass(_category: LeakageCategory | string): string {
  return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
}

export function runStatusBadgeClass(status: AuditRunStatus | string): string {
  switch (status) {
    case "awaiting_approval":
      return "bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] border-transparent font-semibold";
    case "failed":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    case "completed":
      return "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-transparent font-semibold";
    case "running":
    default:
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
  }
}

export function riskBadgeClass(risk: RiskLevel | string): string {
  switch (risk) {
    case "high":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    case "medium":
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
    case "low":
    default:
      return "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]";
  }
}

export function actionStatusBadgeClass(
  status: ProposedActionStatus | string,
): string {
  switch (status) {
    case "pending":
      return "bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] border-transparent font-semibold";
    case "executed":
    case "approved":
    case "modified":
      return "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-transparent font-semibold";
    case "rejected":
    case "failed":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    default:
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink-2)] border-[var(--sp-line)]";
  }
}

export function verdictBadgeClass(verdict: CaseVerdict | string): string {
  switch (verdict) {
    case "claim":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    case "refund_decision":
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
    case "manual_review":
      return "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line-strong)]";
    case "write_off":
    default:
      return "bg-[var(--sp-ledger)] text-[var(--sp-ink-muted)] border-[var(--sp-line)]";
  }
}

export function ticketStatusBadgeClass(status: DisputeTicketStatus): string {
  switch (status) {
    case "accepted":
      return "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-transparent font-semibold";
    case "rejected":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    case "under_review":
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
    case "submitted":
    default:
      return "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line-strong)]";
  }
}

export function returnStatusBadgeClass(status: ReturnStatus): string {
  switch (status) {
    case "REFUNDED":
      return "bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] border-[var(--sp-coral-line)]";
    case "REJECTED":
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink-2)] border-[var(--sp-line-strong)]";
    case "REQUESTED":
    default:
      return "bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] border-transparent font-semibold";
  }
}
