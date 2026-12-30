import type {
  AuditActor,
  AuditLogEntry,
  Channel,
  CourierTrackingResponse,
  DemoLoginResponse,
  DemoResetResponse,
  DisputeTicketStatus,
  HealthResponse,
  ImportDemoResponse,
  ReturnStatus,
  SandboxDisputeTicket,
  SandboxReturnRecord,
} from "../../shared/types";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  if (!res.ok) {
    let message = `Permintaan gagal (HTTP ${res.status}).`;
    if (isJson) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (body?.error) message = body.error;
    }
    throw new ApiError(message, res.status);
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
