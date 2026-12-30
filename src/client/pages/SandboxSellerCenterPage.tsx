import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Package,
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
  formatChannelLabel,
  formatReturnReasonLabel,
  formatReturnStatusLabel,
  formatRupiah,
  formatTicketStatusLabel,
  formatTimestampWib,
} from "../lib/format";

export interface SandboxSellerCenterPageProps {
  refreshKey?: number;
  onLoadDemo?: () => Promise<void>;
  isLoadingDemo?: boolean;
}

type ActiveTab = "disputes" | "returns";

function ticketStatusBadgeClass(status: DisputeTicketStatus): string {
  switch (status) {
    case "accepted":
      return "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.28)]";
    case "rejected":
      return "bg-[var(--sp-danger-soft)] text-[var(--sp-danger)] border-[rgba(185,28,28,0.28)]";
    case "under_review":
      return "bg-[var(--sp-warning-soft)] text-[var(--sp-warning)] border-[rgba(154,52,18,0.28)]";
    case "submitted":
    default:
      return "bg-[var(--sp-info-soft)] text-[var(--sp-info)] border-[rgba(29,78,216,0.28)]";
  }
}

function returnStatusBadgeClass(status: ReturnStatus): string {
  switch (status) {
    case "REFUNDED":
      return "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.28)]";
    case "REJECTED":
      return "bg-[var(--sp-danger-soft)] text-[var(--sp-danger)] border-[rgba(185,28,28,0.28)]";
    case "REQUESTED":
    default:
      return "bg-[var(--sp-warning-soft)] text-[var(--sp-warning)] border-[rgba(154,52,18,0.28)]";
  }
}

function evidenceLabel(evidence: SandboxReturnRecord["buyerEvidence"]): string {
  if (evidence === "video") return "Video";
  if (evidence === "photo") return "Foto";
  return "Tidak ada";
}

