import type {
  AuditRunStatus,
  CaseVerdict,
  Channel,
  DisputeTicketStatus,
  LeakageCategory,
  ProposedActionStatus,
  ProposedActionType,
  ReturnStatus,
  RiskLevel,
} from "../../shared/types";

export function formatRupiah(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}Rp ${Math.abs(Math.round(amount)).toLocaleString("id-ID")}`;
}

export function formatWeightKg(grams: number): string {
  if (grams >= 1000) {
    return `${(grams / 1000).toLocaleString("id-ID", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })} kg`;
  }
  return `${grams.toLocaleString("id-ID")} g`;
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

export function formatCategoryLabel(category: LeakageCategory | string): string {
  switch (category) {
    case "L1":
      return "L1 Ongkir & Berat";
    case "L2":
      return "L2 Biaya Berlapis";
    case "L3":
      return "L3 Retur Bermasalah";
    case "L4":
      return "L4 Dana Tidak Cair";
    default:
      return category;
  }
}

export function formatCategoryShort(category: LeakageCategory | string): string {
  switch (category) {
    case "L1":
      return "Ongkir & Berat";
    case "L2":
      return "Biaya Platform";
    case "L3":
      return "Retur & Refund";
    case "L4":
      return "Settlement";
    default:
      return category;
  }
}

const SUBTYPE_LABELS: Record<string, string> = {
  shipping_weight_overcharge: "Selisih berat & ongkir kurir",
  weight_overcharge: "Selisih berat ongkir",
  volumetric_overcharge: "Selisih berat volumetrik",
  admin_fee_overcharge: "Biaya admin berlebih",
  service_fee_overcharge: "Biaya layanan berlebih",
  payment_fee_overcharge: "Biaya transaksi berlebih",
  multi_fee_overcharge: "Biaya platform berlebih (multi)",
  fee_overcharge: "Potongan biaya platform berlebih",
  duplicate_admin_fee: "Potongan biaya admin ganda",
  duplicate_service_fee: "Potongan biaya layanan ganda",
  duplicate_payment_fee: "Potongan biaya transaksi ganda",
  duplicate_platform_fee: "Potongan biaya platform ganda",
  L3a_unreturned_item: "Refund cair (> H+7) tanpa barang kembali",
  L3b_weak_evidence_or_good_condition: "Refund bukti lemah atau barang diterima GOOD",
  L3b_false_damage_claim: "Klaim rusak tanpa bukti (barang GOOD)",
  L3c_pending_out_of_window: "Retur pending melewati batas 7 hari",
  L3c_pending_weak_evidence: "Retur pending tanpa bukti kuat",
  L3c_pending_no_evidence_changed_mind: "Retur pending berubah pikiran tanpa bukti",
  missing_settlement: "Settlement belum cair (> H+5)",
  settlement_shortfall: "Nominal settlement kurang cair",
};

export function formatSubtypeLabel(subtype: string | undefined | null): string {
  if (!subtype) return "-";
  return SUBTYPE_LABELS[subtype] ?? subtype.replaceAll("_", " ");
}

export function formatRunStatusLabel(status: AuditRunStatus | string): string {
  switch (status) {
    case "running":
      return "Berjalan";
    case "awaiting_approval":
      return "Menunggu Approval";
    case "completed":
      return "Selesai";
    case "failed":
      return "Gagal";
    default:
      return status;
  }
}

export function formatActionTypeLabel(type: ProposedActionType | string): string {
  switch (type) {
    case "submit_dispute":
      return "Ajukan Banding Marketplace";
    case "decide_refund":
      return "Putuskan Refund Retur";
    case "send_notification":
      return "Kirim Notifikasi Ringkasan";
    default:
      return type;
  }
}

export function formatActionStatusLabel(
  status: ProposedActionStatus | string,
): string {
  switch (status) {
    case "pending":
      return "Menunggu Persetujuan";
    case "approved":
      return "Disetujui";
    case "modified":
      return "Diubah & Disetujui";
    case "rejected":
      return "Ditolak";
    case "executed":
      return "Sudah Dieksekusi";
    case "failed":
      return "Eksekusi Gagal";
    default:
      return status;
  }
}

export function formatCaseVerdictLabel(verdict: CaseVerdict | string): string {
  switch (verdict) {
    case "claim":
      return "Layak Klaim";
    case "refund_decision":
      return "Keputusan Retur";
    case "manual_review":
      return "Tinjau Manual";
    case "write_off":
      return "Write-Off";
    default:
      return verdict;
  }
}

export function formatRiskLevelLabel(risk: RiskLevel | string): string {
  switch (risk) {
    case "high":
      return "Risiko Tinggi";
    case "medium":
      return "Risiko Sedang";
    case "low":
      return "Risiko Rendah";
    default:
      return risk;
  }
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
      return [
        {
          key: "nilai",
          kind: "unchanged",
          beforeValue: beforeStr,
          afterValue: afterStr,
        },
      ];
    }
    return [
      {
        key: "nilai",
        kind: "changed",
        beforeValue: beforeStr,
        afterValue: afterStr,
      },
    ];
  }

  const keys = Array.from(
    new Set([
      ...Object.keys(beforeObj ?? {}),
      ...Object.keys(afterObj ?? {}),
    ]),
  ).sort();

  const rows: JsonDiffRow[] = [];
  for (const key of keys) {
    const hasBefore =
      beforeObj !== null &&
      Object.prototype.hasOwnProperty.call(beforeObj, key);
    const hasAfter =
      afterObj !== null && Object.prototype.hasOwnProperty.call(afterObj, key);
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
      rows.push({
        key,
        kind: "unchanged",
        beforeValue: bStr,
        afterValue: aStr,
      });
    }
  }
  return rows;
}
