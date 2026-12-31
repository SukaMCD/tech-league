import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Database,
  Play,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import type {
  CandidatesResponse,
  CsvRowError,
  ImportBatchSummary,
  LeakageCategory,
} from "../../shared/types";
import {
  ApiError,
  getBatchCandidates,
  getImports,
  loadDemoDataset,
  uploadCsvBatch,
} from "../lib/api";
import { categoryBadgeClass } from "../lib/badges";
import {
  formatChannelLabel,
  formatRupiah,
  formatSubtypeLabel,
} from "../lib/format";
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface ImportDataPageProps {
  refreshKey?: number;
  onNavigate: (path: string) => void;
  onDataChanged?: () => void;
}

const ORDERS_COLUMNS = [
  "order_id", "channel", "order_date", "completed_date", "status",
  "sku", "qty", "item_price", "seller_voucher", "admin_fee",
  "service_fee", "payment_fee", "courier", "awb", "charged_weight_g",
  "shipping_fee_charged", "buyer_paid_shipping", "settlement_amount", "settlement_date",
];

const RETURNS_COLUMNS = [
  "return_id", "order_id", "request_date", "reason", "reason_text",
  "buyer_evidence", "refund_amount", "status", "refunded_at",
  "warehouse_received_at", "condition_on_receipt",
];

const CATEGORY_TABS: Array<{ value: LeakageCategory | ""; label: string }> = [
  { value: "", label: "Semua" },
  { value: "L1", label: "L1" },
  { value: "L2", label: "L2" },
  { value: "L3", label: "L3" },
  { value: "L4", label: "L4" },
];

