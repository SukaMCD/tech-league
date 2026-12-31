import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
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
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface AuditLogPageProps {
  refreshKey?: number;
}

const REF_TYPE_OPTIONS = [
  { value: "", label: "Semua Ref" },
  { value: "audit_run", label: "Audit Run" },
  { value: "case", label: "Kasus" },
  { value: "proposed_action", label: "Aksi" },
  { value: "dispute_ticket", label: "Tiket" },
  { value: "return", label: "Retur" },
  { value: "import_batch", label: "Batch" },
  { value: "store", label: "Toko" },
  { value: "rate_limit", label: "Rate Limit" },
];

function actorBadgeClass(actor: AuditActor): string {
  switch (actor) {
    case "user":
      return "bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] border-transparent font-semibold";
    case "agent":
      return "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-transparent font-semibold";
    case "system":
    default:
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink-2)] border-[var(--sp-line-strong)]";
  }
}

function diffKindClass(kind: "added" | "removed" | "changed" | "unchanged") {
  switch (kind) {
    case "added":
      return "text-[var(--sp-ink)] bg-[var(--sp-elevated)]";
    case "removed":
      return "text-[var(--sp-coral)] bg-[var(--sp-coral-soft)]";
    case "changed":
      return "text-[var(--sp-coral)] bg-[var(--sp-elevated)]";
    case "unchanged":
    default:
      return "text-[var(--sp-ink-muted)]";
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
        err instanceof Error ? err.message : "Gagal memuat Audit Log.",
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
          AUDIT LOG
        </h1>

        <button
          type="button"
          className="sp-btn-ghost min-h-[38px] px-3 shrink-0"
          aria-label="Segarkan audit log"
          onClick={() => void loadLogs()}
          disabled={isLoading}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "sp-stream-spinner" : ""}`} aria-hidden="true" />
        </button>
      </section>

      {/* Giant Anton Event Count Strip */}
      <section className="relative border border-[var(--sp-line-strong)] bg-[var(--sp-line)] grid grid-cols-2 lg:grid-cols-4 gap-px">
        <CrosshairCorners strong />
        <div className="bg-[var(--sp-card)] p-4 sm:p-5 space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Total
          </span>
          <CountUpInt
            value={counts.total}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink)]"
          />
        </div>
        <div className="bg-[var(--sp-card)] p-4 sm:p-5 space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Agent
          </span>
          <CountUpInt
            value={counts.agent}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink)]"
          />
        </div>
        <div className="bg-[var(--sp-card)] p-4 sm:p-5 space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            User
          </span>
          <CountUpInt
            value={counts.user}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink)]"
          />
        </div>
        <div className="bg-[var(--sp-card)] p-4 sm:p-5 space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            System
          </span>
          <CountUpInt
            value={counts.system}
            className="sp-num-hero block text-4xl sm:text-5xl text-[var(--sp-ink-2)]"
          />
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

      {/* Dark Ledger Inset Table */}
      <section className="sp-ledger overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--sp-line)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--sp-card)]">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter aktor">
            {(
              [
                { value: "", label: "Semua" },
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
                className={`min-h-[34px] px-3 rounded-sm font-mono text-xs border transition-colors ${
                  actorFilter === opt.value
                    ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-[var(--sp-ink)] font-semibold"
                    : "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari log"
                placeholder="Cari event / ID..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="sp-input min-h-[34px] pl-8 font-mono text-xs w-48"
              />
            </div>

            <select
              aria-label="Filter tipe referensi"
              value={refTypeFilter}
              onChange={(e) => setRefTypeFilter(e.target.value)}
              className="sp-input min-h-[34px] font-mono text-xs"
            >
              {REF_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Batas baris"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="sp-input min-h-[34px] font-mono text-xs"
            >
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {isLoading ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Memuat log...
            </p>
          ) : logs.length === 0 ? (
            <p className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
              Tidak ada event.
            </p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                  <th className="px-4 py-2.5 text-left font-normal">Waktu</th>
                  <th className="px-4 py-2.5 text-left font-normal">Aktor</th>
                  <th className="px-4 py-2.5 text-left font-normal">Event</th>
                  <th className="px-4 py-2.5 text-left font-normal">Ref</th>
                  <th className="px-4 py-2.5 text-right font-normal">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-line)] font-mono">
                {logs.map((log) => {
                  const isOpen = expandedId === log.id;
                  const showRaw = Boolean(rawJsonMode[log.id]);
                  const diffRows = computeJsonDiff(log.before, log.after);
                  const hasPayload =
                    log.before !== null || log.after !== null;

                  return (
                    <Fragment key={log.id}>
                      <tr className="sp-row-hover">
                        <td className="px-4 py-2.5 text-[var(--sp-ink-muted)] whitespace-nowrap">
                          {formatTimestampWib(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`text-[10px] px-2 py-0.5 border rounded-[2px] uppercase ${actorBadgeClass(log.actor)}`}
                          >
                            {log.actor}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-sans text-[var(--sp-ink)] whitespace-nowrap">
                          {formatEventLabel(log.event)}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--sp-ink-2)] whitespace-nowrap">
                          {log.refType}
                          {log.refId ? ` · ${log.refId}` : ""}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {hasPayload ? (
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() =>
                                setExpandedId((prev) =>
                                  prev === log.id ? null : log.id,
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 border border-[var(--sp-line-strong)] bg-[var(--sp-elevated)] text-[var(--sp-ink-2)] text-[10px]"
                            >
                              <span>{isOpen ? "Tutup" : "Diff"}</span>
                              <ChevronDown
                                className={`w-3 h-3 transition-transform ${isOpen ? "rotate-180" : ""}`}
                                aria-hidden="true"
                              />
                            </button>
                          ) : (
                            <span className="text-[var(--sp-ink-muted)]">-</span>
                          )}
                        </td>
                      </tr>

                      {isOpen && (
                        <tr>
                          <td colSpan={5} className="bg-[var(--sp-canvas)] px-4 py-3 border-t border-[var(--sp-line)]">
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                                  before / after · {log.id}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRawJsonMode((prev) => ({
                                      ...prev,
                                      [log.id]: !prev[log.id],
                                    }))
                                  }
                                  className="px-2 py-1 border border-[var(--sp-line-strong)] bg-[var(--sp-card)] text-[var(--sp-ink)] text-[10px] font-mono"
                                >
                                  {showRaw ? "Tabel Diff" : "Raw JSON"}
                                </button>
                              </div>

                              {showRaw ? (
                                <pre className="p-3 bg-[var(--sp-card)] border border-[var(--sp-line)] text-[10px] font-mono text-[var(--sp-ink-2)] overflow-x-auto max-h-60">
                                  {JSON.stringify(
                                    { before: log.before, after: log.after },
                                    null,
                                    2,
                                  )}
                                </pre>
                              ) : (
                                <div className="overflow-x-auto border border-[var(--sp-line)]">
                                  <table className="w-full text-[11px] font-mono border-collapse">
                                    <thead>
                                      <tr className="border-b border-[var(--sp-line)] text-[10px] uppercase text-[var(--sp-ink-muted)] bg-[var(--sp-card)]">
                                        <th className="px-3 py-1.5 text-left font-normal">Field</th>
                                        <th className="px-3 py-1.5 text-left font-normal">Before</th>
                                        <th className="px-3 py-1.5 text-left font-normal">After</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--sp-line)]">
                                      {diffRows.map((row) => (
                                        <tr key={row.key} className={diffKindClass(row.kind)}>
                                          <td className="px-3 py-1.5 font-semibold whitespace-nowrap">
                                            {row.key}
                                          </td>
                                          <td className="px-3 py-1.5 break-all">
                                            {row.beforeValue}
                                          </td>
                                          <td className="px-3 py-1.5 break-all">
                                            {row.afterValue}
                                          </td>
                                        </tr>
                                      ))}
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
          )}
        </div>
      </section>
    </div>
  );
}
