import { Hono } from "hono";
import type { Env } from "./types";
import type { HealthResponse } from "../shared/types";
import { demoRoutes } from "./routes/demo";
import { importRoutes } from "./routes/imports";
import { sandboxRoutes } from "./routes/sandbox";
import { runRoutes } from "./routes/runs";
import { actionRoutes } from "./routes/actions";
import { caseRoutes } from "./routes/cases";
import { dashboardRoutes } from "./routes/dashboard";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => {
  const payload: HealthResponse = {
    status: "ok",
    runtime: "cloudflare-workers-hono",
    timestamp: new Date().toISOString(),
  };
  return c.json(payload);
});

app.route("/", demoRoutes);
app.route("/", importRoutes);
app.route("/", sandboxRoutes);
app.route("/", runRoutes);
app.route("/", actionRoutes);
app.route("/", caseRoutes);
app.route("/", dashboardRoutes);

app.notFound((c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "Endpoint tidak ditemukan." }, 404);
  }
  const url = new URL(c.req.url);
  url.pathname = "/";
  return c.env.ASSETS.fetch(new Request(url.toString(), c.req.raw));
});

export default app;
