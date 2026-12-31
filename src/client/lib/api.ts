import type {
  ActionDecisionRequest,
  ActionDecisionResponse,
  AgentStepRecord,
  AuditActor,
  AuditLogEntry,
  AuditRunDetail,
  AuditRunStatus,
  AuditRunSummary,
  AuditRunTotals,
  CandidatesResponse,
  CaseDetailResponse,
  Channel,
  CourierTrackingResponse,
  CreateRunRequest,
  CreateRunStreamResponse,
  CsvRowError,
  DashboardSummaryResponse,
  DemoLoginResponse,
  DemoResetResponse,
  DisputeTicketStatus,
  EnrichedProposedAction,
  HealthResponse,
  ImportBatchSummary,
  ImportCsvResponse,
  ImportDemoResponse,
  LeakageCategory,
  ProposedActionStatus,
  RateLimitInfo,
  ReturnStatus,
  RunStreamStatusEvent,
  SandboxDisputeTicket,
  SandboxReturnRecord,
} from "../../shared/types";

export class ApiError extends Error {
  public readonly rowErrors?: CsvRowError[];
  public readonly rateLimit?: RateLimitInfo;

  constructor(
    message: string,
    public readonly status: number,
    options?: {
      rowErrors?: CsvRowError[];
      rateLimit?: RateLimitInfo;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.rowErrors = options?.rowErrors;
    this.rateLimit = options?.rateLimit;
  }
}

interface ErrorJsonBody {
  error?: string;
  rowErrors?: CsvRowError[];
  rateLimit?: RateLimitInfo;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  if (!res.ok) {
    let message = `Permintaan gagal (HTTP ${res.status}).`;
    let rowErrors: CsvRowError[] | undefined;
    let rateLimit: RateLimitInfo | undefined;
    if (isJson) {
      const body = (await res.json().catch(() => null)) as ErrorJsonBody | null;
      if (body?.error) message = body.error;
      if (Array.isArray(body?.rowErrors)) rowErrors = body.rowErrors;
      if (body?.rateLimit) rateLimit = body.rateLimit;
    }
    throw new ApiError(message, res.status, { rowErrors, rateLimit });
  }

  return (await res.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/api/health");
}

export function demoLogin(): Promise<DemoLoginResponse> {
  return fetchJson<DemoLoginResponse>("/api/demo/login", { method: "POST" });
}

export function loadDemoDataset(): Promise<ImportDemoResponse> {
  return fetchJson<ImportDemoResponse>("/api/imports/demo", { method: "POST" });
}

export function resetDemoData(): Promise<DemoResetResponse> {
  return fetchJson<DemoResetResponse>("/api/demo/reset", { method: "POST" });
}

export function getImports(): Promise<{ batches: ImportBatchSummary[] }> {
  return fetchJson<{ batches: ImportBatchSummary[] }>("/api/imports");
}

export function uploadCsvBatch(
  ordersFile: File,
  returnsFile?: File | null,
  period?: string,
): Promise<ImportCsvResponse> {
  const formData = new FormData();
  formData.append("orders", ordersFile);
  if (returnsFile) {
    formData.append("returns", returnsFile);
  }
  if (period && period.trim().length > 0) {
    formData.append("period", period.trim());
  }
  return fetchJson<ImportCsvResponse>("/api/imports/csv", {
    method: "POST",
    body: formData,
  });
}

export function getBatchCandidates(
  batchId: string,
  params?: {
    category?: LeakageCategory | "";
    referenceDate?: string;
  },
): Promise<CandidatesResponse> {
  const query = new URLSearchParams();
  if (params?.category) query.set("category", params.category);
  if (params?.referenceDate) query.set("referenceDate", params.referenceDate);
  const qs = query.toString();
  return fetchJson<CandidatesResponse>(
    `/api/imports/${encodeURIComponent(batchId)}/candidates${qs ? `?${qs}` : ""}`,
  );
}

export function getRuns(): Promise<{ runs: AuditRunSummary[] }> {
  return fetchJson<{ runs: AuditRunSummary[] }>("/api/runs");
}

export function createAuditRun(
  payload: Omit<CreateRunRequest, "execute">,
): Promise<CreateRunStreamResponse> {
  return fetchJson<CreateRunStreamResponse>("/api/runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getRunDetail(runId: string): Promise<AuditRunDetail> {
  return fetchJson<AuditRunDetail>(
    `/api/runs/${encodeURIComponent(runId)}`,
  );
}

export interface RunStreamHandlers {
  onStatus?: (event: RunStreamStatusEvent) => void;
  onStep?: (step: AgentStepRecord) => void;
  onDone?: (event: {
    runId: string;
    status: AuditRunStatus;
    totals?: AuditRunTotals | null;
  }) => void;
  onError?: () => void;
}

export function subscribeRunStream(
  runId: string,
  handlers: RunStreamHandlers,
  referenceDate?: string,
): () => void {
  const qs = referenceDate
    ? `?referenceDate=${encodeURIComponent(referenceDate)}`
    : "";
  const url = `/api/runs/${encodeURIComponent(runId)}/stream${qs}`;
  const es = new EventSource(url);
  let closed = false;

  const close = () => {
    if (!closed) {
      closed = true;
      es.close();
    }
  };

  es.addEventListener("status", (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent<string>).data) as RunStreamStatusEvent;
      handlers.onStatus?.(data);
    } catch {
      // Ignore malformed SSE frame
    }
  });

