import { and, asc, eq, gte } from "drizzle-orm";
import type { RateLimitInfo } from "../../shared/types";
import type { Env } from "../types";
import type { AppDb } from "../db/seed-service";
import { auditLogs } from "../db/schema";

export const DEFAULT_RUN_RATE_LIMIT_MAX = 10;
export const DEFAULT_RUN_RATE_LIMIT_WINDOW_SEC = 3600;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get("CF-Connecting-IP")?.trim();
  if (cfIp) return cfIp;

  const xff = headers.get("X-Forwarded-For");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = headers.get("X-Real-IP")?.trim();
  if (realIp) return realIp;

  return "local-dev";
}

export async function hashClientIp(ip: string): Promise<string> {
  const encoded = new TextEncoder().encode(`settleprofit:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 8; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export interface RateLimitCheckResult extends RateLimitInfo {
  allowed: boolean;
  used: number;
}

export async function checkRunRateLimit(
  db: AppDb,
  env: Env,
  clientIpHash: string,
): Promise<RateLimitCheckResult> {
  const limit = parsePositiveInt(
    env.RUN_RATE_LIMIT_MAX,
    DEFAULT_RUN_RATE_LIMIT_MAX,
  );
  const windowSec = parsePositiveInt(
    env.RUN_RATE_LIMIT_WINDOW_SEC,
    DEFAULT_RUN_RATE_LIMIT_WINDOW_SEC,
  );

  const nowMs = Date.now();
  const windowStartMs = nowMs - windowSec * 1000;
  const windowStartIso = new Date(windowStartMs).toISOString();

  const rows = await db
    .select({
      afterJson: auditLogs.afterJson,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.event, "audit_run_started"),
        gte(auditLogs.createdAt, windowStartIso),
      ),
    )
    .orderBy(asc(auditLogs.createdAt));

  const matchingTimestamps: number[] = [];
  for (const row of rows) {
    let matches = false;
    if (row.afterJson) {
      try {
        const parsed = JSON.parse(row.afterJson) as { clientIpHash?: string };
        if (parsed.clientIpHash) {
          matches = parsed.clientIpHash === clientIpHash;
        } else {
          matches = true;
        }
      } catch {
        matches = false;
      }
    }
    if (matches) {
      const ts = Date.parse(row.createdAt);
      if (!Number.isNaN(ts)) {
        matchingTimestamps.push(ts);
      }
    }
  }

  const used = matchingTimestamps.length;
  const allowed = used < limit;
  const remaining = Math.max(0, limit - used);
  const oldestMs = matchingTimestamps[0] ?? nowMs;
  const resetAtMs = allowed ? nowMs + windowSec * 1000 : oldestMs + windowSec * 1000;
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

  return {
    allowed,
    used,
    limit,
    remaining,
    resetAt: new Date(resetAtMs).toISOString(),
    retryAfterSeconds,
  };
}
