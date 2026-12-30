---
description: Project-wide engineering, agentic safety, Cloudflare Workers, and competition compliance rules for Settleprofit (Tech League 2026).
---

# AGENTS.md - Settleprofit (Tech League 2026)

## 1. Project Context & Source of Truth
- **Product:** Settleprofit - *E-Commerce Profit Leak & Dispute Agent* for Tech League 2026 (Software Development, GDGoC IPB University).
- **Primary Spec:** Always check `docs/PRD.md` before designing schemas, endpoints, agent tools, or UI flows. Do not invent features outside the MVP scope in `docs/PRD.md` unless explicitly requested.
- **Deadline:** Code Freeze is **6 Januari 2027, 23.59 WIB**. Prioritize working, testable end-to-end MVP features (`F-01` to `F-17`, with core priority `F-01` to `F-14` per `docs/PRD.md`) over premature polish.

## 2. Architecture & Folder Boundaries
- `src/client/` — React 19 + Vite + Tailwind CSS v4 frontend. No direct DB or secret access.
- `src/worker/` — Cloudflare Workers + Hono backend, D1 Drizzle ORM (`db/`), API routes (`routes/`), Gemini agent orchestrator & tools (`agent/`), and pure-JS services (`services/`).
- `src/shared/` — Shared TypeScript interfaces, enums, and Zod schemas used by both client and worker.
- `migrations/` — Drizzle SQL migrations for Cloudflare D1. Never edit applied migrations manually; generate new ones via `npm run db:generate`.

## 3. Cloudflare Workers Runtime Rules
- **Web-standard / Edge-compatible libraries only.** Never install or import Node-heavy packages such as `puppeteer`, `playwright`, `fs`-based `pdfkit`, `sharp`, or full `langchain`.
- Use `pdf-lib` for PDF generation, `papaparse` for CSV parsing, `zod` for validation, `@google/genai` for Gemini, and native `fetch` for Resend/Telegram/Sandbox APIs.
- **Respect Workers limits (CPU & subrequests):**
  - Always run deterministic **pre-screening** (SQL/TypeScript) to filter candidate anomalies before invoking the LLM agent. Never loop LLM tool calls over 100 raw CSV rows one by one.
  - Keep PDF generation lightweight and deterministic.
- Never hardcode secrets or API keys. Read all secrets from `c.env` (`Env` in `src/worker/types.ts`), configured locally via `.dev.vars` (gitignored) and remotely via `wrangler secret put`.

## 4. Agentic AI & Human-in-the-Loop (HITL) Security Rules
These rules are **non-negotiable** for both product safety and competition judging:
1. **Strict Separation of LLM Tools vs. Executors:**
   - **LLM-callable tools** are restricted to planning, reading, analyzing, drafting (`create_plan`, `list_candidate_cases`, `get_order_detail`, `get_sku_master`, `calculate_billed_weight`, `calculate_expected_fees`, `inspect_return`, `get_courier_tracking`, `record_finding`, `draft_dispute`), and pausing for approval (`request_approval`).
   - **Executors** (`generateDisputeDossierPdf`, `submitDisputeTicket`, `decideRefund`, `sendNotification`) **MUST NEVER** be registered as LLM tools. They may ONLY run on the server inside `POST /api/actions/:id/decision` after an explicit human `approve` or `modify` decision.
2. **Server-Side Arithmetic:** Always compute or re-verify final Rupiah loss and claim amounts deterministically on the server from DB rows and rules. Never trust raw numbers generated in LLM prose.
3. **Genuine Re-planning on Reject:** When a user rejects a `proposed_action` (reason required), pass `{ status: "rejected", reason }` back to the agent loop so it adapts and proposes a revised action or marks the case as `write_off` / `manual_review`.
4. **Observable Execution Trace:** Persist every step (`plan`, `thought`, `tool_call`, `tool_result`, `approval_request`, `human_decision`, `execution`, `final`) in `agent_steps` and stream updates via SSE (`GET /api/runs/:id/stream`) so the UI shows live agent execution.
5. **Agent Guardrails:**
   - Enforce hard caps per run: max **25 steps** and max **40 tool calls**.
   - Validate all tool arguments and outputs with `zod`.
   - Wrap untrusted CSV text fields (e.g., `reason_text`) in explicit data delimiters in prompts to mitigate prompt injection.
   - Retry transient Gemini API failures up to 2× with backoff; surface clean error states (`status = "failed"`) in UI.
6. **Audit Trail:** Record every state-changing action by `agent`, `user`, or `system` in `audit_logs` (including `before_json` / `after_json` diffs on `modify`).

## 5. Competition Compliance & Data Privacy
- **100% Synthetic Data:** All orders, SKUs, AWBs, customer names, return reasons, and emails in seeds, demos, and tests must be synthetic/fictional. Never include real personal data.
- **No Unverified Official Claims:** Fee and courier rates in `fee_rules` and `courier_rules` are synthetic demo configurations—never label them in UI or docs as official Shopee/Tokopedia/TikTok rates.
- **Smoke-Test Ready:** Always preserve **1-Click Demo Login** (`POST /api/demo/login`), **Load Demo Dataset** (`POST /api/imports/demo`), and **Reset Demo Data** (`POST /api/demo/reset`) so judges can test repeatedly without setup friction.
- **Keep `README.md` Synced:** Whenever environment variables, demo credentials, or key features change, update the corresponding section of `README.md` (all 9 required sections must remain intact).

## 6. Coding & UI Conventions
- **TypeScript Strict Mode:** Avoid `any`. Share request/response contracts in `src/shared/types.ts`.
- **UI Language:** Use clear, natural **Indonesian** for user-facing UI labels, messages, and headings; standard technical terms (e.g., *settlement*, *tool call*, *approve*, *audit log*) may stay in English.
- **Responsive & Demo-Friendly UI:** Optimize layout for desktop `1366×768+` (for Zoom live demo & video recording) while keeping pages readable on mobile.
- **Verification Before Finishing:** After code changes, run `npm run typecheck` and `npm run build` and ensure both exit with code `0`.
