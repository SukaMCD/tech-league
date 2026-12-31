import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  Download,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import type {
  CaseDetailResponse,
  CourierTrackingResponse,
  ReturnStatus,
} from "../../shared/types";
import {
  ApiError,
  getCaseDetail,
  getCasePdfUrl,
  getCourierTracking,
} from "../lib/api";
import { categoryBadgeClass, verdictBadgeClass } from "../lib/badges";
import {
  formatCaseVerdictLabel,
  formatChannelLabel,
  formatReturnReasonLabel,
  formatReturnStatusLabel,
  formatRupiah,
  formatSubtypeLabel,
  formatTicketStatusLabel,
  formatWeightKg,
} from "../lib/format";
import { CrosshairCorners } from "../components/ConsolePrimitives";

export interface CaseDetailPageProps {
  caseId: string;
  onNavigate: (path: string) => void;
}

interface ComparisonRow {
  metric: string;
  expected: string;
  actual: string;
  diff: string;
  highlight?: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function buildComparisonRows(detail: CaseDetailResponse): ComparisonRow[] {
  const { case: cs, order, sku, returnRecord } = detail;
  const ev = asRecord(cs.evidence);
  const serverDetails = asRecord(ev.serverDetails);
  const rows: ComparisonRow[] = [];

  if (cs.category === "L1" && order) {
    const skuActualG = sku ? (sku.weightG + sku.packagingG) * order.qty : null;
    if (skuActualG !== null) {
      rows.push({
        metric: "Berat Paket",
        expected: formatWeightKg(skuActualG),
        actual: formatWeightKg(order.chargedWeightG),
        diff: `${order.chargedWeightG - skuActualG >= 0 ? "+" : ""}${formatWeightKg(order.chargedWeightG - skuActualG)}`,
      });
    }
    rows.push({
      metric: "Ongkos Kirim",
      expected: formatRupiah(cs.expectedAmount),
      actual: formatRupiah(cs.actualAmount),
      diff: formatRupiah(cs.lossAmount),
      highlight: true,
    });
  } else if (cs.category === "L2" && order) {
    const expFees = asRecord(serverDetails.expected);
    const hasFeeBreakdown =
      typeof expFees.adminFee === "number" &&
      typeof expFees.serviceFee === "number" &&
      typeof expFees.paymentFee === "number";

    if (hasFeeBreakdown) {
      const feePairs: Array<{ label: string; exp: number; act: number }> = [
        { label: "Biaya Admin", exp: expFees.adminFee as number, act: order.adminFee },
        { label: "Biaya Layanan", exp: expFees.serviceFee as number, act: order.serviceFee },
        { label: "Biaya Pembayaran", exp: expFees.paymentFee as number, act: order.paymentFee },
      ];
      for (const fp of feePairs) {
        const diff = fp.act - fp.exp;
        rows.push({
          metric: fp.label,
          expected: formatRupiah(fp.exp),
          actual: formatRupiah(fp.act),
          diff: `${diff > 0 ? "+" : ""}${formatRupiah(diff)}`,
        });
      }
    } else {
      rows.push({
        metric: "Admin / Layanan / Bayar",
        expected: "Aturan tarif",
        actual: `${formatRupiah(order.adminFee)} + ${formatRupiah(order.serviceFee)} + ${formatRupiah(order.paymentFee)}`,
        diff: "-",
      });
    }
    rows.push({
      metric: "Total Biaya Platform",
      expected: formatRupiah(cs.expectedAmount),
      actual: formatRupiah(cs.actualAmount),
      diff: formatRupiah(cs.lossAmount),
      highlight: true,
    });
  } else if (cs.category === "L3" && returnRecord) {
    rows.push({
      metric: "Kondisi Gudang",
      expected: "GOOD",
      actual: returnRecord.warehouseReceivedAt
        ? `${returnRecord.conditionOnReceipt ?? "Diterima"} (${returnRecord.warehouseReceivedAt})`
        : "Belum diterima",
      diff: returnRecord.status,
    });
    rows.push({
      metric: "Refund vs Hak Toko",
      expected: formatRupiah(cs.expectedAmount),
      actual: formatRupiah(cs.actualAmount),
      diff: formatRupiah(cs.lossAmount),
      highlight: true,
    });
  } else {
    rows.push({
      metric: "Settlement Netto",
      expected: formatRupiah(cs.expectedAmount),
      actual: formatRupiah(cs.actualAmount),
      diff: formatRupiah(cs.lossAmount),
      highlight: true,
    });
  }

  return rows;
}

export function CaseDetailPage({ caseId, onNavigate }: CaseDetailPageProps) {
  const [detail, setDetail] = useState<CaseDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [tracking, setTracking] = useState<CourierTrackingResponse | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  const loadCase = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await getCaseDetail(caseId);
      setDetail(res);
      if (res.order?.awb) {
        setTrackingLoading(true);
        setTrackingError(null);
        getCourierTracking(res.order.awb)
          .then((tr) => setTracking(tr))
          .catch((err) => {
            setTracking(null);
            setTrackingError(
              err instanceof Error ? err.message : "AWB tidak ditemukan.",
            );
          })
          .finally(() => setTrackingLoading(false));
      } else {
        setTracking(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat kasus.";
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      }
      setError(msg);
      setDetail(null);
    } finally {
      setIsLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  if (isLoading) {
    return (
      <div className="sp-panel p-10 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
        Memuat detail kasus...
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="sp-panel-strong p-8 max-w-lg mx-auto space-y-4">
        <CrosshairCorners />
        <div className="flex items-center gap-2 text-[var(--sp-coral)]">
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h1 className="sp-anton text-3xl text-[var(--sp-ink)] uppercase">
            TIDAK DITEMUKAN
          </h1>
        </div>
        <p className="font-mono text-xs text-[var(--sp-ink-2)]">
          {error ?? `Kasus ${caseId} tidak tersedia.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="sp-btn-ghost"
            onClick={() => onNavigate("/runs")}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Audit Run</span>
          </button>
          <button
            type="button"
            className="sp-btn-lime"
            onClick={() => onNavigate("/approvals")}
          >
            <span>Approval</span>
          </button>
        </div>
      </div>
    );
  }

  const { case: cs, order, sku, returnRecord, disputeTicket } = detail;
  const pdfUrl = detail.pdfUrl || getCasePdfUrl(cs.id);
  const comparisonRows = buildComparisonRows(detail);
  const ev = asRecord(cs.evidence);
  const subtype = typeof ev.subtype === "string" ? ev.subtype : null;

  return (
    <div className="space-y-5">
      {/* Giant Loss Header */}
      <section className="sp-panel-strong p-5 sm:p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <CrosshairCorners strong />
        <div className="space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => onNavigate(`/runs/${cs.runId}`)}
              className="inline-flex items-center gap-1 text-[var(--sp-ink-2)] hover:text-[var(--sp-ink)]"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>{cs.runId}</span>
            </button>
            <span className={`px-2 py-0.5 border rounded-[2px] ${categoryBadgeClass(cs.category)}`}>
              {cs.category}
            </span>
            <span className={`px-2 py-0.5 border rounded-[2px] ${verdictBadgeClass(cs.verdict)}`}>
              {formatCaseVerdictLabel(cs.verdict)}
            </span>
            <span className="text-[var(--sp-ink-muted)]">
              {order ? formatChannelLabel(order.channel) : "-"}
            </span>
          </div>

          <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
            DETAIL KASUS
          </h1>

          <p className="font-mono text-xs text-[var(--sp-ink-2)]">
            {cs.id} · {cs.orderId}
            {subtype ? ` · ${formatSubtypeLabel(subtype)}` : ""}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col sm:items-end gap-3 shrink-0">
          <p className="sp-num-hero sp-digit-roll text-5xl sm:text-6xl text-[var(--sp-coral)]">
            {formatRupiah(cs.lossAmount)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="sp-btn-ghost min-h-[38px] px-3"
              aria-label="Segarkan kasus"
              onClick={() => void loadCase()}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="sp-btn-lime min-h-[38px] px-4 no-underline"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh PDF</span>
            </a>
          </div>
        </div>
      </section>

      {/* Dark Ledger Expected-vs-Actual Diff */}
      <section className="sp-ledger overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--sp-line)] bg-[var(--sp-card)] font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
          Expected vs Actual
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                <th className="px-4 py-2.5 text-left font-normal">Metrik</th>
                <th className="px-4 py-2.5 text-right font-normal">Aktual (Salah)</th>
                <th className="px-4 py-2.5 text-right font-normal">Seharusnya</th>
                <th className="px-4 py-2.5 text-right font-normal">Selisih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sp-line)] font-mono">
              {comparisonRows.map((row) => (
                <tr key={row.metric} className={row.highlight ? "bg-[var(--sp-coral-soft)]" : "sp-row-hover"}>
                  <td className="px-4 py-3 font-sans text-[var(--sp-ink)] font-medium">
                    {row.metric}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[var(--sp-ink-muted)] line-through whitespace-nowrap">
                    {row.actual}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[var(--sp-ink)] whitespace-nowrap">
                    {row.expected}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[var(--sp-coral)] font-semibold whitespace-nowrap">
                    {row.diff}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collapsible SKU / Order / Return / AWB / Ticket Blocks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {order && (
          <details open className="sp-panel group">
            <summary className="sp-summary px-4 py-3 flex items-center justify-between cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink)]">
              <span>Order · {order.orderId}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <dl className="border-t border-[var(--sp-line)] px-4 py-3 grid grid-cols-2 gap-y-2 gap-x-3 font-mono text-[11px]">
              <dt className="text-[var(--sp-ink-muted)]">Status</dt>
              <dd className="text-right text-[var(--sp-ink)]">{order.status}</dd>
              <dt className="text-[var(--sp-ink-muted)]">Tanggal</dt>
              <dd className="text-right text-[var(--sp-ink-2)]">{order.orderDate}</dd>
              <dt className="text-[var(--sp-ink-muted)]">Qty x Harga</dt>
              <dd className="text-right tabular-nums text-[var(--sp-ink)]">
                {order.qty} x {formatRupiah(order.itemPrice)}
              </dd>
              <dt className="text-[var(--sp-ink-muted)]">AWB</dt>
              <dd className="text-right text-[var(--sp-ink-2)]">{order.awb || "-"}</dd>
            </dl>
          </details>
        )}

        {sku && (
          <details className="sp-panel group">
            <summary className="sp-summary px-4 py-3 flex items-center justify-between cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink)]">
              <span>SKU · {sku.sku}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <dl className="border-t border-[var(--sp-line)] px-4 py-3 grid grid-cols-2 gap-y-2 gap-x-3 font-mono text-[11px]">
              <dt className="text-[var(--sp-ink-muted)]">Produk</dt>
              <dd className="text-right font-sans text-[var(--sp-ink)] truncate">{sku.name}</dd>
              <dt className="text-[var(--sp-ink-muted)]">Berat</dt>
              <dd className="text-right tabular-nums text-[var(--sp-ink-2)]">
                {sku.weightG}g + {sku.packagingG}g
              </dd>
              <dt className="text-[var(--sp-ink-muted)]">Dimensi</dt>
              <dd className="text-right tabular-nums text-[var(--sp-ink-2)]">
                {sku.lengthCm}x{sku.widthCm}x{sku.heightCm} cm
              </dd>
            </dl>
          </details>
        )}

        {returnRecord && (
          <details open className="sp-panel group">
            <summary className="sp-summary px-4 py-3 flex items-center justify-between cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink)]">
              <span>Retur · {returnRecord.returnId}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <dl className="border-t border-[var(--sp-line)] px-4 py-3 grid grid-cols-2 gap-y-2 gap-x-3 font-mono text-[11px]">
              <dt className="text-[var(--sp-ink-muted)]">Status</dt>
              <dd className="text-right text-[var(--sp-ink)]">
                {formatReturnStatusLabel(returnRecord.status as ReturnStatus)}
              </dd>
              <dt className="text-[var(--sp-ink-muted)]">Alasan</dt>
              <dd className="text-right font-sans text-[var(--sp-ink-2)]">
                {formatReturnReasonLabel(returnRecord.reason)}
              </dd>
              <dt className="text-[var(--sp-ink-muted)]">Bukti</dt>
              <dd className="text-right text-[var(--sp-ink-2)]">{returnRecord.buyerEvidence}</dd>
              <dt className="text-[var(--sp-ink-muted)]">Gudang</dt>
              <dd className="text-right text-[var(--sp-coral)]">
                {returnRecord.conditionOnReceipt ?? "Belum diterima"}
              </dd>
            </dl>
          </details>
        )}

        <details className="sp-panel group">
          <summary className="sp-summary px-4 py-3 flex items-center justify-between cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink)]">
            <span>AWB Tracking</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[var(--sp-line)] px-4 py-3 font-mono text-[11px] space-y-2">
            {trackingLoading && <p className="text-[var(--sp-ink-muted)]">Memuat...</p>}
            {!trackingLoading && trackingError && (
              <p className="text-[var(--sp-coral)]">{trackingError}</p>
            )}
            {!trackingLoading && tracking && (
              <div className="space-y-1.5">
                <p className="text-[var(--sp-ink)]">
                  {tracking.courier} · {tracking.awb} · {formatWeightKg(tracking.chargedWeightG)}
                </p>
                {tracking.events.map((evItem, idx) => (
                  <p key={idx} className="text-[var(--sp-ink-2)] text-[10px]">
                    {evItem.timestamp} · {evItem.status} ({evItem.location})
                  </p>
                ))}
              </div>
            )}
            {!trackingLoading && !tracking && !trackingError && (
              <p className="text-[var(--sp-ink-muted)]">Tidak ada AWB.</p>
            )}
          </div>
        </details>

        {disputeTicket && (
          <details open className="sp-panel group md:col-span-2">
            <summary className="sp-summary px-4 py-3 flex items-center justify-between cursor-pointer font-mono text-[11px] uppercase tracking-wider text-[var(--sp-ink)]">
              <span>Tiket · {disputeTicket.id}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-[var(--sp-line)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <div className="space-x-3">
                <span className="px-2 py-0.5 bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] font-bold rounded-[2px]">
                  {formatTicketStatusLabel(disputeTicket.status)}
                </span>
                <span className="text-[var(--sp-ink)] tabular-nums">
                  {formatRupiah(disputeTicket.amount)}
                </span>
              </div>
              <button
                type="button"
                className="sp-btn-ghost min-h-[34px] px-3 text-xs"
                onClick={() => onNavigate("/sandbox")}
              >
                <span>Sandbox</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </details>
        )}
      </div>

      {/* Framed Light Paper PDF inside Dark Console */}
      <section className="sp-panel overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--sp-line)] flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
          <span>Dossier PDF</span>
          <a
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--sp-ink)] hover:underline inline-flex items-center gap-1"
          >
            <span>Tab Baru</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
        <div className="p-3 bg-[var(--sp-canvas)]">
          <iframe
            src={pdfUrl}
            title={`PDF Dossier ${cs.id}`}
            className="sp-pdf-frame w-full h-[540px]"
          />
        </div>
      </section>
    </div>
  );
}
