import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import type {
  ActionDecisionResponse,
  Channel,
  EnrichedProposedAction,
  ProposedActionStatus,
} from "../../shared/types";
import {
  getActions,
  getCasePdfUrl,
  submitActionDecision,
} from "../lib/api";
import {
  actionStatusBadgeClass,
  categoryBadgeClass,
  riskBadgeClass,
} from "../lib/badges";
import {
  formatActionStatusLabel,
  formatActionTypeLabel,
  formatChannelLabel,
  formatRiskLevelLabel,
  formatRupiah,
} from "../lib/format";
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface ApprovalInboxPageProps {
  refreshKey?: number;
  onNavigate: (path: string) => void;
  onActionsUpdated?: () => void;
}

type StatusFilter = "pending" | "executed" | "rejected" | "";

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "executed", label: "Selesai" },
  { value: "rejected", label: "Ditolak" },
  { value: "", label: "Semua" },
];

function getNumberField(obj: Record<string, unknown>, key: string): number {
  const val = obj[key];
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function getStringField(obj: Record<string, unknown>, key: string): string {
  const val = obj[key];
  return typeof val === "string" ? val : "";
}

interface ModifyDraft {
  amount: string;
  reason: string;
  decision: "accept" | "reject";
  subject: string;
  message: string;
  note: string;
}

export function ApprovalInboxPage({
  refreshKey = 0,
  onNavigate,
  onActionsUpdated,
}: ApprovalInboxPageProps) {
  const [statusTab, setStatusTab] = useState<StatusFilter>("pending");
  const [actions, setActions] = useState<EnrichedProposedAction[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<"approve" | "modify" | "reject" | null>(null);

  const [modifyOpenId, setModifyOpenId] = useState<string | null>(null);
  const [modifyDraft, setModifyDraft] = useState<ModifyDraft>({
    amount: "",
    reason: "",
    decision: "reject",
    subject: "",
    message: "",
    note: "",
  });

  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectValidationError, setRejectValidationError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    actionId: string;
    runId: string;
    response: ActionDecisionResponse;
  } | null>(null);

  const [pdfPreviewModal, setPdfPreviewModal] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const pdfModalRef = useRef<HTMLDivElement | null>(null);
  const closePdfBtnRef = useRef<HTMLButtonElement | null>(null);

  const loadActions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getActions({
        status: statusTab ? (statusTab as ProposedActionStatus) : undefined,
      });
      setActions(res.actions);
      if (statusTab === "" || statusTab === "pending") {
        setPendingCount(res.pendingCount);
      } else {
        const pendingRes = await getActions({ status: "pending" });
        setPendingCount(pendingRes.pendingCount);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat Approval Inbox.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [statusTab]);

  useEffect(() => {
    void loadActions();
  }, [loadActions, refreshKey]);

  useEffect(() => {
    if (!pdfPreviewModal) return;
    closePdfBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPdfPreviewModal(null);
        return;
      }
      if (e.key === "Tab" && pdfModalRef.current) {
        const focusable = Array.from(
          pdfModalRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pdfPreviewModal]);

  const openModifyPanel = (action: EnrichedProposedAction) => {
    setRejectOpenId(null);
    setRejectValidationError(null);
    const effective = action.editedPayload ?? action.payload;
    const amountNum =
      getNumberField(effective, "amount") || action.caseSummary?.lossAmount || 0;
    const reasonStr = getStringField(effective, "reason") || action.rationale;
    const refundDecision =
      getStringField(effective, "decision") === "accept" ? "accept" : "reject";
    const subjectStr =
      getStringField(effective, "subject") || "Notifikasi Audit Settleprofit";
    const messageStr = getStringField(effective, "message") || action.rationale;
    setModifyDraft({
      amount: String(amountNum),
      reason: reasonStr,
      decision: refundDecision,
      subject: subjectStr,
      message: messageStr,
      note: "",
    });
    setModifyOpenId((prev) => (prev === action.id ? null : action.id));
  };

  const openRejectPanel = (action: EnrichedProposedAction) => {
    setModifyOpenId(null);
    setRejectValidationError(null);
    setRejectNote("");
    setRejectOpenId((prev) => (prev === action.id ? null : action.id));
  };

  const handleApprove = async (action: EnrichedProposedAction) => {
    setBusyActionId(action.id);
    setBusyMode("approve");
    setError(null);
    try {
      const response = await submitActionDecision(action.id, {
        decision: "approve",
      });
      setFeedback({ actionId: action.id, runId: action.runId, response });
      setModifyOpenId(null);
      setRejectOpenId(null);
      await loadActions();
      onActionsUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal approve aksi.");
    } finally {
      setBusyActionId(null);
      setBusyMode(null);
    }
  };

  const handleModifySubmit = async (
    e: React.FormEvent,
    action: EnrichedProposedAction,
  ) => {
    e.preventDefault();
    setError(null);

    const editedPayload: Record<string, unknown> = {};
    if (action.actionType === "submit_dispute") {
      const numericAmount = Math.round(Number(modifyDraft.amount));
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        setError("Nominal klaim harus angka positif.");
        return;
      }
      editedPayload.amount = numericAmount;
      if (modifyDraft.reason.trim().length >= 3) {
        editedPayload.reason = modifyDraft.reason.trim();
      }
      const effective = action.editedPayload ?? action.payload;
      const ch = getStringField(effective, "channel");
      if (ch === "shopee" || ch === "tokopedia" || ch === "tiktok") {
        editedPayload.channel = ch as Channel;
      }
    } else if (action.actionType === "decide_refund") {
      editedPayload.decision = modifyDraft.decision;
      if (modifyDraft.reason.trim().length >= 3) {
        editedPayload.reason = modifyDraft.reason.trim();
      }
    } else {
      if (modifyDraft.subject.trim().length >= 3) {
        editedPayload.subject = modifyDraft.subject.trim();
      }
      if (modifyDraft.message.trim().length >= 3) {
        editedPayload.message = modifyDraft.message.trim();
      }
    }

    setBusyActionId(action.id);
    setBusyMode("modify");
    try {
      const response = await submitActionDecision(action.id, {
        decision: "modify",
        note: modifyDraft.note.trim() || undefined,
        edited_payload: editedPayload,
      });
      setFeedback({ actionId: action.id, runId: action.runId, response });
      setModifyOpenId(null);
      await loadActions();
      onActionsUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan modify.");
    } finally {
      setBusyActionId(null);
      setBusyMode(null);
    }
  };

  const handleRejectSubmit = async (
    e: React.FormEvent,
    action: EnrichedProposedAction,
  ) => {
    e.preventDefault();
    const trimmed = rejectNote.trim();
    if (trimmed.length < 3) {
      setRejectValidationError("Alasan wajib minimal 3 karakter.");
      return;
    }
    setRejectValidationError(null);
    setError(null);
    setBusyActionId(action.id);
    setBusyMode("reject");
    try {
      const response = await submitActionDecision(action.id, {
        decision: "reject",
        note: trimmed,
      });
      setFeedback({ actionId: action.id, runId: action.runId, response });
      setRejectOpenId(null);
      setRejectNote("");
      await loadActions();
      onActionsUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menolak aksi.");
    } finally {
      setBusyActionId(null);
      setBusyMode(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Giant Pending Count */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <div className="flex items-end gap-5">
          <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
            APPROVAL
          </h1>
          <div className="flex items-baseline gap-2">
            <CountUpInt
              value={pendingCount}
              className="sp-num-hero text-5xl sm:text-6xl text-[var(--sp-coral)]"
            />
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
              Pending
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1" role="tablist" aria-label="Filter status">
            {STATUS_TABS.map((tab) => {
              const active = statusTab === tab.value;
              return (
                <button
                  key={tab.value || "all"}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusTab(tab.value)}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-sm font-mono text-xs border transition-colors ${
                    active
                      ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-[var(--sp-ink)] font-semibold"
                      : "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="sp-btn-ghost min-h-[36px] px-3"
            aria-label="Segarkan approval"
            onClick={() => void loadActions()}
            disabled={isLoading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "sp-stream-spinner" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="border border-[var(--sp-coral-line)] bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] px-4 py-2.5 text-xs font-mono flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <section
          role="status"
          className="sp-panel-strong px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--sp-ink)] shrink-0" aria-hidden="true" />
            <span className="text-[var(--sp-ink)] font-semibold">
              {feedback.response.decision.toUpperCase()} · {formatActionStatusLabel(feedback.response.status)}
            </span>
            {feedback.response.execution?.ticketId && (
              <span className="px-2 py-0.5 rounded-sm bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] font-bold">
                {feedback.response.execution.ticketId}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(`/runs/${feedback.runId}`)}
              className="sp-btn-ghost min-h-[32px] px-2.5 text-[11px]"
            >
              Trace
            </button>
            <button
              type="button"
              aria-label="Tutup ringkasan"
              onClick={() => setFeedback(null)}
              className="p-1 text-[var(--sp-ink-muted)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Action Ledger Cards */}
      {isLoading ? (
        <div className="sp-panel p-10 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
          Memuat antrean...
        </div>
      ) : actions.length === 0 ? (
        <div className="sp-panel p-10 text-center space-y-3">
          <p className="font-mono text-xs text-[var(--sp-ink-muted)]">
            Antrean kosong.
          </p>
          <button
            type="button"
            className="sp-btn-lime"
            onClick={() => onNavigate("/runs")}
          >
            Buka Audit Run
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {actions.map((action) => {
            const effectivePayload = action.editedPayload ?? action.payload;
            const wasModified = action.editedPayload !== null;
            const amount =
              getNumberField(effectivePayload, "amount") ||
              action.caseSummary?.lossAmount ||
              0;
            const reason =
              getStringField(effectivePayload, "reason") ||
              getStringField(effectivePayload, "message") ||
              action.rationale;
            const isPending = action.status === "pending";
            const isBusy = busyActionId === action.id;
            const modifyOpen = modifyOpenId === action.id;
            const rejectOpen = rejectOpenId === action.id;
            const pdfUrl = action.caseId ? getCasePdfUrl(action.caseId) : null;

            return (
              <article key={action.id} className="sp-ledger p-4 sm:p-5 space-y-4">
                <CrosshairCorners />
                {/* Card Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      <span
                        className={`px-2 py-0.5 border rounded-[2px] ${actionStatusBadgeClass(action.status)}`}
                      >
                        {formatActionStatusLabel(action.status)}
                      </span>
                      <span
                        className={`px-2 py-0.5 border rounded-[2px] ${riskBadgeClass(action.riskLevel)}`}
                      >
                        {formatRiskLevelLabel(action.riskLevel)}
                      </span>
                      {action.caseSummary && (
                        <span
                          className={`px-2 py-0.5 border rounded-[2px] ${categoryBadgeClass(action.caseSummary.category)}`}
                        >
                          {action.caseSummary.category}
                        </span>
                      )}
                      {wasModified && (
                        <span className="px-2 py-0.5 border border-[var(--sp-line-strong)] bg-[var(--sp-elevated)] text-[var(--sp-ink)] rounded-[2px]">
                          DIUBAH
                        </span>
                      )}
                    </div>
                    <h2 className="font-sans text-base font-semibold text-[var(--sp-ink)]">
                      {formatActionTypeLabel(action.actionType)}
                    </h2>
                    <div className="font-mono text-[11px] text-[var(--sp-ink-muted)] flex flex-wrap items-center gap-2">
                      <span>{action.id}</span>
                      {action.caseSummary?.orderId && (
                        <span>· {action.caseSummary.orderId}</span>
                      )}
                      {getStringField(effectivePayload, "channel") && (
                        <span>· {formatChannelLabel(getStringField(effectivePayload, "channel"))}</span>
                      )}
                    </div>
                  </div>

                  {amount > 0 && (
                    <div className="sm:text-right shrink-0">
                      <p className="sp-num-hero text-3xl sm:text-4xl text-[var(--sp-coral)]">
                        {formatRupiah(amount)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Compact Rationale / Payload line */}
                <p className="text-xs text-[var(--sp-ink-2)] border-l-2 border-[var(--sp-line-strong)] pl-3 leading-relaxed">
                  {action.actionType === "send_notification" &&
                  getStringField(effectivePayload, "subject")
                    ? `${getStringField(effectivePayload, "subject")} : ${reason}`
                    : reason}
                </p>

                {/* Actions Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--sp-line)]">
                  <div className="flex flex-wrap items-center gap-2">
                    {pdfUrl && (
                      <button
                        type="button"
                        className="sp-btn-ghost min-h-[36px] px-3 text-xs"
                        onClick={() =>
                          setPdfPreviewModal({
                            url: pdfUrl,
                            title: action.caseSummary?.orderId ?? action.caseId ?? action.id,
                          })
                        }
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                    )}
                    {action.caseId && (
                      <button
                        type="button"
                        className="sp-btn-ghost min-h-[36px] px-3 text-xs"
                        onClick={() =>
                          onNavigate(`/cases/${encodeURIComponent(action.caseId!)}`)
                        }
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Kasus</span>
                      </button>
                    )}
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="sp-btn-danger min-h-[36px] px-3 text-xs"
                        disabled={isBusy}
                        onClick={() => openRejectPanel(action)}
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        className="sp-btn-ghost min-h-[36px] px-3 text-xs"
                        disabled={isBusy}
                        onClick={() => openModifyPanel(action)}
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Modify</span>
                      </button>
                      <button
                        type="button"
                        className="sp-btn-lime min-h-[36px] px-4 text-xs"
                        disabled={isBusy}
                        onClick={() => void handleApprove(action)}
                      >
                        {isBusy && busyMode === "approve" ? (
                          <Loader2 className="w-3.5 h-3.5 sp-stream-spinner" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Approve</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Modify Form */}
                {modifyOpen && (
                  <form
                    onSubmit={(e) => void handleModifySubmit(e, action)}
                    className="border-t border-[var(--sp-line-strong)] pt-4 space-y-3"
                  >
                    {action.actionType === "submit_dispute" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Nominal Klaim (Rp)
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={modifyDraft.amount}
                            onChange={(e) =>
                              setModifyDraft((d) => ({ ...d, amount: e.target.value }))
                            }
                            className="sp-input w-full font-mono text-xs"
                            required
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Alasan Klaim
                          </span>
                          <input
                            type="text"
                            value={modifyDraft.reason}
                            onChange={(e) =>
                              setModifyDraft((d) => ({ ...d, reason: e.target.value }))
                            }
                            className="sp-input w-full text-xs"
                          />
                        </label>
                      </div>
                    )}

                    {action.actionType === "decide_refund" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Keputusan Retur
                          </span>
                          <select
                            value={modifyDraft.decision}
                            onChange={(e) =>
                              setModifyDraft((d) => ({
                                ...d,
                                decision: e.target.value === "accept" ? "accept" : "reject",
                              }))
                            }
                            className="sp-input w-full font-mono text-xs"
                          >
                            <option value="reject">Tolak Refund</option>
                            <option value="accept">Terima Refund</option>
                          </select>
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Catatan
                          </span>
                          <input
                            type="text"
                            value={modifyDraft.reason}
                            onChange={(e) =>
                              setModifyDraft((d) => ({ ...d, reason: e.target.value }))
                            }
                            className="sp-input w-full text-xs"
                          />
                        </label>
                      </div>
                    )}

                    {action.actionType === "send_notification" && (
                      <div className="grid grid-cols-1 gap-3">
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Subject
                          </span>
                          <input
                            type="text"
                            value={modifyDraft.subject}
                            onChange={(e) =>
                              setModifyDraft((d) => ({ ...d, subject: e.target.value }))
                            }
                            className="sp-input w-full text-xs"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)]">
                            Message
                          </span>
                          <textarea
                            rows={2}
                            value={modifyDraft.message}
                            onChange={(e) =>
                              setModifyDraft((d) => ({ ...d, message: e.target.value }))
                            }
                            className="sp-input w-full py-2 text-xs"
                          />
                        </label>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <input
                        type="text"
                        value={modifyDraft.note}
                        onChange={(e) =>
                          setModifyDraft((d) => ({ ...d, note: e.target.value }))
                        }
                        placeholder="Catatan audit (opsional)..."
                        className="sp-input flex-1 text-xs"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          className="sp-btn-ghost min-h-[36px] px-3 text-xs"
                          onClick={() => setModifyOpenId(null)}
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="sp-btn-lime min-h-[36px] px-4 text-xs"
                          disabled={isBusy}
                        >
                          {isBusy && busyMode === "modify" ? "Menyimpan..." : "Simpan & Eksekusi"}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Inline Reject Form */}
                {rejectOpen && (
                  <form
                    onSubmit={(e) => void handleRejectSubmit(e, action)}
                    className="border-t border-[var(--sp-coral-line)] pt-4 space-y-2.5"
                  >
                    <label className="space-y-1 block">
                      <span className="font-mono text-[10px] uppercase text-[var(--sp-coral)]">
                        Alasan Penolakan (wajib, min 3 karakter)
                      </span>
                      <textarea
                        rows={2}
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                        placeholder="Tulis alasan agar agen re-plan..."
                        className="sp-input w-full py-2 text-xs"
                      />
                    </label>
                    {rejectValidationError && (
                      <p role="alert" className="font-mono text-[11px] text-[var(--sp-coral)]">
                        {rejectValidationError}
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        className="sp-btn-ghost min-h-[36px] px-3 text-xs"
                        onClick={() => setRejectOpenId(null)}
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="sp-btn-danger min-h-[36px] px-4 text-xs"
                        disabled={isBusy}
                      >
                        {isBusy && busyMode === "reject" ? "Memproses..." : "Tolak & Re-plan"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Focus-Trapped PDF Preview Modal (Light Paper Iframe in Dark Console Frame) */}
      {pdfPreviewModal && (
        <div
          className="sp-modal-backdrop fixed inset-0 z-50 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-pdf-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPdfPreviewModal(null);
          }}
        >
          <div
            ref={pdfModalRef}
            className="sp-modal-panel bg-[var(--sp-card)] border border-[var(--sp-line-strong)] w-full max-w-4xl h-[85vh] flex flex-col"
          >
            <div className="px-4 py-3 border-b border-[var(--sp-line)] flex items-center justify-between gap-3">
              <h2
                id="approval-pdf-title"
                className="font-mono text-xs text-[var(--sp-ink)] truncate"
              >
                PDF · {pdfPreviewModal.title}
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfPreviewModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="sp-btn-ghost min-h-[34px] px-3 text-xs no-underline"
                >
                  Unduh
                </a>
                <button
                  ref={closePdfBtnRef}
                  type="button"
                  onClick={() => setPdfPreviewModal(null)}
                  aria-label="Tutup PDF"
                  className="sp-btn-ghost min-h-[34px] px-2.5"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 p-3 bg-[var(--sp-canvas)]">
              <iframe
                src={pdfPreviewModal.url}
                title={`Pratinjau PDF ${pdfPreviewModal.title}`}
                className="sp-pdf-frame w-full h-full"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