export function ImportDataPage({
  refreshKey = 0,
  onNavigate,
  onDataChanged,
}: ImportDataPageProps) {
  const [batches, setBatches] = useState<ImportBatchSummary[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [isLoadingBatches, setIsLoadingBatches] = useState(true);

  const [candidatesData, setCandidatesData] = useState<CandidatesResponse | null>(null);
  const [isLoadingCandidates, setIsLoadingCandidates] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<LeakageCategory | "">("");
  const [searchQuery, setSearchQuery] = useState("");

  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [isUploadingCsv, setIsUploadingCsv] = useState(false);
  const [ordersFile, setOrdersFile] = useState<File | null>(null);
  const [returnsFile, setReturnsFile] = useState<File | null>(null);
  const [periodInput, setPeriodInput] = useState("");

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [csvRowErrors, setCsvRowErrors] = useState<CsvRowError[]>([]);

  const ordersInputRef = useRef<HTMLInputElement | null>(null);
  const returnsInputRef = useRef<HTMLInputElement | null>(null);

  const fetchBatches = useCallback(async (preferredBatchId?: string) => {
    setIsLoadingBatches(true);
    try {
      const res = await getImports();
      setBatches(res.batches);
      if (preferredBatchId) {
        setSelectedBatchId(preferredBatchId);
      } else {
        setSelectedBatchId((prev) => {
          if (prev && res.batches.some((b) => b.id === prev)) return prev;
          return res.batches[0]?.id ?? "";
        });
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal memuat batch.",
      );
    } finally {
      setIsLoadingBatches(false);
    }
  }, []);

  useEffect(() => {
    void fetchBatches();
  }, [fetchBatches, refreshKey]);

  const fetchCandidates = useCallback(async (batchId: string) => {
    if (!batchId) {
      setCandidatesData(null);
      return;
    }
    setIsLoadingCandidates(true);
    setErrorMessage(null);
    try {
      const res = await getBatchCandidates(batchId);
      setCandidatesData(res);
    } catch (err) {
      setCandidatesData(null);
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal pre-screening batch.",
      );
    } finally {
      setIsLoadingCandidates(false);
    }
  }, []);

  useEffect(() => {
    if (selectedBatchId) {
      void fetchCandidates(selectedBatchId);
    } else {
      setCandidatesData(null);
    }
  }, [selectedBatchId, fetchCandidates]);

  const handleLoadDemo = async () => {
    setIsLoadingDemo(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setCsvRowErrors([]);
    try {
      const res = await loadDemoDataset();
      setStatusMessage(
        `Batch ${res.batchId} (${res.orderCount} order, ${res.returnCount} retur).`,
      );
      await fetchBatches(res.batchId);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal memuat dataset demo.",
      );
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ordersFile) {
      setErrorMessage("Pilih CSV orders terlebih dahulu.");
      return;
    }
    setIsUploadingCsv(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setCsvRowErrors([]);
    try {
      const res = await uploadCsvBatch(
        ordersFile,
        returnsFile,
        periodInput.trim() || undefined,
      );
      setStatusMessage(
        `CSV diunggah: ${res.orderCount} order, ${res.returnCount} retur (${res.batchId}).`,
      );
      setOrdersFile(null);
      setReturnsFile(null);
      setPeriodInput("");
      if (ordersInputRef.current) ordersInputRef.current.value = "";
      if (returnsInputRef.current) returnsInputRef.current.value = "";
      await fetchBatches(res.batchId);
      onDataChanged?.();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if (err.rowErrors && err.rowErrors.length > 0) {
          setCsvRowErrors(err.rowErrors);
        }
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal mengunggah CSV.",
        );
      }
    } finally {
      setIsUploadingCsv(false);
    }
  };

  const filteredCandidates = useMemo(() => {
    if (!candidatesData) return [];
    const q = searchQuery.trim().toLowerCase();
    return candidatesData.candidates.filter((c) => {
      if (categoryFilter && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.orderId.toLowerCase().includes(q) ||
        (c.returnId?.toLowerCase().includes(q) ?? false) ||
        c.sku.toLowerCase().includes(q) ||
        c.subtype.toLowerCase().includes(q)
      );
    });
  }, [candidatesData, categoryFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
          IMPORT DATA
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="sp-btn-lime"
            onClick={() => void handleLoadDemo()}
            disabled={isLoadingDemo}
          >
            <Database className="w-4 h-4" aria-hidden="true" />
            <span>{isLoadingDemo ? "Memuat..." : "Muat Demo"}</span>
          </button>
          {selectedBatchId && (
            <button
              type="button"
              className="sp-btn-ghost"
              onClick={() =>
                onNavigate(`/runs?batchId=${encodeURIComponent(selectedBatchId)}`)
              }
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Audit Batch</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="border border-[var(--sp-line-strong)] bg-[var(--sp-card)] text-[var(--sp-ink)] px-4 py-2.5 text-xs font-mono flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="border border-[var(--sp-coral-line)] bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] px-4 py-2.5 text-xs font-mono flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Compact 2-CSV Upload Bar */}
      <section className="sp-panel p-4 space-y-3">
        <CrosshairCorners />
        <form
          onSubmit={(e) => void handleUploadCsv(e)}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <label className="md:col-span-4 space-y-1 block">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
              Orders CSV *
            </span>
            <input
              ref={ordersInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setOrdersFile(e.target.files?.[0] ?? null)}
              className="sp-input w-full py-2 font-mono text-xs file:mr-2 file:border-0 file:bg-[var(--sp-elevated)] file:text-[var(--sp-ink)] file:px-2 file:py-1 file:text-[11px]"
            />
          </label>

          <label className="md:col-span-4 space-y-1 block">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
              Returns CSV
            </span>
            <input
              ref={returnsInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setReturnsFile(e.target.files?.[0] ?? null)}
              className="sp-input w-full py-2 font-mono text-xs file:mr-2 file:border-0 file:bg-[var(--sp-elevated)] file:text-[var(--sp-ink)] file:px-2 file:py-1 file:text-[11px]"
            />
          </label>

          <label className="md:col-span-2 space-y-1 block">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
              Periode
            </span>
            <input
              type="text"
              placeholder="2026-12"
              value={periodInput}
              onChange={(e) => setPeriodInput(e.target.value)}
              className="sp-input w-full font-mono text-xs"
            />
          </label>

          <button
            type="submit"
            disabled={isUploadingCsv}
            className="sp-btn-ghost md:col-span-2 w-full"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isUploadingCsv ? "Unggah..." : "Unggah"}</span>
          </button>
        </form>

        <details className="border-t border-[var(--sp-line)] pt-2.5 group">
          <summary className="sp-summary inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--sp-ink-muted)] cursor-pointer">
            <span>Skema kolom CSV</span>
            <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[10px]">
            <div className="sp-ledger p-2.5 text-[var(--sp-ink-2)]">
              <p className="text-[var(--sp-ink)] font-semibold mb-1">orders.csv</p>
              <p className="break-words">{ORDERS_COLUMNS.join(", ")}</p>
            </div>
            <div className="sp-ledger p-2.5 text-[var(--sp-ink-2)]">
              <p className="text-[var(--sp-ink)] font-semibold mb-1">returns.csv</p>
              <p className="break-words">{RETURNS_COLUMNS.join(", ")}</p>
            </div>
          </div>
        </details>

        {csvRowErrors.length > 0 && (
          <div className="sp-ledger border-[var(--sp-coral-line)] overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[var(--sp-coral-line)] text-[10px] uppercase text-[var(--sp-coral)]">
                  <th className="px-3 py-2 text-left">File</th>
                  <th className="px-3 py-2 text-right">Baris</th>
                  <th className="px-3 py-2 text-left">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-line)]">
                {csvRowErrors.map((err, idx) => (
                  <tr key={`${err.file}-${err.row}-${idx}`}>
                    <td className="px-3 py-2 text-[var(--sp-ink)]">{err.file}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--sp-coral)]">{err.row}</td>
                    <td className="px-3 py-2 text-[var(--sp-coral)]">{err.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Candidates Summary Anchor + Batch Selector */}
      <section className="sp-panel-strong p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <CrosshairCorners strong />
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
              Potensi Anomali
            </p>
            <p className="sp-num-hero sp-digit-roll text-4xl sm:text-5xl text-[var(--sp-coral)]">
              {candidatesData ? formatRupiah(candidatesData.totalClaimableLoss) : "Rp 0"}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
              Kandidat
            </p>
            <CountUpInt
              value={candidatesData?.totalCandidates ?? 0}
              className="sp-num-hero text-4xl sm:text-5xl text-[var(--sp-ink)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih batch"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            disabled={isLoadingBatches || batches.length === 0}
            className="sp-input font-mono text-xs min-w-[200px]"
          >
            {batches.length === 0 && <option value="">Belum ada batch</option>}
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.id} ({b.rowCount} order)
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Segarkan kandidat"
            className="sp-btn-ghost px-3"
            onClick={() => selectedBatchId && void fetchCandidates(selectedBatchId)}
            disabled={!selectedBatchId || isLoadingCandidates}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCandidates ? "sp-stream-spinner" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Dark Ledger L1-L4 Candidates Table */}
      <section className="sp-ledger overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--sp-line)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--sp-card)]">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter kategori">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.value;
              return (
                <button
                  key={tab.value || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(tab.value)}
                  className={`min-h-[34px] px-3 rounded-sm font-mono text-xs border transition-colors ${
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

          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Cari kandidat"
              placeholder="Cari order / SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="sp-input min-h-[34px] w-full pl-8 font-mono text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {isLoadingCandidates ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Pre-screening...
            </p>
          ) : filteredCandidates.length === 0 ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Tidak ada kandidat.
            </p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                  <th className="px-4 py-2.5 text-left font-normal">Kode</th>
                  <th className="px-4 py-2.5 text-left font-normal">Order / Retur</th>
                  <th className="px-4 py-2.5 text-left font-normal">Kanal</th>
                  <th className="px-4 py-2.5 text-left font-normal">SKU</th>
                  <th className="px-4 py-2.5 text-left font-normal">Subtipe</th>
                  <th className="px-4 py-2.5 text-right font-normal">Seharusnya</th>
                  <th className="px-4 py-2.5 text-right font-normal">Aktual</th>
                  <th className="px-4 py-2.5 text-right font-normal">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-line)] font-mono">
                {filteredCandidates.map((c, idx) => (
                  <tr key={`${c.category}-${c.orderId}-${c.returnId ?? idx}`} className="sp-row-hover">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={`text-[10px] px-1.5 py-0.5 border rounded-[2px] ${categoryBadgeClass(c.category)}`}>
                        {c.category}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink)] whitespace-nowrap">
                      {c.orderId}
                      {c.returnId ? (
                        <span className="text-[var(--sp-ink-muted)]"> · {c.returnId}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] font-sans whitespace-nowrap">
                      {formatChannelLabel(c.channel)}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                      {c.sku}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--sp-ink-2)] font-sans max-w-[260px] truncate">
                      {formatSubtypeLabel(c.subtype)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--sp-ink-2)] whitespace-nowrap">
                      {formatRupiah(c.expectedAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--sp-ink-muted)] line-through whitespace-nowrap">
                      {formatRupiah(c.actualAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--sp-coral)] font-semibold whitespace-nowrap">
                      {formatRupiah(c.estimatedLoss)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