function conditionLabel(
  cond: SandboxReturnRecord["conditionOnReceipt"],
): string {
  if (!cond) return "Belum diterima";
  if (cond === "GOOD") return "Baik (GOOD)";
  if (cond === "DAMAGED") return "Rusak (DAMAGED)";
  return "Hilang (MISSING)";
}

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
  const [ticketStatusFilter, setTicketStatusFilter] = useState<
    DisputeTicketStatus | ""
  >("");

  const [returnSearch, setReturnSearch] = useState("");
  const [returnStatusFilter, setReturnStatusFilter] = useState<
    ReturnStatus | ""
  >("");

  const [previewTicket, setPreviewTicket] =
    useState<SandboxDisputeTicket | null>(null);
  const closeModalRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [awbQuery, setAwbQuery] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingResult, setTrackingResult] =
    useState<CourierTrackingResponse | null>(null);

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
        err instanceof Error
          ? err.message
          : "Gagal memuat data Sandbox Seller Center.",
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
    return tickets.filter((t) => {
      const hay = `${t.id} ${t.caseId} ${t.orderId ?? ""} ${t.reason} ${t.channel}`.toLowerCase();
      return hay.includes(q);
    });
  }, [tickets, disputeSearch]);

  const filteredReturns = useMemo(() => {
    const q = returnSearch.trim().toLowerCase();
    if (!q) return returnsData;
    return returnsData.filter((r) => {
      const hay = `${r.returnId} ${r.orderId} ${r.sku} ${r.reason} ${r.reasonText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [returnsData, returnSearch]);

  const totalClaimAmount = useMemo(
    () => tickets.reduce((sum, t) => sum + t.amount, 0),
    [tickets],
  );
  const processedReturnsCount = useMemo(
    () => returnsData.filter((r) => r.status !== "REQUESTED").length,
    [returnsData],
  );
  const pendingReturnsCount = useMemo(
    () => returnsData.filter((r) => r.status === "REQUESTED").length,
    [returnsData],
  );

  const handleTrackingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = awbQuery.trim();
    if (!cleaned) {
      setTrackingError("Masukkan nomor resi (AWB) terlebih dahulu.");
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
        err instanceof Error ? err.message : "Nomor resi tidak ditemukan.",
      );
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-accent)]">
            Simulasi Portal Marketplace (Data Sintetis)
          </p>
          <h1 className="sp-heading text-2xl sm:text-3xl font-bold tracking-tight text-[var(--sp-ink)]">
            Sandbox Seller Center
          </h1>
          <p className="sp-body text-sm text-[var(--sp-ink-secondary)] max-w-2xl">
            Memantau tiket banding dan keputusan retur yang masuk setelah
            disetujui pemilik toko. Seluruh data di portal ini adalah simulasi
            sintetis dan bukan API resmi Shopee, Tokopedia, atau TikTok Shop.
          </p>
        </div>

        <button
          type="button"
          className="sp-btn-secondary self-start lg:self-auto"
          onClick={() => void loadSandboxData()}
          disabled={isLoading}
        >
          <RefreshCw
            className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Muat ulang data
        </button>
      </section>

      <section
        aria-label="Ringkasan Sandbox Seller Center"
        className="grid grid-cols-1 md:grid-cols-12 gap-4"
      >
        <div className="sp-card p-5 md:col-span-5 flex flex-col justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
            Total Nominal Klaim Terkirim
          </span>
          <p className="tabular-nums text-3xl font-bold tracking-tight text-[var(--sp-accent)] mt-2">
            {formatRupiah(totalClaimAmount)}
          </p>
          <p className="text-xs text-[var(--sp-ink-secondary)] mt-2">
            Akumulasi dari {tickets.length} tiket banding yang masuk ke sandbox.
          </p>
        </div>

        <div className="sp-card p-5 md:col-span-3 flex flex-col justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
            Tiket Banding Masuk
          </span>
          <p className="tabular-nums text-3xl font-bold tracking-tight text-[var(--sp-ink)] mt-2">
            {tickets.length}
          </p>
          <p className="text-xs text-[var(--sp-ink-secondary)] mt-2">
            Terkirim setelah persetujuan manusia.
          </p>
        </div>

        <div className="sp-card p-5 md:col-span-4 flex flex-col justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
            Status Retur Tercatat
          </span>
          <p className="tabular-nums text-3xl font-bold tracking-tight text-[var(--sp-ink)] mt-2">
            {processedReturnsCount}
            <span className="text-base font-medium text-[var(--sp-ink-muted)] ml-2">
              selesai / {pendingReturnsCount} pending
            </span>
          </p>
          <p className="text-xs text-[var(--sp-ink-secondary)] mt-2">
            Total {returnsData.length} pengajuan retur pada filter aktif.
          </p>
        </div>
      </section>

      <section className="sp-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--sp-border)] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Tampilan Sandbox Seller Center"
            className="inline-flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="tab"
              id="tab-disputes"
              aria-selected={activeTab === "disputes"}
              aria-controls="panel-disputes"
              onClick={() => setActiveTab("disputes")}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold border transition-colors ${
                activeTab === "disputes"
                  ? "bg-[var(--sp-ink)] text-white border-[var(--sp-ink)]"
                  : "bg-[var(--sp-card)] text-[var(--sp-ink-secondary)] border-[var(--sp-border-strong)] hover:bg-[var(--sp-inset)]"
              }`}
            >
              Tiket Banding ({filteredTickets.length})
            </button>
            <button
              type="button"
              role="tab"
              id="tab-returns"
              aria-selected={activeTab === "returns"}
              aria-controls="panel-returns"
              onClick={() => setActiveTab("returns")}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold border transition-colors ${
                activeTab === "returns"
                  ? "bg-[var(--sp-ink)] text-white border-[var(--sp-ink)]"
                  : "bg-[var(--sp-card)] text-[var(--sp-ink-secondary)] border-[var(--sp-border-strong)] hover:bg-[var(--sp-inset)]"
              }`}
            >
              Keputusan Retur ({filteredReturns.length})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <label
              htmlFor="sandbox-channel-filter"
              className="text-xs font-semibold text-[var(--sp-ink-muted)]"
            >
              Channel
            </label>
            <select
              id="sandbox-channel-filter"
              className="sp-input sm:w-44"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as Channel | "")}
            >
              <option value="">Semua Channel</option>
              <option value="shopee">Shopee</option>
              <option value="tokopedia">Tokopedia</option>
              <option value="tiktok">TikTok Shop</option>
            </select>
          </div>
        </div>

        {activeTab === "disputes" && (
          <div
            role="tabpanel"
            id="panel-disputes"
            aria-labelledby="tab-disputes"
            className="p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label
                  htmlFor="dispute-search"
                  className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
                >
                  Cari tiket, order, atau alasan
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--sp-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="dispute-search"
                    type="search"
                    value={disputeSearch}
                    onChange={(e) => setDisputeSearch(e.target.value)}
                    placeholder="Contoh: DSP-SHP atau SHP-2612-0019"
                    className="sp-input w-full pl-9"
                  />
                </div>
              </div>

              <div className="sm:w-52">
                <label
                  htmlFor="ticket-status-filter"
                  className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
                >
                  Status tiket
                </label>
                <select
                  id="ticket-status-filter"
                  className="sp-input w-full"
                  value={ticketStatusFilter}
                  onChange={(e) =>
                    setTicketStatusFilter(
                      e.target.value as DisputeTicketStatus | "",
                    )
                  }
                >
                  <option value="">Semua Status</option>
                  <option value="submitted">Terkirim</option>
                  <option value="under_review">Ditinjau</option>
                  <option value="accepted">Diterima</option>
                  <option value="rejected">Ditolak</option>
                </select>
              </div>
            </div>

            {isLoading && (
              <div
                role="status"
                aria-live="polite"
                className="sp-inset p-8 text-center text-sm text-[var(--sp-ink-secondary)]"
              >
                Memuat daftar tiket banding dari Sandbox Seller Center...
              </div>
            )}

            {!isLoading && error && (
              <div
                role="alert"
                className="rounded-lg border border-[rgba(185,28,28,0.28)] bg-[var(--sp-danger-soft)] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-[var(--sp-danger)] text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  className="sp-btn-secondary"
                  onClick={() => void loadSandboxData()}
                >
                  Coba lagi
                </button>
              </div>
            )}

            {!isLoading && !error && filteredTickets.length === 0 && (
              <div className="sp-inset p-8 text-center space-y-2">
                <FileText
                  className="w-7 h-7 mx-auto text-[var(--sp-ink-muted)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--sp-ink)]">
                  Belum ada tiket banding pada filter ini
                </p>
                <p className="text-xs text-[var(--sp-ink-secondary)] max-w-md mx-auto">
                  Tiket banding muncul otomatis setelah Anda menyetujui aksi
                  klaim di Approval Inbox (endpoint eksekutor server).
                </p>
              </div>
            )}

            {!isLoading && !error && filteredTickets.length > 0 && (
              <>
                <div className="hidden lg:block overflow-x-auto border border-[var(--sp-border)] rounded-lg">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[var(--sp-inset)] border-b border-[var(--sp-border)] text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
                        <th className="py-3 px-4">Nomor Tiket</th>
                        <th className="py-3 px-3">Channel</th>
                        <th className="py-3 px-3">Order &amp; Kategori</th>
                        <th className="py-3 px-3 text-right">Nominal Klaim</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Alasan</th>
                        <th className="py-3 px-3">Waktu (WIB)</th>
                        <th className="py-3 px-4 text-right">Bukti PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--sp-border)]">
                      {filteredTickets.map((ticket) => {
                        const pdfUrl =
                          ticket.pdfUrl ?? `/api/cases/${ticket.caseId}/pdf`;
                        return (
                          <tr
                            key={ticket.id}
                            className="hover:bg-[var(--sp-canvas)] transition-colors"
                          >
                            <td className="py-3.5 px-4 font-mono text-xs font-medium text-[var(--sp-ink)] whitespace-nowrap">
                              {ticket.id}
                            </td>
                            <td className="py-3.5 px-3 text-[var(--sp-ink-secondary)] whitespace-nowrap">
                              {formatChannelLabel(ticket.channel)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="font-mono text-xs text-[var(--sp-ink)]">
                                {ticket.orderId ?? ticket.caseId}
                              </div>
                              {ticket.category && (
                                <span className="inline-block mt-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--sp-inset)] text-[var(--sp-ink-secondary)] border border-[var(--sp-border)]">
                                  {ticket.category}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-[var(--sp-ink)] whitespace-nowrap">
                              {formatRupiah(ticket.amount)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border ${ticketStatusBadgeClass(
                                  ticket.status,
                                )}`}
                              >
                                {formatTicketStatusLabel(ticket.status)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-[var(--sp-ink-secondary)] max-w-[260px]">
                              <p className="line-clamp-2 text-xs leading-relaxed">
                                {ticket.reason}
                              </p>
                            </td>
                            <td className="py-3.5 px-3 text-xs tabular-nums text-[var(--sp-ink-muted)] whitespace-nowrap">
                              {formatTimestampWib(ticket.createdAt)}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  className="sp-btn-secondary min-h-[38px] px-3 text-xs"
                                  onClick={(e) => {
                                    lastTriggerRef.current = e.currentTarget;
                                    setPreviewTicket(ticket);
                                  }}
                                >
                                  Pratinjau PDF
                                </button>
                                <a
                                  href={pdfUrl}
                                  download={ticket.pdfKey ?? `${ticket.id}.pdf`}
                                  className="sp-btn-secondary min-h-[38px] px-2.5 text-xs"
                                  aria-label={`Unduh PDF tiket ${ticket.id}`}
                                >
                                  <Download className="w-4 h-4" aria-hidden="true" />
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-3 lg:hidden">
                  {filteredTickets.map((ticket) => {
                    const pdfUrl =
                      ticket.pdfUrl ?? `/api/cases/${ticket.caseId}/pdf`;
                    return (
                      <article
                        key={ticket.id}
                        className="border border-[var(--sp-border)] rounded-lg p-4 bg-[var(--sp-card)] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-semibold text-[var(--sp-ink)]">
                              {ticket.id}
                            </p>
                            <p className="text-xs text-[var(--sp-ink-muted)] mt-0.5">
                              {formatChannelLabel(ticket.channel)} |{" "}
                              {ticket.orderId ?? ticket.caseId}
                              {ticket.category ? ` | ${ticket.category}` : ""}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center px-2 py-1 rounded text-xs font-semibold border shrink-0 ${ticketStatusBadgeClass(
                              ticket.status,
                            )}`}
                          >
                            {formatTicketStatusLabel(ticket.status)}
                          </span>
                        </div>
                        <p className="text-lg font-bold tabular-nums text-[var(--sp-ink)]">
                          {formatRupiah(ticket.amount)}
                        </p>
                        <p className="text-xs text-[var(--sp-ink-secondary)] leading-relaxed">
                          {ticket.reason}
                        </p>
                        <p className="text-xs tabular-nums text-[var(--sp-ink-muted)]">
                          {formatTimestampWib(ticket.createdAt)} WIB
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            className="sp-btn-secondary flex-1 text-xs"
                            onClick={(e) => {
                              lastTriggerRef.current = e.currentTarget;
                              setPreviewTicket(ticket);
                            }}
                          >
                            Pratinjau PDF
                          </button>
                          <a
                            href={pdfUrl}
                            download={ticket.pdfKey ?? `${ticket.id}.pdf`}
                            className="sp-btn-secondary text-xs"
                          >
                            <Download className="w-4 h-4" aria-hidden="true" />
                            Unduh
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "returns" && (
          <div
            role="tabpanel"
            id="panel-returns"
            aria-labelledby="tab-returns"
            className="p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label
                  htmlFor="return-search"
                  className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
                >
                  Cari retur, order, SKU, atau alasan
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--sp-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="return-search"
                    type="search"
                    value={returnSearch}
                    onChange={(e) => setReturnSearch(e.target.value)}
                    placeholder="Contoh: RET-0003 atau SRM-ACNE-30"
                    className="sp-input w-full pl-9"
                  />
                </div>
              </div>

              <div className="sm:w-52">
                <label
                  htmlFor="return-status-filter"
                  className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
                >
                  Status retur
                </label>
                <select
                  id="return-status-filter"
                  className="sp-input w-full"
                  value={returnStatusFilter}
                  onChange={(e) =>
                    setReturnStatusFilter(e.target.value as ReturnStatus | "")
                  }
                >
                  <option value="">Semua Status</option>
                  <option value="REQUESTED">Pending</option>
                  <option value="REFUNDED">Refund Diterima</option>
                  <option value="REJECTED">Refund Ditolak</option>
                </select>
              </div>
            </div>

            {isLoading && (
              <div
                role="status"
                aria-live="polite"
                className="sp-inset p-8 text-center text-sm text-[var(--sp-ink-secondary)]"
              >
                Memuat daftar retur dari Sandbox Seller Center...
              </div>
            )}

            {!isLoading && error && (
              <div
                role="alert"
                className="rounded-lg border border-[rgba(185,28,28,0.28)] bg-[var(--sp-danger-soft)] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-[var(--sp-danger)] text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  className="sp-btn-secondary"
                  onClick={() => void loadSandboxData()}
                >
                  Coba lagi
                </button>
              </div>
            )}

            {!isLoading && !error && filteredReturns.length === 0 && (
              <div className="sp-inset p-8 text-center space-y-3">
                <Package
                  className="w-7 h-7 mx-auto text-[var(--sp-ink-muted)]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--sp-ink)]">
                    Belum ada data retur pada filter ini
                  </p>
                  <p className="text-xs text-[var(--sp-ink-secondary)] max-w-md mx-auto">
                    Muat dataset demo untuk melihat 12 pengajuan retur sintetis
                    dari tiga channel.
                  </p>
                </div>
                {onLoadDemo && (
                  <button
                    type="button"
                    className="sp-btn-primary"
                    onClick={() => void onLoadDemo()}
                    disabled={isLoadingDemo}
                  >
                    {isLoadingDemo ? "Memuat dataset..." : "Muat Dataset Demo"}
                  </button>
                )}
              </div>
            )}

            {!isLoading && !error && filteredReturns.length > 0 && (
              <>
                <div className="hidden lg:block overflow-x-auto border border-[var(--sp-border)] rounded-lg">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[var(--sp-inset)] border-b border-[var(--sp-border)] text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
                        <th className="py-3 px-4">Return &amp; Order</th>
                        <th className="py-3 px-3">Channel &amp; SKU</th>
                        <th className="py-3 px-3">Alasan Pembeli</th>
                        <th className="py-3 px-3">Bukti / Gudang</th>
                        <th className="py-3 px-3 text-right">Nominal</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4">Catatan Keputusan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--sp-border)]">
                      {filteredReturns.map((ret) => (
                        <tr
                          key={ret.id}
                          className="hover:bg-[var(--sp-canvas)] transition-colors"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-[var(--sp-ink)]">
                              {ret.returnId}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--sp-ink-muted)] mt-0.5">
                              {ret.orderId}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="text-xs font-medium text-[var(--sp-ink)]">
                              {formatChannelLabel(ret.channel)}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--sp-ink-muted)] mt-0.5">
                              {ret.sku}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 max-w-[230px]">
                            <div className="text-xs font-medium text-[var(--sp-ink)]">
                              {formatReturnReasonLabel(ret.reason)}
                            </div>
                            <p className="text-xs text-[var(--sp-ink-secondary)] mt-0.5 line-clamp-2">
                              {ret.reasonText || "(tanpa keterangan)"}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[var(--sp-ink-secondary)]">
                            <div>Bukti: {evidenceLabel(ret.buyerEvidence)}</div>
                            <div className="mt-0.5 text-[var(--sp-ink-muted)]">
                              {conditionLabel(ret.conditionOnReceipt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-[var(--sp-ink)] whitespace-nowrap">
                            {formatRupiah(ret.refundAmount)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border ${returnStatusBadgeClass(
                                ret.status,
                              )}`}
                            >
                              {formatReturnStatusLabel(ret.status)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[var(--sp-ink-secondary)] max-w-[220px]">
                            {ret.decisionNote ? (
                              <>
                                <p className="line-clamp-2">{ret.decisionNote}</p>
                                {ret.decidedAt && (
                                  <p className="text-[11px] tabular-nums text-[var(--sp-ink-muted)] mt-0.5">
                                    {formatTimestampWib(ret.decidedAt)}
                                  </p>
                                )}
                              </>
                            ) : (
                              <span className="text-[var(--sp-ink-muted)]">
                                {ret.refundedAt
                                  ? `Refund: ${ret.refundedAt}`
                                  : "Belum ada catatan"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-3 lg:hidden">
                  {filteredReturns.map((ret) => (
                    <article
                      key={ret.id}
                      className="border border-[var(--sp-border)] rounded-lg p-4 bg-[var(--sp-card)] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-semibold text-[var(--sp-ink)]">
                            {ret.returnId}
                          </p>
                          <p className="text-xs text-[var(--sp-ink-muted)] mt-0.5">
                            {formatChannelLabel(ret.channel)} | {ret.orderId}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded text-xs font-semibold border shrink-0 ${returnStatusBadgeClass(
                            ret.status,
                          )}`}
                        >
                          {formatReturnStatusLabel(ret.status)}
                        </span>
                      </div>
                      <p className="text-base font-bold tabular-nums text-[var(--sp-ink)]">
                        {formatRupiah(ret.refundAmount)}
                      </p>
                      <p className="text-xs text-[var(--sp-ink-secondary)]">
                        <span className="font-semibold text-[var(--sp-ink)]">
                          {formatReturnReasonLabel(ret.reason)}:
                        </span>{" "}
                        {ret.reasonText || "(tanpa keterangan)"}
                      </p>
                      <div className="text-xs text-[var(--sp-ink-muted)] flex flex-wrap gap-x-3 gap-y-1">
                        <span>SKU: {ret.sku}</span>
                        <span>Bukti: {evidenceLabel(ret.buyerEvidence)}</span>
                        <span>Gudang: {conditionLabel(ret.conditionOnReceipt)}</span>
                      </div>
                      {ret.decisionNote && (
                        <div className="sp-inset px-3 py-2 text-xs text-[var(--sp-ink-secondary)]">
                          <span className="font-semibold text-[var(--sp-ink)]">
                            Catatan:
                          </span>{" "}
                          {ret.decisionNote}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>

      <section
        aria-labelledby="courier-lookup-title"
        className="sp-card p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <Truck
            className="w-5 h-5 text-[var(--sp-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h2
              id="courier-lookup-title"
              className="text-base font-semibold text-[var(--sp-ink)]"
            >
              Cek Resi Sandbox Kurir
            </h2>
            <p className="text-xs text-[var(--sp-ink-secondary)] mt-0.5">
              Verifikasi riwayat timbangan hub kurir sintetis terhadap berat
              tagih SKU (data dari endpoint{" "}
              <code className="text-[11px]">
                /api/sandbox/courier/tracking/:awb
              </code>
              ).
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleTrackingSubmit(e)}
          className="flex flex-col sm:flex-row gap-3 sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="awb-input"
              className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
            >
              Nomor Resi (AWB)
            </label>
            <input
              id="awb-input"
              type="text"
              value={awbQuery}
              onChange={(e) => setAwbQuery(e.target.value)}
              placeholder="Contoh: ANT2612100005"
              className="sp-input w-full font-mono"
            />
          </div>
          <button
            type="submit"
            className="sp-btn-primary"
            disabled={trackingLoading}
          >
            {trackingLoading ? "Mengecek..." : "Lacak Resi"}
          </button>
        </form>

        {trackingError && (
          <div
            role="alert"
            className="rounded-lg border border-[rgba(185,28,28,0.28)] bg-[var(--sp-danger-soft)] px-4 py-3 text-xs text-[var(--sp-danger)] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{trackingError}</span>
          </div>
        )}

        {trackingResult && (
          <div className="sp-inset p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-semibold text-[var(--sp-ink)]">
                  {trackingResult.awb} ({trackingResult.courier})
                </p>
                <p className="text-xs text-[var(--sp-ink-secondary)]">
                  Order {trackingResult.orderId} |{" "}
                  {formatChannelLabel(trackingResult.channel)}
                </p>
              </div>
              <div className="text-xs sm:text-right tabular-nums space-y-0.5">
                <div>
                  Ditagih: <strong>{trackingResult.chargedWeightG} g</strong> |
                  SKU: <strong>{trackingResult.skuExpectedWeightG} g</strong>
                </div>
                <div
                  className={
                    trackingResult.weightDiscrepancyG > 0
                      ? "font-semibold text-[var(--sp-danger)]"
                      : "text-[var(--sp-accent)]"
                  }
                >
                  Selisih:{" "}
                  {trackingResult.weightDiscrepancyG > 0 ? "+" : ""}
                  {trackingResult.weightDiscrepancyG} g (volumetrik{" "}
                  {trackingResult.volumetricWeightKg} kg)
                </div>
              </div>
            </div>

            <ol className="space-y-2 border-l-2 border-[var(--sp-border-strong)] pl-4">
              {trackingResult.events.map((ev, idx) => (
                <li key={`${ev.status}-${idx}`} className="text-xs">
                  <div className="flex flex-wrap gap-x-2 items-baseline">
                    <span className="font-mono font-semibold text-[var(--sp-ink)]">
                      {ev.status}
                    </span>
                    <span className="text-[var(--sp-ink-muted)] tabular-nums">
                      {formatTimestampWib(ev.timestamp)}
                    </span>
                    <span className="text-[var(--sp-ink-secondary)]">
                      ({ev.location})
                    </span>
                  </div>
                  <p className="text-[var(--sp-ink-secondary)] mt-0.5">
                    {ev.note}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {previewTicket && (
        <div
          className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTicket(null);
          }}
        >
          <div className="bg-[var(--sp-card)] border border-[var(--sp-border-strong)] rounded-xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--sp-border)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="pdf-modal-title"
                  className="text-sm font-bold text-[var(--sp-ink)] truncate"
                >
                  Pratinjau PDF Bukti Banding: {previewTicket.id}
                </h2>
                <p className="text-xs text-[var(--sp-ink-muted)] tabular-nums">
                  {formatChannelLabel(previewTicket.channel)} |{" "}
                  {formatRupiah(previewTicket.amount)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={
                    previewTicket.pdfUrl ??
                    `/api/cases/${previewTicket.caseId}/pdf`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="sp-btn-secondary min-h-[40px] px-3 text-xs"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Buka tab baru</span>
                </a>
                <button
                  ref={closeModalRef}
                  type="button"
                  onClick={() => setPreviewTicket(null)}
                  aria-label="Tutup pratinjau PDF"
                  className="sp-btn-secondary min-h-[40px] min-w-[40px] px-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[var(--sp-inset)]">
              <iframe
                title={`Dokumen PDF bukti banding ${previewTicket.id}`}
                src={
                  previewTicket.pdfUrl ??
                  `/api/cases/${previewTicket.caseId}/pdf`
                }
                className="w-full h-full border-0"
                width="100%"
                height="100%"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
