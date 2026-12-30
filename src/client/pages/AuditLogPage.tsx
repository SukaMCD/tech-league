import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import type { AuditActor, AuditLogEntry } from "../../shared/types";
import { getAuditLogs } from "../lib/api";
import {
  computeJsonDiff,
  formatEventLabel,
  formatTimestampWib,
} from "../lib/format";

export interface AuditLogPageProps {
  refreshKey?: number;
}

const REF_TYPE_OPTIONS = [
  { value: "", label: "Semua Tipe Referensi" },
  { value: "audit_run", label: "Audit Run" },
  { value: "case", label: "Kasus" },
  { value: "proposed_action", label: "Aksi Approval" },
  { value: "dispute_ticket", label: "Tiket Banding" },
  { value: "return", label: "Retur" },
  { value: "import_batch", label: "Batch Import" },
  { value: "store", label: "Toko Demo" },
  { value: "rate_limit", label: "Rate Limit" },
];

function actorBadgeClass(actor: AuditActor): string {
  switch (actor) {
    case "agent":
      return "bg-[var(--sp-info-soft)] text-[var(--sp-info)] border-[rgba(29,78,216,0.28)]";
    case "user":
      return "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.28)]";
    case "system":
    default:
      return "bg-[var(--sp-inset)] text-[var(--sp-ink-secondary)] border-[var(--sp-border-strong)]";
  }
}

function actorLabel(actor: AuditActor): string {
  if (actor === "agent") return "Agent";
  if (actor === "user") return "User";
  return "System";
}

function diffKindLabel(kind: "added" | "removed" | "changed" | "unchanged") {
  switch (kind) {
    case "added":
      return {
        text: "Ditambah",
        cls: "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.25)]",
      };
    case "removed":
      return {
        text: "Dihapus",
        cls: "bg-[var(--sp-danger-soft)] text-[var(--sp-danger)] border-[rgba(185,28,28,0.25)]",
      };
    case "changed":
      return {
        text: "Berubah",
        cls: "bg-[var(--sp-warning-soft)] text-[var(--sp-warning)] border-[rgba(154,52,18,0.25)]",
      };
    case "unchanged":
    default:
      return {
        text: "Tetap",
        cls: "bg-[var(--sp-inset)] text-[var(--sp-ink-muted)] border-[var(--sp-border)]",
      };
  }
}

