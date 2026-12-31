import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Database,
  FileText,
  RefreshCw,
  Search,
  Truck,
  X,
} from "lucide-react";
import type {
  Channel,
  CourierTrackingResponse,
  DisputeTicketStatus,
  ReturnStatus,
  SandboxDisputeTicket,
  SandboxReturnRecord,
} from "../../shared/types";
import {
  getCourierTracking,
  getSandboxDisputes,
  getSandboxReturns,
} from "../lib/api";
import {
  returnStatusBadgeClass,
  ticketStatusBadgeClass,
} from "../lib/badges";
import {
  formatChannelLabel,
  formatReturnReasonLabel,
  formatReturnStatusLabel,
  formatRupiah,
  formatTicketStatusLabel,
  formatTimestampWib,
  formatWeightKg,
} from "../lib/format";
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface SandboxSellerCenterPageProps {
  refreshKey?: number;
  onLoadDemo?: () => Promise<void>;
  isLoadingDemo?: boolean;
}

type ActiveTab = "disputes" | "returns";

export function SandboxSellerCenterPage({
  refreshKey = 0,
  onLoadDemo,
  isLoadingDemo = false,
}: SandboxSellerCenterPageProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("disputes");
  const [channelFilter, setChannelFilter] = useState<Channel | "">("");

  const [tickets, setTickets] = useState<SandboxDisputeTicket[]>([]);
  const [returnsData, setReturnsData] = useState<SandboxReturnRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [disputeSearch, setDisputeSearch] = useState("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<DisputeTicketStatus | "">("");
  const [returnSearch, setReturnSearch] = useState("");
  const [returnStatusFilter, setReturnStatusFilter] = useState<ReturnStatus | "">("");

  const [previewTicket, setPreviewTicket] = useState<SandboxDisputeTicket | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const closeModalRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [awbQuery, setAwbQuery] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingResult, setTrackingResult] = useState<CourierTrackingResponse | null>(null);

  const loadSandboxData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [disputeRes, returnRes] = await Promise.all([
        getSandboxDisputes({
          channel: channelFilter || undefined,
          status: ticketStatusFilter || undefined,
        }),
        getSandboxReturns({
          channel: channelFilter || undefined,
          status: returnStatusFilter || undefined,
        }),
      ]);
      setTickets(disputeRes.tickets);
      setReturnsData(returnRes.returns);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data Sandbox.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [channelFilter, ticketStatusFilter, returnStatusFilter]);

  useEffect(() => {
    void loadSandboxData();
  }, [loadSandboxData, refreshKey]);

  useEffect(() => {
    if (!previewTicket) return;
    closeModalRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewTicket(null);
        return;
      }
      if (e.key === "Tab" && modalPanelRef.current) {
        const focusable = Array.from(
          modalPanelRef.current.querySelectorAll<HTMLElement>(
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
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      lastTriggerRef.current?.focus();
    };
  }, [previewTicket]);

  const filteredTickets = useMemo(() => {
    const q = disputeSearch.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((t) =>
      `${t.id} ${t.caseId} ${t.orderId ?? ""} ${t.reason} ${t.channel}`
        .toLowerCase()
        .includes(q),
    );
  }, [tickets, disputeSearch]);

  const filteredReturns = useMemo(() => {
    const q = returnSearch.trim().toLowerCase();
    if (!q) return returnsData;
    return returnsData.filter((r) =>
      `${r.returnId} ${r.orderId} ${r.sku} ${r.reason} ${r.reasonText}`
        .toLowerCase()
        .includes(q),
    );
  }, [returnsData, returnSearch]);

  const totalClaimAmount = useMemo(
    () => tickets.reduce((sum, t) => sum + t.amount, 0),
    [tickets],
  );
  const pendingReturnsCount = useMemo(
    () => returnsData.filter((r) => r.status === "REQUESTED").length,
    [returnsData],
  );

  const handleTrackingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = awbQuery.trim();
    if (!cleaned) {
      setTrackingError("Isi nomor AWB.");
      setTrackingResult(null);
      return;
    }
    setTrackingLoading(true);
    setTrackingError(null);
    setTrackingResult(null);
    try {
      const res = await getCourierTracking(cleaned);
      setTrackingResult(res);
    } catch (err) {
      setTrackingError(
        err instanceof Error ? err.message : "AWB tidak ditemukan.",
      );
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
          SANDBOX
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {onLoadDemo && tickets.length === 0 && returnsData.length === 0 && (
            <button
              type="button"
              className="sp-btn-lime min-h-[38px]"
              onClick={() => void onLoadDemo()}
              disabled={isLoadingDemo}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isLoadingDemo ? "Memuat..." : "Muat Demo"}</span>
            </button>
          )}
          <button
            type="button"
            className="sp-btn-ghost min-h-[38px] px-3"
            aria-label="Segarkan sandbox"
            onClick={() => void loadSandboxData()}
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

      {/* Giant Anton Summary */}
      <section className="relative border border-[var(--sp-line-strong)] bg-[var(--sp-line)] grid grid-cols-1 sm:grid-cols-3 gap-px">
        <CrosshairCorners strong />
        <div className="bg-[var(--sp-card)] p-5 space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Klaim Terkirim
          </span>
          <p className="sp-num-hero sp-digit-roll text-4xl sm:text-5xl text-[var(--sp-coral)]">
            {formatRupiah(totalClaimAmount)}
          </p>
        </div>
        <div className="bg-[var(--sp-card)] p-5 space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Tiket Banding
          </span>
          <CountUpInt
            value={tickets.length}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink)]"
          />
        </div>
        <div className="bg-[var(--sp-card)] p-5 space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Retur Pending
          </span>
          <CountUpInt
            value={pendingReturnsCount}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink)]"
          />
        </div>
      </section>

      {/* Main Dark Ledger Tabs + Filters */}
      <section className="sp-ledger overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--sp-line)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--sp-card)]">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Tab sandbox">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "disputes"}
              onClick={() => setActiveTab("disputes")}
              className={`min-h-[34px] px-3.5 rounded-sm font-mono text-xs border transition-colors ${
                activeTab === "disputes"
                  ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-[var(--sp-ink)] font-semibold"
                  : "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]"
              }`}
            >
              Tiket ({tickets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "returns"}
              onClick={() => setActiveTab("returns")}
              className={`min-h-[34px] px-3.5 rounded-sm font-mono text-xs border transition-colors ${
                activeTab === "returns"
                  ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-[var(--sp-ink)] font-semibold"
                  : "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]"
              }`}
            >
              Retur ({returnsData.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter channel"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as Channel | "")}
              className="sp-input min-h-[34px] font-mono text-xs"
            >
              <option value="">Semua Kanal</option>
              <option value="shopee">Shopee</option>
              <option value="tokopedia">Tokopedia</option>
              <option value="tiktok">TikTok Shop</option>
            </select>

            {activeTab === "disputes" ? (
              <>
                <select
                  aria-label="Filter status tiket"
                  value={ticketStatusFilter}
                  onChange={(e) =>
                    setTicketStatusFilter(e.target.value as DisputeTicketStatus | "")
                  }
                  className="sp-input min-h-[34px] font-mono text-xs"
                >
                  <option value="">Semua Status</option>
                  <option value="submitted">Terkirim</option>
                  <option value="under_review">Ditinjau</option>
                  <option value="accepted">Diterima</option>
                  <option value="rejected">Ditolak</option>
                </select>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Cari tiket"
                    placeholder="Cari tiket..."
                    value={disputeSearch}
                    onChange={(e) => setDisputeSearch(e.target.value)}
                    className="sp-input min-h-[34px] pl-8 font-mono text-xs w-44"
                  />
                </div>
              </>
            ) : (
              <>
                <select
                  aria-label="Filter status retur"
                  value={returnStatusFilter}
                  onChange={(e) =>
                    setReturnStatusFilter(e.target.value as ReturnStatus | "")
                  }
                  className="sp-input min-h-[34px] font-mono text-xs"
                >
                  <option value="">Semua Status</option>
                  <option value="REQUESTED">Pending</option>
                  <option value="REFUNDED">Refund Diterima</option>
                  <option value="REJECTED">Refund Ditolak</option>
                </select>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Cari retur"
                    placeholder="Cari retur..."
                    value={returnSearch}
                    onChange={(e) => setReturnSearch(e.target.value)}
                    className="sp-input min-h-[34px] pl-8 font-mono text-xs w-44"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {isLoading ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Memuat...
            </p>
          ) : activeTab === "disputes" ? (
            filteredTickets.length === 0 ? (
              <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
                Belum ada tiket banding.
              </p>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                    <th className="px-4 py-2.5 text-left font-normal">Tiket</th>
                    <th className="px-4 py-2.5 text-left font-normal">Order</th>
                    <th className="px-4 py-2.5 text-left font-normal">Kanal</th>
                    <th className="px-4 py-2.5 text-left font-normal">Status</th>
                    <th className="px-4 py-2.5 text-right font-normal">Nominal</th>
                    <th className="px-4 py-2.5 text-right font-normal">Waktu</th>
                    <th className="px-4 py-2.5 text-right font-normal">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sp-line)] font-mono">
                  {filteredTickets.map((t) => (
                    <tr key={t.id} className="sp-row-hover">
                      <td className="px-4 py-2.5 text-[var(--sp-ink)] whitespace-nowrap">
                        {t.id}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                        {t.orderId ?? "-"}
                      </td>
                      <td className="px-4 py-2.5 font-sans text-[var(--sp-ink-2)] whitespace-nowrap">
                        {formatChannelLabel(t.channel)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-[10px] px-2 py-0.5 border rounded-[2px] ${ticketStatusBadgeClass(t.status)}`}
                        >
                          {formatTicketStatusLabel(t.status)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--sp-coral)] font-semibold whitespace-nowrap">
                        {formatRupiah(t.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[var(--sp-ink-muted)] whitespace-nowrap">
                        {formatTimestampWib(t.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            lastTriggerRef.current = e.currentTarget;
                            setPreviewTicket(t);
                          }}
                          className="sp-btn-ghost min-h-[30px] px-2.5 text-[11px]"
                        >
                          <FileText className="w-3 h-3" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : filteredReturns.length === 0 ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Belum ada data retur.
            </p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                  <th className="px-4 py-2.5 text-left font-normal">Retur</th>
                  <th className="px-4 py-2.5 text-left font-normal">Order</th>
                  <th className="px-4 py-2.5 text-left font-normal">Alasan</th>
                  <th className="px-4 py-2.5 text-left font-normal">Bukti</th>
                  <th className="px-4 py-2.5 text-left font-normal">Gudang</th>
                  <th className="px-4 py-2.5 text-left font-normal">Status</th>
                  <th className="px-4 py-2.5 text-right font-normal">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-line)] font-mono">
                {filteredReturns.map((r) => (
                  <tr key={r.returnId} className="sp-row-hover">
                    <td className="px-4 py-2.5 text-[var(--sp-ink)] whitespace-nowrap">
                      {r.returnId}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                      {r.orderId}
                    </td>
                    <td className="px-4 py-2.5 font-sans text-[var(--sp-ink-2)] whitespace-nowrap">
                      {formatReturnReasonLabel(r.reason)}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                      {r.buyerEvidence}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                      {r.conditionOnReceipt ?? "-"}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-[10px] px-2 py-0.5 border rounded-[2px] ${returnStatusBadgeClass(r.status)}`}
                      >
                        {formatReturnStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--sp-coral)] font-semibold whitespace-nowrap">
                      {formatRupiah(r.refundAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Compact AWB Tracking Lookup */}
      <section className="sp-panel p-4 space-y-3">
        <form
          onSubmit={(e) => void handleTrackingSubmit(e)}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)] shrink-0">
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cek AWB</span>
          </div>
          <input
            type="text"
            aria-label="Nomor resi AWB"
            placeholder="Nomor AWB..."
            value={awbQuery}
            onChange={(e) => setAwbQuery(e.target.value)}
            className="sp-input flex-1 font-mono text-xs"
          />
          <button
            type="submit"
            disabled={trackingLoading}
            className="sp-btn-ghost shrink-0"
          >
            {trackingLoading ? "Mencari..." : "Lacak"}
          </button>
        </form>

        {trackingError && (
          <p role="alert" className="font-mono text-xs text-[var(--sp-coral)]">
            {trackingError}
          </p>
        )}

        {trackingResult && (
          <div className="sp-ledger p-3 font-mono text-[11px] space-y-1.5">
            <p className="text-[var(--sp-ink)] font-semibold">
              {trackingResult.courier} · {trackingResult.awb} ·{" "}
              {formatWeightKg(trackingResult.chargedWeightG)}
            </p>
            {trackingResult.events.map((ev, idx) => (
              <p key={idx} className="text-[var(--sp-ink-2)] text-[10px]">
                {ev.timestamp} · {ev.status} ({ev.location})
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Focus-Trapped PDF Preview Modal (Light Paper Iframe inside Dark Frame) */}
      {previewTicket && (
        <div
          className="sp-modal-backdrop fixed inset-0 z-50 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sandbox-pdf-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTicket(null);
          }}
        >
          <div
            ref={modalPanelRef}
            className="sp-modal-panel bg-[var(--sp-card)] border border-[var(--sp-line-strong)] w-full max-w-4xl h-[85vh] flex flex-col"
          >
            <div className="px-4 py-3 border-b border-[var(--sp-line)] flex items-center justify-between gap-3">
              <h2
                id="sandbox-pdf-title"
                className="font-mono text-xs text-[var(--sp-ink)] truncate"
              >
                PDF · {previewTicket.id}
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                {previewTicket.pdfUrl && (
                  <a
                    href={previewTicket.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="sp-btn-ghost min-h-[34px] px-3 text-xs no-underline"
                  >
                    Unduh
                  </a>
                )}
                <button
                  ref={closeModalRef}
                  type="button"
                  onClick={() => setPreviewTicket(null)}
                  aria-label="Tutup PDF"
                  className="sp-btn-ghost min-h-[34px] px-2.5"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 p-3 bg-[var(--sp-canvas)]">
              {previewTicket.pdfUrl ? (
                <iframe
                  src={previewTicket.pdfUrl}
                  title={`PDF ${previewTicket.id}`}
                  className="sp-pdf-frame w-full h-full"
                />
              ) : (
                <p className="p-6 font-mono text-xs text-[var(--sp-ink-muted)]">
                  PDF tidak tersedia.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