  es.addEventListener("step", (ev) => {
    try {
      const step = JSON.parse((ev as MessageEvent<string>).data) as AgentStepRecord;
      handlers.onStep?.(step);
    } catch {
      // Ignore malformed SSE frame
    }
  });

  es.addEventListener("done", (ev) => {
    close();
    try {
      const data = JSON.parse((ev as MessageEvent<string>).data) as {
        runId: string;
        status: AuditRunStatus;
        totals?: AuditRunTotals | null;
      };
      handlers.onDone?.(data);
    } catch {
      handlers.onDone?.({ runId, status: "completed" });
    }
  });

  es.onerror = () => {
    if (!closed) {
      close();
      handlers.onError?.();
    }
  };

  return close;
}

export function getActions(params?: {
  status?: ProposedActionStatus | "";
  runId?: string;
}): Promise<{ actions: EnrichedProposedAction[]; pendingCount: number }> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.runId) query.set("runId", params.runId);
  const qs = query.toString();
  return fetchJson<{ actions: EnrichedProposedAction[]; pendingCount: number }>(
    `/api/actions${qs ? `?${qs}` : ""}`,
  );
}

export function submitActionDecision(
  actionId: string,
  payload: ActionDecisionRequest,
): Promise<ActionDecisionResponse> {
  return fetchJson<ActionDecisionResponse>(
    `/api/actions/${encodeURIComponent(actionId)}/decision`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function getCaseDetail(caseId: string): Promise<CaseDetailResponse> {
  return fetchJson<CaseDetailResponse>(
    `/api/cases/${encodeURIComponent(caseId)}`,
  );
}

export function getCasePdfUrl(caseId: string): string {
  return `/api/cases/${encodeURIComponent(caseId)}/pdf`;
}

export function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  return fetchJson<DashboardSummaryResponse>("/api/dashboard/summary");
}

export function getSandboxDisputes(params?: {
  channel?: Channel | "";
  status?: DisputeTicketStatus | "";
}): Promise<{ tickets: SandboxDisputeTicket[] }> {
  const query = new URLSearchParams();
  if (params?.channel) query.set("channel", params.channel);
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return fetchJson<{ tickets: SandboxDisputeTicket[] }>(
    `/api/sandbox/marketplace/disputes${qs ? `?${qs}` : ""}`,
  );
}

export function getSandboxReturns(params?: {
  channel?: Channel | "";
  status?: ReturnStatus | "";
}): Promise<{ returns: SandboxReturnRecord[] }> {
  const query = new URLSearchParams();
  if (params?.channel) query.set("channel", params.channel);
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return fetchJson<{ returns: SandboxReturnRecord[] }>(
    `/api/sandbox/marketplace/returns${qs ? `?${qs}` : ""}`,
  );
}

export function getCourierTracking(awb: string): Promise<CourierTrackingResponse> {
  return fetchJson<CourierTrackingResponse>(
    `/api/sandbox/courier/tracking/${encodeURIComponent(awb.trim())}`,
  );
}

export function getAuditLogs(params?: {
  actor?: AuditActor | "";
  refType?: string;
  search?: string;
  limit?: number;
}): Promise<{ logs: AuditLogEntry[]; total: number }> {
  const query = new URLSearchParams();
  if (params?.actor) query.set("actor", params.actor);
  if (params?.refType) query.set("refType", params.refType);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return fetchJson<{ logs: AuditLogEntry[]; total: number }>(
    `/api/audit-logs${qs ? `?${qs}` : ""}`,
  );
}
