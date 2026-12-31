import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import type {
  AgentStepRecord,
  AuditCaseRecord,
  AuditRunDetail,
  AuditRunStatus,
  AuditRunSummary,
  AuditRunTotals,
  ImportBatchSummary,
  PlanStep,
  ProposedActionRecord,
} from "../../shared/types";
import {
  ApiError,
  createAuditRun,
  getImports,
  getRunDetail,
  getRuns,
  subscribeRunStream,
} from "../lib/api";
import {
  categoryBadgeClass,
  runStatusBadgeClass,
  verdictBadgeClass,
} from "../lib/badges";
import {
  formatCaseVerdictLabel,
  formatRunStatusLabel,
  formatRupiah,
} from "../lib/format";
import {
  CountUpInt,
  CrosshairCorners,
  SegmentedMeter,
} from "../components/ConsolePrimitives";

export interface AuditRunPageProps {
  runId?: string | null;
  initialBatchId?: string | null;
  initialPrompt?: string | null;
  refreshKey?: number;
  onNavigate: (path: string) => void;
  onRunStateChanged?: () => void;
}

const DEFAULT_PROMPT =
  "Audit settlement Desember semua channel, ajukan klaim untuk kebocoran di atas Rp5.000, dan putuskan request retur yang masih pending.";

function asRecord(value: unknown): Record<string, unknown> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function summarizeStep(step: AgentStepRecord): string {
  const out = asRecord(step.output);
  const inp = asRecord(step.input);

  switch (step.type) {
    case "plan": {
      const steps = Array.isArray(inp.steps) ? inp.steps.length : 0;
      return `Plan (${steps} langkah)`;
    }
    case "thought":
      return typeof out.text === "string" ? out.text : "Evaluasi langkah";
    case "tool_call": {
      const keys = Object.keys(inp);
      if (keys.length === 0) return `${step.name}()`;
      const preview = keys
        .slice(0, 2)
        .map((k) => `${k}=${JSON.stringify(inp[k])}`)
        .join(", ");
      return `${step.name}(${preview}${keys.length > 2 ? ", ..." : ""})`;
    }
    case "tool_result": {
      if (typeof out.message === "string") return out.message;
      if (typeof out.summary === "string") return out.summary;
      if (typeof out.error === "string") return `Error: ${out.error}`;
      if (typeof out.totalCandidates === "number") {
        return `${out.totalCandidates} kandidat`;
      }
      if (typeof out.caseId === "string") {
        return `Kasus ${out.caseId}`;
      }
      return `OK ${step.name}`;
    }
    case "approval_request":
      return typeof out.message === "string"
        ? out.message
        : `Approval ${String(out.actionId ?? "-")}`;
    case "human_decision":
      return `HITL: ${String(inp.decision ?? "-")}${typeof inp.note === "string" && inp.note ? ` (${inp.note})` : ""}`;
    case "execution":
      return typeof out.ticketId === "string"
        ? `Tiket ${out.ticketId}`
        : "Eksekusi selesai";
    case "final":
      if (typeof out.error === "string") return `Gagal: ${out.error}`;
      return typeof out.summary === "string" ? out.summary : "Audit selesai";
    default:
      return step.name;
  }
}

function stepTagClass(type: AgentStepRecord["type"]): string {
  switch (type) {
    case "approval_request":
      return "bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] border-transparent font-semibold";
    case "execution":
    case "final":
      return "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-transparent font-semibold";
    case "tool_result":
      return "bg-[var(--sp-elevated)] text-[var(--sp-ink)] border-[var(--sp-line-strong)]";
    default:
      return "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line)]";
  }
}

