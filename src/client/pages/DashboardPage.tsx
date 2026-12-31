import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, Database, Play, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummaryResponse } from "../../shared/types";
import { getDashboardSummary } from "../lib/api";
import { runStatusBadgeClass } from "../lib/badges";
import {
  formatCategoryShort,
  formatChannelLabel,
  formatRunStatusLabel,
  formatRupiah,
  formatTimestampWib,
} from "../lib/format";
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface DashboardPageProps {
  refreshKey?: number;
  onNavigate: (path: string) => void;
  onLoadDemo: () => Promise<void>;
  isLoadingDemo: boolean;
}

export function DashboardPage({
  refreshKey = 0,
  onNavigate,
  onLoadDemo,
  isLoadingDemo,
}: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getDashboardSummary();
      setSummary(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat Dashboard.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, refreshKey]);

  const isEmpty =
    summary !== null &&
    summary.totalBatches === 0 &&
    summary.totalRuns === 0 &&
    summary.totalCases === 0;

  const categoryChartData = useMemo(
    () =>
      summary?.byCategory.map((item) => ({
        name: item.category,
        lossAmount: item.lossAmount,
        count: item.count,
      })) ?? [],
    [summary],
  );

  const channelChartData = useMemo(
    () =>
      summary?.byChannel.map((item) => ({
        name: formatChannelLabel(item.channel),
        lossAmount: item.lossAmount,
        count: item.count,
      })) ?? [],
    [summary],
  );

  const maxCategoryLoss = useMemo(
    () => Math.max(0, ...categoryChartData.map((d) => d.lossAmount)),
    [categoryChartData],
  );

  const maxChannelLoss = useMemo(
    () => Math.max(0, ...channelChartData.map((d) => d.lossAmount)),
    [channelChartData],
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
          DASHBOARD
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            className="sp-btn-ghost min-h-[38px] px-3"
            aria-label="Segarkan dashboard"
            onClick={() => void loadSummary()}
            disabled={isLoading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "sp-stream-spinner" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sp-btn-lime min-h-[38px] px-4"
            onClick={() => onNavigate("/runs")}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Audit Baru</span>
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

      {!isLoading && isEmpty && (
        <section className="sp-panel-strong p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <CrosshairCorners />
          <p className="font-mono text-xs text-[var(--sp-ink-2)]">
            Database kosong. Muat 100 pesanan sintetis.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              className="sp-btn-lime"
              onClick={() => void onLoadDemo()}
              disabled={isLoadingDemo}
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>{isLoadingDemo ? "Memuat..." : "Muat Demo"}</span>
            </button>
            <button
              type="button"
              className="sp-btn-ghost"
              onClick={() => onNavigate("/import")}
            >
              <span>CSV</span>
            </button>
          </div>
        </section>
      )}

      {/* Giant Anton KPI Grid */}
      <section
        aria-label="Metrik utama"
        className="relative border border-[var(--sp-line-strong)] bg-[var(--sp-line)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px"
      >
        <CrosshairCorners strong />
        <div className="bg-[var(--sp-card)] p-5 space-y-2 flex flex-col justify-between">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Kebocoran
          </span>
          <p className="sp-num-hero sp-digit-roll text-4xl xl:text-[2.6rem] text-[var(--sp-coral)]">
            {summary ? formatRupiah(summary.totalLossDetected) : "-"}
          </p>
          <p className="font-mono text-[11px] text-[var(--sp-ink-muted)]">
            <CountUpInt value={summary?.totalCases ?? 0} /> kasus
          </p>
        </div>

        <div className="bg-[var(--sp-card)] p-5 space-y-2 flex flex-col justify-between">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Diklaim
          </span>
          <p className="sp-num-hero sp-digit-roll text-4xl xl:text-[2.6rem] text-[var(--sp-ink)]">
            {summary ? formatRupiah(summary.totalClaimedAmount) : "-"}
          </p>
          <p className="font-mono text-[11px] text-[var(--sp-ink-muted)]">
            <CountUpInt value={summary?.submittedTicketsCount ?? 0} /> tiket
          </p>
        </div>

        <div className="bg-[var(--sp-card)] p-5 space-y-2 flex flex-col justify-between">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Pending HITL
          </span>
          <div className="flex items-end justify-between gap-2">
            <CountUpInt
              value={summary?.pendingApprovalsCount ?? 0}
              className="sp-num-hero block text-5xl text-[var(--sp-ink)]"
            />
            {(summary?.pendingApprovalsCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("/approvals")}
                className="sp-btn-lime min-h-[32px] px-2.5 text-[11px]"
              >
                <span>Tinjau</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="font-mono text-[11px] text-[var(--sp-ink-muted)]">
            Approval inbox
          </p>
        </div>

        <div className="bg-[var(--sp-card)] p-5 space-y-2 flex flex-col justify-between">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Order
          </span>
          <CountUpInt
            value={summary?.totalOrdersImported ?? 0}
            className="sp-num-hero block text-5xl text-[var(--sp-ink)]"
          />
          <p className="font-mono text-[11px] text-[var(--sp-ink-muted)]">
            {summary?.totalBatches ?? 0} batch · {summary?.totalRuns ?? 0} run
          </p>
        </div>
      </section>

      {/* 2 Monochrome + Coral-Vermilion Recharts Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 sp-panel p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--sp-line)] pb-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--sp-ink)]">
              Kategori L1-L4
            </h2>
            <span className="font-mono text-[10px] text-[var(--sp-ink-muted)]">
              IDR
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryChartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="var(--sp-chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "var(--sp-chart-axis)", fontSize: 11, fontFamily: "var(--sp-font-mono)" }}
                  axisLine={{ stroke: "var(--sp-line-strong)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--sp-chart-axis)", fontSize: 10, fontFamily: "var(--sp-font-mono)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v)
                  }
                />
                <Tooltip
                  cursor={{ fill: "rgba(242, 241, 237, 0.04)" }}
                  formatter={(value) => [
                    formatRupiah(Number(value ?? 0)),
                    "Kerugian",
                  ]}
                  labelFormatter={(label) =>
                    `${String(label)} · ${formatCategoryShort(String(label))}`
                  }
                  contentStyle={{
                    backgroundColor: "var(--sp-card)",
                    borderColor: "var(--sp-line-strong)",
                    color: "var(--sp-ink)",
                    borderRadius: "2px",
                    fontFamily: "var(--sp-font-mono)",
                    fontSize: "11px",
                  }}
                  itemStyle={{ color: "var(--sp-ink)" }}
                  labelStyle={{ color: "var(--sp-ink-2)", marginBottom: "4px" }}
                />
                <Bar dataKey="lossAmount" radius={[2, 2, 0, 0]} maxBarSize={56}>
                  {categoryChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.lossAmount > 0 && entry.lossAmount === maxCategoryLoss
                          ? "var(--sp-chart-bar-peak)"
                          : "var(--sp-chart-bar)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 sp-panel p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--sp-line)] pb-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--sp-ink)]">
              Channel
            </h2>
            <span className="font-mono text-[10px] text-[var(--sp-ink-muted)]">
              IDR
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channelChartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="var(--sp-chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "var(--sp-chart-axis)", fontSize: 11, fontFamily: "var(--sp-font-mono)" }}
                  axisLine={{ stroke: "var(--sp-line-strong)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--sp-chart-axis)", fontSize: 10, fontFamily: "var(--sp-font-mono)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v)
                  }
                />
                <Tooltip
                  cursor={{ fill: "rgba(242, 241, 237, 0.04)" }}
                  formatter={(value) => [
                    formatRupiah(Number(value ?? 0)),
                    "Kerugian",
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--sp-card)",
                    borderColor: "var(--sp-line-strong)",
                    color: "var(--sp-ink)",
                    borderRadius: "2px",
                    fontFamily: "var(--sp-font-mono)",
                    fontSize: "11px",
                  }}
                  itemStyle={{ color: "var(--sp-ink)" }}
                  labelStyle={{ color: "var(--sp-ink-2)", marginBottom: "4px" }}
                />
                <Bar dataKey="lossAmount" radius={[2, 2, 0, 0]} maxBarSize={56}>
                  {channelChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.lossAmount > 0 && entry.lossAmount === maxChannelLoss
                          ? "var(--sp-chart-bar-peak)"
                          : "var(--sp-chart-bar)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Compact Recent Runs Ledger */}
      <section className="sp-ledger overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--sp-line)] flex items-center justify-between bg-[var(--sp-card)]">
          <h2 className="font-mono text-xs uppercase tracking-widest text-[var(--sp-ink)]">
            Riwayat Run
          </h2>
          <button
            type="button"
            className="font-mono text-[11px] text-[var(--sp-ink-2)] hover:text-[var(--sp-ink)] inline-flex items-center gap-1"
            onClick={() => onNavigate("/runs")}
          >
            <span>Semua</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        {!summary || summary.recentRuns.length === 0 ? (
          <p className="p-6 font-mono text-xs text-[var(--sp-ink-muted)] text-center">
            Belum ada run.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--sp-line)] font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                  <th className="px-4 py-2.5 text-left font-normal">Run ID</th>
                  <th className="px-4 py-2.5 text-left font-normal">Status</th>
                  <th className="px-4 py-2.5 text-right font-normal">Kasus</th>
                  <th className="px-4 py-2.5 text-right font-normal">Kerugian</th>
                  <th className="px-4 py-2.5 text-right font-normal">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-line)] font-mono">
                {summary.recentRuns.map((run) => (
                  <tr
                    key={run.id}
                    className="sp-row-hover cursor-pointer"
                    onClick={() => onNavigate(`/runs/${run.id}`)}
                  >
                    <td className="px-4 py-3 text-[var(--sp-ink)] whitespace-nowrap">
                      <a
                        href={`/runs/${run.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onNavigate(`/runs/${run.id}`);
                        }}
                        className="hover:underline"
                      >
                        {run.id}
                      </a>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] px-2 py-0.5 border rounded-[2px] ${runStatusBadgeClass(run.status)}`}
                      >
                        {formatRunStatusLabel(run.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--sp-ink-2)]">
                      {run.totals?.casesRecorded ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--sp-coral)] font-semibold whitespace-nowrap">
                      {formatRupiah(run.totals?.totalLossDetected ?? 0)}
                    </td>
                    <td className="px-4 py-3 text-right text-[var(--sp-ink-muted)] whitespace-nowrap">
                      {formatTimestampWib(run.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
