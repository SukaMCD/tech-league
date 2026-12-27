import { useEffect, useState } from "react";
import type { HealthResponse } from "../shared/types";

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json() as Promise<HealthResponse>)
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <h1 className="text-xl font-bold tracking-tight">
          Settleprofit - E-Commerce Profit Leak &amp; Dispute Agent
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Project initialized on Cloudflare Workers + Hono + D1 + React (Vite).
        </p>
        <div className="mt-4 text-xs font-mono bg-slate-100 rounded-lg p-3 text-slate-700">
          Worker API Status:{" "}
          {health ? `${health.status} (${health.runtime})` : "checking..."}
        </div>
      </div>
    </main>
  );
}