export function AuditLogPage({ refreshKey = 0 }: AuditLogPageProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actorFilter, setActorFilter] = useState<AuditActor | "">("");
  const [refTypeFilter, setRefTypeFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [limit, setLimit] = useState(100);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rawJsonMode, setRawJsonMode] = useState<Record<string, boolean>>({});

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getAuditLogs({
        actor: actorFilter || undefined,
        refType: refTypeFilter || undefined,
        search: searchInput.trim() || undefined,
        limit,
      });
      setLogs(res.logs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data Audit Log.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [actorFilter, refTypeFilter, searchInput, limit]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, refreshKey]);

  const counts = useMemo(() => {
    let agent = 0;
    let user = 0;
    let system = 0;
    for (const log of logs) {
      if (log.actor === "agent") agent += 1;
      else if (log.actor === "user") user += 1;
      else system += 1;
    }
    return { total: logs.length, agent, user, system };
  }, [logs]);

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const toggleRawJson = (id: string) => {
    setRawJsonMode((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-accent)]">
            Jejak Akuntabilitas &amp; Diff Perubahan
          </p>
          <h1 className="sp-heading text-2xl sm:text-3xl font-bold tracking-tight text-[var(--sp-ink)]">
            Audit Log Kronologis
          </h1>
          <p className="sp-body text-sm text-[var(--sp-ink-secondary)] max-w-2xl">
            Rekaman permanen setiap aksi agen AI, keputusan pemilik toko
            (approve, modify, reject), serta eksekusi sistem beserta
            perbandingan data sebelum dan sesudah.
          </p>
        </div>

        <button
          type="button"
          className="sp-btn-secondary self-start lg:self-auto"
          onClick={() => void loadLogs()}
          disabled={isLoading}
        >
          <RefreshCw
            className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Muat ulang log
        </button>
      </section>

      <section
        aria-label="Ringkasan jumlah event audit"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        <div className="sp-card p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
            Total Event
          </span>
          <p className="tabular-nums text-2xl font-bold text-[var(--sp-ink)] mt-1">
            {counts.total}
          </p>
        </div>
        <div className="sp-card p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-info)]">
            Agent
          </span>
          <p className="tabular-nums text-2xl font-bold text-[var(--sp-ink)] mt-1">
            {counts.agent}
          </p>
        </div>
        <div className="sp-card p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-accent)]">
            User (HITL)
          </span>
          <p className="tabular-nums text-2xl font-bold text-[var(--sp-ink)] mt-1">
            {counts.user}
          </p>
        </div>
        <div className="sp-card p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
            System
          </span>
          <p className="tabular-nums text-2xl font-bold text-[var(--sp-ink)] mt-1">
            {counts.system}
          </p>
        </div>
      </section>

      <section className="sp-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--sp-border)] space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter aktor">
            {(
              [
                { value: "", label: "Semua Aktor" },
                { value: "agent", label: "Agent" },
                { value: "user", label: "User" },
                { value: "system", label: "System" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value || "all"}
                type="button"
                aria-pressed={actorFilter === opt.value}
                onClick={() => setActorFilter(opt.value)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors ${
                  actorFilter === opt.value
                    ? "bg-[var(--sp-ink)] text-white border-[var(--sp-ink)]"
                    : "bg-[var(--sp-card)] text-[var(--sp-ink-secondary)] border-[var(--sp-border-strong)] hover:bg-[var(--sp-inset)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label
                htmlFor="audit-search"
                className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
              >
                Cari event atau ID referensi
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--sp-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="audit-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Contoh: modified, DSP-SHP, rate_limit"
                  className="sp-input w-full pl-9"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="audit-reftype"
                className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
              >
                Tipe referensi
              </label>
              <select
                id="audit-reftype"
                className="sp-input w-full"
                value={refTypeFilter}
                onChange={(e) => setRefTypeFilter(e.target.value)}
              >
                {REF_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="audit-limit"
                className="block text-xs font-semibold text-[var(--sp-ink-muted)] mb-1"
              >
                Batas baris
              </label>
              <select
                id="audit-limit"
                className="sp-input w-full"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
              >
                <option value={50}>50 terbaru</option>
                <option value={100}>100 terbaru</option>
                <option value={200}>200 terbaru</option>
              </select>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {isLoading && (
            <div
              role="status"
              aria-live="polite"
              className="sp-inset p-8 text-center text-sm text-[var(--sp-ink-secondary)]"
            >
              Memuat rekaman Audit Log...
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
                onClick={() => void loadLogs()}
              >
                Coba lagi
              </button>
            </div>
          )}

          {!isLoading && !error && logs.length === 0 && (
            <div className="sp-inset p-8 text-center space-y-2">
              <History
                className="w-7 h-7 mx-auto text-[var(--sp-ink-muted)]"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[var(--sp-ink)]">
                Tidak ada event audit yang cocok
              </p>
              <p className="text-xs text-[var(--sp-ink-secondary)] max-w-md mx-auto">
                Ubah filter atau jalankan aksi seperti Login Demo dan Muat
                Dataset Demo untuk mulai merekam aktivitas.
              </p>
            </div>
          )}

          {!isLoading && !error && logs.length > 0 && (
            <>
              <div className="hidden lg:block overflow-x-auto border border-[var(--sp-border)] rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[var(--sp-inset)] border-b border-[var(--sp-border)] text-xs font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)]">
                      <th className="py-3 px-4">Waktu (WIB)</th>
                      <th className="py-3 px-3">Aktor</th>
                      <th className="py-3 px-3">Event</th>
                      <th className="py-3 px-3">Referensi</th>
                      <th className="py-3 px-3">Perubahan</th>
                      <th className="py-3 px-4 text-right">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sp-border)]">
                    {logs.map((entry) => {
                      const isExpanded = expandedId === entry.id;
                      const hasDiff =
                        entry.before !== null && entry.after !== null;
                      const hasDetail =
                        entry.before !== null || entry.after !== null;
                      const diffRows = isExpanded
                        ? computeJsonDiff(entry.before, entry.after)
                        : [];
                      const isRaw = Boolean(rawJsonMode[entry.id]);

                      return (
                        <Fragment key={entry.id}>
                          <tr className="hover:bg-[var(--sp-canvas)] transition-colors">
                            <td className="py-3.5 px-4 text-xs tabular-nums text-[var(--sp-ink-muted)] whitespace-nowrap">
                              {formatTimestampWib(entry.createdAt)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border ${actorBadgeClass(
                                  entry.actor,
                                )}`}
                              >
                                {actorLabel(entry.actor)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="text-xs font-semibold text-[var(--sp-ink)]">
                                {formatEventLabel(entry.event)}
                              </div>
                              <div className="font-mono text-[11px] text-[var(--sp-ink-muted)] mt-0.5">
                                {entry.event}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="text-[11px] text-[var(--sp-ink-muted)]">
                                {entry.refType}
                              </div>
                              <div className="font-mono text-xs text-[var(--sp-ink)]">
                                {entry.refId}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              {hasDiff ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--sp-warning-soft)] text-[var(--sp-warning)] border border-[rgba(154,52,18,0.25)]">
                                  Ada Diff
                                </span>
                              ) : hasDetail ? (
                                <span className="text-xs text-[var(--sp-ink-muted)]">
                                  Snapshot
                                </span>
                              ) : (
                                <span className="text-xs text-[var(--sp-ink-muted)]">
                                  -
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {hasDetail ? (
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  onClick={() => toggleExpand(entry.id)}
                                  className="sp-btn-secondary min-h-[38px] px-3 text-xs"
                                >
                                  {isExpanded ? "Tutup" : "Detail"}
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                  )}
                                </button>
                              ) : (
                                <span className="text-xs text-[var(--sp-ink-muted)]">
                                  Kosong
                                </span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-[var(--sp-canvas)]">
                              <td colSpan={6} className="p-4">
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-[var(--sp-ink)]">
                                      Perbandingan Data (ID: {entry.id})
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => toggleRawJson(entry.id)}
                                      className="sp-btn-secondary min-h-[36px] px-3 text-xs"
                                    >
                                      {isRaw
                                        ? "Tampilkan tabel diff"
                                        : "Tampilkan JSON mentah"}
                                    </button>
                                  </div>

                                  {isRaw ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                      <div className="sp-card p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)] mb-1.5">
                                          Before
                                        </p>
                                        <pre className="text-xs font-mono text-[var(--sp-ink)] overflow-x-auto whitespace-pre-wrap break-all">
                                          {JSON.stringify(entry.before, null, 2)}
                                        </pre>
                                      </div>
                                      <div className="sp-card p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sp-ink-muted)] mb-1.5">
                                          After
                                        </p>
                                        <pre className="text-xs font-mono text-[var(--sp-ink)] overflow-x-auto whitespace-pre-wrap break-all">
                                          {JSON.stringify(entry.after, null, 2)}
                                        </pre>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="overflow-x-auto border border-[var(--sp-border)] rounded-lg bg-[var(--sp-card)]">
                                      <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                          <tr className="bg-[var(--sp-inset)] border-b border-[var(--sp-border)] text-[var(--sp-ink-muted)] uppercase tracking-wide">
                                            <th className="py-2 px-3">Field</th>
                                            <th className="py-2 px-3">Status</th>
                                            <th className="py-2 px-3">Sebelum</th>
                                            <th className="py-2 px-3">Sesudah</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--sp-border)]">
                                          {diffRows.map((row) => {
                                            const badge = diffKindLabel(row.kind);
                                            return (
                                              <tr key={row.key}>
                                                <td className="py-2 px-3 font-mono font-medium text-[var(--sp-ink)] whitespace-nowrap">
                                                  {row.key}
                                                </td>
                                                <td className="py-2 px-3 whitespace-nowrap">
                                                  <span
                                                    className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${badge.cls}`}
                                                  >
                                                    {badge.text}
                                                  </span>
                                                </td>
                                                <td className="py-2 px-3 font-mono text-[var(--sp-ink-secondary)] break-all max-w-[260px]">
                                                  {row.beforeValue}
                                                </td>
                                                <td className="py-2 px-3 font-mono text-[var(--sp-ink)] break-all max-w-[260px]">
                                                  {row.afterValue}
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:hidden">
                {logs.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  const hasDiff = entry.before !== null && entry.after !== null;
                  const hasDetail =
                    entry.before !== null || entry.after !== null;
                  const diffRows = isExpanded
                    ? computeJsonDiff(entry.before, entry.after)
                    : [];

                  return (
                    <article
                      key={entry.id}
                      className="border border-[var(--sp-border)] rounded-lg p-4 bg-[var(--sp-card)] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${actorBadgeClass(
                            entry.actor,
                          )}`}
                        >
                          {actorLabel(entry.actor)}
                        </span>
                        <span className="text-[11px] tabular-nums text-[var(--sp-ink-muted)]">
                          {formatTimestampWib(entry.createdAt)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[var(--sp-ink)]">
                          {formatEventLabel(entry.event)}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--sp-ink-muted)] mt-0.5">
                          {entry.refType}: {entry.refId}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        {hasDiff ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--sp-warning-soft)] text-[var(--sp-warning)] border border-[rgba(154,52,18,0.25)]">
                            Ada Diff
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--sp-ink-muted)]">
                            {hasDetail ? "Snapshot data" : "Tanpa payload"}
                          </span>
                        )}
                        {hasDetail && (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpand(entry.id)}
                            className="sp-btn-secondary min-h-[40px] px-3 text-xs"
                          >
                            {isExpanded ? "Tutup Detail" : "Lihat Detail"}
                          </button>
                        )}
                      </div>
                      {isExpanded && (
                        <div className="sp-inset p-3 space-y-2">
                          {diffRows.map((row) => {
                            const badge = diffKindLabel(row.kind);
                            return (
                              <div
                                key={row.key}
                                className="border-b border-[var(--sp-border)] pb-2 last:border-b-0 last:pb-0 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-semibold text-[var(--sp-ink)]">
                                    {row.key}
                                  </span>
                                  <span
                                    className={`inline-flex px-1.5 py-0.5 rounded text-[11px] font-semibold border ${badge.cls}`}
                                  >
                                    {badge.text}
                                  </span>
                                </div>
                                <div className="font-mono text-[11px] text-[var(--sp-ink-muted)] break-all">
                                  Sebelum: {row.beforeValue}
                                </div>
                                <div className="font-mono text-[11px] text-[var(--sp-ink)] break-all">
                                  Sesudah: {row.afterValue}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
