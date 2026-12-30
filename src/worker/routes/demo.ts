import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import type { Env } from "../types";
import type {
  DemoLoginResponse,
  DemoResetResponse,
  ImportDemoResponse,
} from "../../shared/types";
import { getDb } from "../db";
import {
  ensureMasterDataSeeded,
  loadDemoBatch,
  resetDemoDatabase,
  writeAuditLog,
} from "../db/seed-service";
import { DEMO_STORE } from "../db/seed-data";

export function isHttpsRequest(url: string, forwardedProto?: string): boolean {
  try {
    if (new URL(url).protocol === "https:") {
      return true;
    }
  } catch {
    // fall through to forwarded header check
  }
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  return false;
}

export const demoRoutes = new Hono<{ Bindings: Env }>();

demoRoutes.post("/api/demo/login", async (c) => {
  const db = getDb(c.env.DB);
  const seededMasterData = await ensureMasterDataSeeded(db);

  setCookie(c, "demo_store_id", DEMO_STORE.id, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttpsRequest(c.req.url, c.req.header("x-forwarded-proto")),
    maxAge: 60 * 60 * 24 * 7,
  });

  await writeAuditLog(db, {
    actor: "user",
    event: "demo_login",
    refType: "store",
    refId: DEMO_STORE.id,
    after: { seededMasterData },
  });

  const payload: DemoLoginResponse = {
    authenticated: true,
    store: DEMO_STORE,
    seededMasterData,
  };
  return c.json(payload);
});

demoRoutes.post("/api/demo/reset", async (c) => {
  const db = getDb(c.env.DB);
  const result = await resetDemoDatabase(db);

  const payload: DemoResetResponse = {
    reset: true,
    store: result.store,
    counts: result.counts,
  };
  return c.json(payload);
});

demoRoutes.post("/api/imports/demo", async (c) => {
  const db = getDb(c.env.DB);
  const result = await loadDemoBatch(db, DEMO_STORE.id);

  const payload: ImportDemoResponse = result;
  return c.json(payload, 201);
});