export function AuditRunPage({
  runId: routeRunId = null,
  initialBatchId = null,
  initialPrompt = null,
  refreshKey = 0,
  onNavigate,
  onRunStateChanged,
}: AuditRunPageProps) {
  const [batches, setBatches] = useState<ImportBatchSummary[]>([]);
  const [runs, setRuns] = useState<AuditRunSummary[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId ?? "");
  const [instruction, setInstruction] = useState(
    initialPrompt && initialPrompt.trim().length > 0
      ? initialPrompt
      : DEFAULT_PROMPT,
  );

  const [activeRunId, setActiveRunId] = useState<string | null>(routeRunId);
  const [runDetail, setRunDetail] = useState<AuditRunDetail | null>(null);
  const [liveSteps, setLiveSteps] = useState<AgentStepRecord[]>([]);
  const [livePlan, setLivePlan] = useState<PlanStep[]>([]);
  const [liveStatus, setLiveStatus] = useState<AuditRunStatus | null>(null);
  const [liveTotals, setLiveTotals] = useState<AuditRunTotals | null>(null);
  const [liveCases, setLiveCases] = useState<AuditCaseRecord[]>([]);
  const [liveActions, setLiveActions] = useState<ProposedActionRecord[]>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number>(0);

  const traceScrollRef = useRef<HTMLDivElement | null>(null);
  const cleanupStreamRef = useRef<(() => void) | null>(null);
  const onRunStateChangedRef = useRef(onRunStateChanged);
  onRunStateChangedRef.current = onRunStateChanged;

  useEffect(() => {
    setActiveRunId(routeRunId);
  }, [routeRunId]);

  useEffect(() => {
    if (initialBatchId) {
      setSelectedBatchId(initialBatchId);
    }
  }, [initialBatchId]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim().length > 0) {
      setInstruction(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return;
    const id = window.setInterval(() => {
      setRateLimitSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rateLimitSeconds]);

  const loadBatchesAndRuns = useCallback(async () => {
    try {
      const [importsRes, runsRes] = await Promise.all([getImports(), getRuns()]);
      setBatches(importsRes.batches);
      setRuns(runsRes.runs);
      setSelectedBatchId((prev) => {
        if (prev && importsRes.batches.some((b) => b.id === prev)) return prev;
        if (
          initialBatchId &&
          importsRes.batches.some((b) => b.id === initialBatchId)
        ) {
          return initialBatchId;
        }
        return importsRes.batches[0]?.id ?? "";
      });
      if (!routeRunId && runsRes.runs.length > 0) {
        setActiveRunId((prev) => prev ?? runsRes.runs[0].id);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Gagal memuat batch dan riwayat.",
      );
    }
  }, [initialBatchId, routeRunId]);

  const loadBatchesAndRunsRef = useRef(loadBatchesAndRuns);
  loadBatchesAndRunsRef.current = loadBatchesAndRuns;

  useEffect(() => {
    void loadBatchesAndRuns();
  }, [loadBatchesAndRuns, refreshKey]);

  const syncRunDetail = useCallback(async (id: string) => {
    const detail = await getRunDetail(id);
    setRunDetail(detail);
    setLiveSteps(detail.steps);
    setLivePlan(detail.plan);
    setLiveStatus(detail.status);
    setLiveTotals(detail.totals);
    setLiveCases(detail.cases);
    setLiveActions(detail.proposedActions);
    return detail;
  }, []);

  useEffect(() => {
    if (cleanupStreamRef.current) {
      cleanupStreamRef.current();
      cleanupStreamRef.current = null;
    }
    setStreamConnected(false);

    if (!activeRunId) {
      setRunDetail(null);
      setLiveSteps([]);
      setLivePlan([]);
      setLiveStatus(null);
      setLiveTotals(null);
      setLiveCases([]);
      setLiveActions([]);
      return;
    }

    let cancelled = false;
    let pollInterval: number | null = null;

    const startPollingFallback = (id: string) => {
      if (pollInterval !== null) return;
      pollInterval = window.setInterval(() => {
        if (cancelled) return;
        syncRunDetail(id)
          .then((detail) => {
            if (detail.status !== "running") {
              if (pollInterval !== null) {
                window.clearInterval(pollInterval);
                pollInterval = null;
              }
              onRunStateChangedRef.current?.();
              void loadBatchesAndRunsRef.current();
            }
          })
          .catch(() => {});
      }, 2500);
    };

    const connect = async () => {
      setIsLoadingRun(true);
      setErrorBanner(null);
      try {
        const initial = await syncRunDetail(activeRunId);
        if (cancelled) return;
        setIsLoadingRun(false);

        if (initial.status === "running") {
          setStreamConnected(true);
          cleanupStreamRef.current = subscribeRunStream(activeRunId, {
            onStatus: (ev) => {
              if (cancelled) return;
              setLiveStatus(ev.status);
              if (Array.isArray(ev.plan) && ev.plan.length > 0) {
                setLivePlan(ev.plan);
              }
              if (ev.totals) {
                setLiveTotals(ev.totals);
              }
            },
            onStep: (step) => {
              if (cancelled) return;
              setLiveSteps((prev) => {
                if (prev.some((s) => s.id === step.id || s.seq === step.seq)) {
                  return prev;
                }
                return [...prev, step].sort((a, b) => a.seq - b.seq);
              });
              if (step.type === "plan") {
                const inp = asRecord(step.input);
                if (Array.isArray(inp.steps)) {
                  setLivePlan(
                    (inp.steps as Array<Partial<PlanStep>>).map((s, idx) => ({
                      id: String(s.id ?? `step-${idx + 1}`),
                      title: String(s.title ?? `Langkah ${idx + 1}`),
                      category: s.category ? String(s.category) : undefined,
                      status:
                        s.status === "done" ||
                        s.status === "in_progress" ||
                        s.status === "pending"
                          ? s.status
                          : idx === 0
                            ? "in_progress"
                            : "pending",
                    })),
                  );
                }
              } else if (
                step.type === "tool_result" &&
                step.name === "create_plan"
              ) {
                const out = asRecord(step.output);
                if (Array.isArray(out.steps)) {
                  setLivePlan(out.steps as PlanStep[]);
                }
              } else if (
                (step.type === "tool_result" &&
                  step.name === "record_finding") ||
                step.type === "approval_request"
              ) {
                void syncRunDetail(activeRunId).catch(() => {});
              }
            },
            onDone: () => {
              if (cancelled) return;
              setStreamConnected(false);
              syncRunDetail(activeRunId)
                .then(() => {
                  onRunStateChangedRef.current?.();
                  void loadBatchesAndRunsRef.current();
                })
                .catch(() => {});
            },
            onError: () => {
              if (cancelled) return;
              setStreamConnected(false);
              startPollingFallback(activeRunId);
            },
          });
        }
      } catch (err) {
        if (cancelled) return;
        setIsLoadingRun(false);
        setErrorBanner(
          err instanceof Error
            ? err.message
            : `Gagal memuat run '${activeRunId}'.`,
        );
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (cleanupStreamRef.current) {
        cleanupStreamRef.current();
        cleanupStreamRef.current = null;
      }
      if (pollInterval !== null) {
        window.clearInterval(pollInterval);
      }
    };
  }, [activeRunId, syncRunDetail]);

  useEffect(() => {
    if (!autoScroll || !traceScrollRef.current) return;
    traceScrollRef.current.scrollTop = traceScrollRef.current.scrollHeight;
  }, [liveSteps.length, autoScroll]);

  const handleStartRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) {
      setErrorBanner("Muat dataset di halaman Import terlebih dahulu.");
      return;
    }
    const trimmed = instruction.trim();
    if (trimmed.length < 3) {
      setErrorBanner("Instruksi minimal 3 karakter.");
      return;
    }

    setIsCreating(true);
    setErrorBanner(null);
    setRateLimitSeconds(0);
    try {
      const created = await createAuditRun({
        batchId: selectedBatchId,
        instruction: trimmed,
      });
      setLiveSteps([]);
      setLivePlan([]);
      setLiveCases([]);
      setLiveActions([]);
      setLiveStatus("running");
      setActiveRunId(created.id);
      onNavigate(`/runs/${created.id}`);
      void loadBatchesAndRuns();
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setErrorBanner(err.message);
        if (err.rateLimit?.retryAfterSeconds) {
          setRateLimitSeconds(err.rateLimit.retryAfterSeconds);
        }
      } else {
        setErrorBanner(
          err instanceof Error ? err.message : "Gagal memulai audit run.",
        );
      }
    } finally {
      setIsCreating(false);
    }
  };

  const llmTurnsCount = useMemo(() => {
    let turns = 0;
    let prevType: AgentStepRecord["type"] | null = null;
    for (const s of liveSteps) {
      if (s.type === "thought") {
        turns += 1;
      } else if (s.type === "final" && prevType !== "thought") {
        turns += 1;
      }
      prevType = s.type;
    }
    if (
      turns === 0 &&
      liveSteps.some((s) => s.type === "plan" || s.type === "tool_call")
    ) {
      return 1;
    }
    return turns;
  }, [liveSteps]);

  const toolCallsCount = useMemo(() => {
    if (
      liveTotals &&
      typeof liveTotals.toolCallsUsed === "number" &&
      liveTotals.toolCallsUsed > 0
    ) {
      return liveTotals.toolCallsUsed;
    }
    return liveSteps.filter((s) => s.type === "tool_call" || s.type === "plan")
      .length;
  }, [liveSteps, liveTotals]);

  const pendingActionsCount = useMemo(
    () => liveActions.filter((a) => a.status === "pending").length,
    [liveActions],
  );

  const derivedClaimableTotal = useMemo(() => {
    if (liveCases.length > 0) {
      return liveCases.reduce(
        (sum, c) => sum + (c.verdict === "write_off" ? 0 : c.lossAmount),
        0,
      );
    }
    return liveTotals?.totalLossDetected ?? 0;
  }, [liveTotals, liveCases]);

  const effectiveStatus = liveStatus ?? runDetail?.status ?? null;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--sp-line-strong)] pb-4">
        <div className="flex items-baseline gap-4 min-w-0">
          <h1 className="sp-anton text-4xl sm:text-5xl text-[var(--sp-ink)] uppercase">
            AUDIT RUN
          </h1>
          {effectiveStatus && (
            <span
              className={`font-mono text-[11px] px-2.5 py-0.5 border rounded-sm whitespace-nowrap ${runStatusBadgeClass(effectiveStatus)}`}
            >
              {formatRunStatusLabel(effectiveStatus)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {runs.length > 0 && (
            <select
              aria-label="Pilih riwayat run"
              value={activeRunId ?? ""}
              onChange={(e) => {
                const next = e.target.value;
                if (next) {
                  setActiveRunId(next);
                  onNavigate(`/runs/${next}`);
                }
              }}
              className="sp-input min-h-[38px] font-mono text-xs max-w-[200px]"
            >
              <option value="">Riwayat...</option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {formatRunStatusLabel(r.status)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="sp-btn-ghost min-h-[38px] px-3"
            aria-label="Segarkan run"
            onClick={() => {
              if (activeRunId) void syncRunDetail(activeRunId).catch(() => {});
              void loadBatchesAndRuns();
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Compact Command Bar */}
      <section className="sp-panel-strong p-3 sm:p-4 space-y-3">
        <CrosshairCorners />
        <form
          onSubmit={(e) => void handleStartRun(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center"
        >
          <select
            aria-label="Pilih batch import"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="sp-input lg:col-span-3 font-mono text-xs"
          >
            {batches.length === 0 && <option value="">Batch kosong</option>}
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.id} ({b.rowCount})
              </option>
            ))}
          </select>

          <input
            type="text"
            aria-label="Instruksi audit"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Instruksi audit..."
            className="sp-input lg:col-span-7 font-mono text-xs"
          />

          <button
            type="submit"
            disabled={isCreating || rateLimitSeconds > 0}
            className="sp-btn-lime lg:col-span-2 w-full"
          >
            {isCreating ? (
              <Loader2 className="w-4 h-4 sp-stream-spinner" aria-hidden="true" />
            ) : rateLimitSeconds > 0 ? (
              <Clock className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {rateLimitSeconds > 0
                ? `${rateLimitSeconds}s`
                : isCreating
                  ? "Mulai..."
                  : "Mulai"}
            </span>
          </button>
        </form>

        {(errorBanner || rateLimitSeconds > 0) && (
          <div
            role="alert"
            className="border border-[var(--sp-coral-line)] bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] px-3 py-2 text-xs font-mono flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {errorBanner ?? "Batas 10 run/jam tercapai."}
              </span>
            </span>
            {rateLimitSeconds > 0 && (
              <span className="tabular-nums font-semibold shrink-0">
                {rateLimitSeconds}s
              </span>
            )}
          </div>
        )}
      </section>

      {/* 3-Panel Console Workbench */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Plan Checklist + Segmented Meters */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sp-panel p-4 space-y-4">
            <h2 className="font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)] border-b border-[var(--sp-line)] pb-2">
              Guardrail Caps
            </h2>
            <SegmentedMeter
              label="Turn LLM"
              value={llmTurnsCount}
              max={25}
              segments={25}
            />
            <SegmentedMeter
              label="Tool Call"
              value={toolCallsCount}
              max={40}
              segments={20}
            />
          </div>

          <div className="sp-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--sp-line)] pb-2">
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
                Rencana
              </h2>
              <span className="font-mono text-[11px] text-[var(--sp-ink-2)] tabular-nums">
                {livePlan.filter((p) => p.status === "done").length}/{livePlan.length}
              </span>
            </div>

            {livePlan.length === 0 ? (
              <p className="font-mono text-xs text-[var(--sp-ink-muted)]">
                Menunggu plan.
              </p>
            ) : (
              <ul className="space-y-2">
                {livePlan.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-start gap-2 text-xs leading-snug"
                  >
                    {step.status === "done" ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[var(--sp-ink)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : step.status === "in_progress" ? (
                      <Loader2
                        className="w-3.5 h-3.5 text-[var(--sp-ink)] shrink-0 mt-0.5 sp-stream-spinner"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={
                        step.status === "done"
                          ? "text-[var(--sp-ink-muted)] line-through"
                          : "text-[var(--sp-ink-2)]"
                      }
                    >
                      {step.category ? (
                        <span className="font-mono text-[var(--sp-ink)] mr-1.5">
                          {step.category}
                        </span>
                      ) : null}
                      {step.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* CENTER: Compact 1-Row Step Cards (collapsed JSON via <details>) */}
        <div className="lg:col-span-6 sp-ledger overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--sp-line)] flex items-center justify-between gap-2 bg-[var(--sp-card)]">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-2)]">
              <span
                className={`w-2 h-2 rounded-full ${
                  streamConnected ? "bg-[var(--sp-lime)]" : "bg-[var(--sp-ink-muted)]"
                }`}
                aria-hidden="true"
              />
              <span>Trace ({liveSteps.length})</span>
            </div>

            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              className="inline-flex items-center gap-1.5 font-mono text-[10px] px-2 py-1 border border-[var(--sp-line-strong)] bg-[var(--sp-elevated)] text-[var(--sp-ink-2)]"
            >
              {autoScroll ? (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Auto</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Jeda</span>
                </>
              )}
            </button>
          </div>

          <div
            ref={traceScrollRef}
            className="max-h-[540px] overflow-y-auto divide-y divide-[var(--sp-line)]"
          >
            {isLoadingRun && (
              <div className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
                Memuat trace...
              </div>
            )}

            {!isLoadingRun && liveSteps.length === 0 && (
              <div className="p-8 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
                Belum ada langkah. Klik Mulai.
              </div>
            )}

            {liveSteps.map((step) => (
              <details
                key={step.id}
                className="sp-trace-step group sp-row-hover"
              >
                <summary className="sp-summary px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer">
                  <span className="font-mono text-[10px] text-[var(--sp-ink-muted)] tabular-nums w-6 shrink-0">
                    #{step.seq}
                  </span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 border rounded-[2px] shrink-0 uppercase ${stepTagClass(step.type)}`}
                  >
                    {step.type === "approval_request" ? "hitl" : step.type}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--sp-ink)] truncate flex-1">
                    {summarizeStep(step)}
                  </span>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-[var(--sp-ink-muted)] shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-[var(--sp-line)] bg-[var(--sp-canvas)]">
                  <div className="font-mono text-[10px] text-[var(--sp-ink-muted)]">
                    {step.name} · {step.durationMs}ms
                  </div>
                  <pre className="p-2.5 bg-[var(--sp-card)] border border-[var(--sp-line)] text-[10px] font-mono text-[var(--sp-ink-2)] overflow-x-auto max-h-48">
                    {JSON.stringify({ input: step.input, output: step.output }, null, 2)}
                  </pre>
                </div>
              </details>
            ))}
          </div>
        </div>

        {/* RIGHT: Giant Claimable Numeral + Findings + Lime Approval CTA */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sp-panel-strong p-4 space-y-4">
            <CrosshairCorners />
            <div className="space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
                Potensi Klaim
              </p>
              <p className="sp-num-hero sp-digit-roll text-4xl text-[var(--sp-coral)]">
                {formatRupiah(derivedClaimableTotal)}
              </p>
              <p className="font-mono text-[11px] text-[var(--sp-ink-2)]">
                <CountUpInt value={liveCases.length} /> kasus ·{" "}
                <CountUpInt value={pendingActionsCount} /> pending
              </p>
            </div>

            <button
              type="button"
              className="sp-btn-lime w-full"
              onClick={() => onNavigate("/approvals")}
            >
              <span>Approval ({pendingActionsCount})</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="sp-panel overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--sp-line)] flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
              <span>Temuan</span>
              <span className="tabular-nums">{liveCases.length}</span>
            </div>

            {liveCases.length === 0 ? (
              <p className="p-4 font-mono text-xs text-[var(--sp-ink-muted)]">
                Belum ada kasus.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--sp-line)] max-h-[360px] overflow-y-auto">
                {liveCases.map((cs) => (
                  <li key={cs.id}>
                    <a
                      href={`/cases/${encodeURIComponent(cs.id)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/cases/${encodeURIComponent(cs.id)}`);
                      }}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 sp-row-hover no-underline"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 border rounded-[2px] ${categoryBadgeClass(cs.category)}`}
                          >
                            {cs.category}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--sp-ink)] truncate">
                            {cs.orderId}
                          </span>
                        </div>
                        <span
                          className={`inline-block font-mono text-[10px] px-1.5 py-0.5 border rounded-[2px] ${verdictBadgeClass(cs.verdict)}`}
                        >
                          {formatCaseVerdictLabel(cs.verdict)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-xs tabular-nums text-[var(--sp-coral)] font-semibold">
                          {formatRupiah(cs.lossAmount)}
                        </span>
                        <ExternalLink className="w-3 h-3 text-[var(--sp-ink-muted)]" aria-hidden="true" />
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
