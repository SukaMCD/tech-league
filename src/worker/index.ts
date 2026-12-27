import { Hono } from "hono";
import type { Env } from "./types";
import type { HealthResponse } from "../shared/types";
import { demoRoutes } from "./routes/demo";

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

export default app;
