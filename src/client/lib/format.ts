import type { Channel, DisputeTicketStatus, ReturnStatus } from "../../shared/types";

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

export function formatTimestampWib(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return iso;
  }
}

export function formatChannelLabel(channel: Channel | string): string {
  if (channel === "shopee") return "Shopee";
  if (channel === "tokopedia") return "Tokopedia";
  if (channel === "tiktok") return "TikTok Shop";
  return channel;
}

export function formatTicketStatusLabel(status: DisputeTicketStatus): string {
  switch (status) {
    case "submitted":
      return "Terkirim";
    case "under_review":
      return "Ditinjau";
    case "accepted":
      return "Diterima";
    case "rejected":
      return "Ditolak";
    default:
      return status;
  }
}

export function formatReturnStatusLabel(status: ReturnStatus): string {
  switch (status) {
    case "REQUESTED":
      return "Pending";
    case "REFUNDED":
      return "Refund Diterima";
    case "REJECTED":
      return "Refund Ditolak";
    default:
      return status;
  }
}

export function formatReturnReasonLabel(reason: string): string {
  switch (reason) {
    case "damaged":
      return "Barang rusak";
    case "wrong_item":
      return "Salah kirim";
    case "not_as_described":
      return "Tidak sesuai deskripsi";
    case "changed_mind":
      return "Berubah pikiran";
    default:
      return reason;
  }
}

const EVENT_LABELS: Record<string, string> = {
  demo_login: "Login demo toko",
  demo_reset: "Reset data demo",
  import_demo_loaded: "Dataset demo dimuat",
  import_csv_uploaded: "File CSV diunggah",
  audit_run_started: "Audit run dimulai",
  audit_run_completed: "Audit run selesai",
  audit_run_awaiting_approval: "Audit menunggu persetujuan",
  audit_run_failed: "Audit run gagal",
  plan_created: "Rencana audit dibuat",
  case_recorded: "Temuan kasus dicatat",
  dispute_drafted: "Draf klaim disusun",
  approval_requested: "Permintaan approval diajukan",
  action_approved: "Aksi disetujui pemilik",
  action_modified: "Aksi diubah pemilik",
  action_rejected: "Aksi ditolak (re-plan)",
  action_execution_failed: "Eksekusi aksi gagal",
  dispute_ticket_executed: "Tiket banding dieksekusi",
  refund_decision_executed: "Keputusan refund dieksekusi",
  sandbox_dispute_submitted: "Tiket masuk ke Sandbox",
  sandbox_return_decided: "Keputusan retur dicatat di Sandbox",
  rate_limit_exceeded: "Batas rate limit audit tercapai",
};

export function formatEventLabel(event: string): string {
  return EVENT_LABELS[event] ?? event.replaceAll("_", " ");
}

export interface JsonDiffRow {
  key: string;
  kind: "added" | "removed" | "changed" | "unchanged";
  beforeValue: string;
  afterValue: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringifyCompact(value: unknown): string {
  if (value === undefined) return "(kosong)";
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function computeJsonDiff(before: unknown, after: unknown): JsonDiffRow[] {
  const beforeObj = isPlainObject(before) ? before : null;
  const afterObj = isPlainObject(after) ? after : null;

  if (!beforeObj && !afterObj) {
    if (before === null && after === null) return [];
    const beforeStr = stringifyCompact(before);
    const afterStr = stringifyCompact(after);
    if (beforeStr === afterStr) {
      return [{ key: "nilai", kind: "unchanged", beforeValue: beforeStr, afterValue: afterStr }];
    }
    return [{ key: "nilai", kind: "changed", beforeValue: beforeStr, afterValue: afterStr }];
  }

  const keys = Array.from(
    new Set([
      ...Object.keys(beforeObj ?? {}),
      ...Object.keys(afterObj ?? {}),
    ]),
  ).sort();

  const rows: JsonDiffRow[] = [];
  for (const key of keys) {
    const hasBefore = beforeObj !== null && Object.prototype.hasOwnProperty.call(beforeObj, key);
    const hasAfter = afterObj !== null && Object.prototype.hasOwnProperty.call(afterObj, key);
    const bVal = hasBefore ? beforeObj[key] : undefined;
    const aVal = hasAfter ? afterObj[key] : undefined;
    const bStr = hasBefore ? stringifyCompact(bVal) : "(tidak ada)";
    const aStr = hasAfter ? stringifyCompact(aVal) : "(tidak ada)";

    if (!hasBefore && hasAfter) {
      rows.push({ key, kind: "added", beforeValue: "-", afterValue: aStr });
    } else if (hasBefore && !hasAfter) {
      rows.push({ key, kind: "removed", beforeValue: bStr, afterValue: "-" });
    } else if (bStr !== aStr) {
      rows.push({ key, kind: "changed", beforeValue: bStr, afterValue: aStr });
    } else {
      rows.push({ key, kind: "unchanged", beforeValue: bStr, afterValue: aStr });
    }
  }
  return rows;
}
