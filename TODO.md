# TODO.md - Settleprofit (Tech League 2026)

> Terakhir diperbarui: **31 Desember 2026 (22.15 WIB)**  
> Repository: `https://github.com/SukaMCD/tech-league.git` (branch `main`, HEAD di `d6e6fd1` pasca merge `origin/main` `0d3c9ff`; perubahan UI redesign masih *uncommitted* di working tree)  
> Live Deployment Awal: `https://settleprofit.profit-leak-dispute-agent.workers.dev`  
> Target *Feature Freeze* internal: **2 Januari 2027** (2 hari lagi)  
> Batas *Code Freeze* & pengumpulan Preliminary: **6 Januari 2027, 23.59 WIB** (target submit siang hari)  
> Uptime *live deployment*: minimal sampai **19 Januari 2027, 23.59 WIB** (disarankan sampai 30 Januari 2027)

---

## Ringkasan Posisi Saat Ini (Pasca Redesign Full Dark Precision Console & Pull `0d3c9ff`)

- **Progress teknis keseluruhan:** **~90%**
  - **Backend (100% endpoint MVP aktif):** 21 endpoint Hono, 14 tabel D1, pre-screening L1-L4 hardened, Agentic AI Gemini+Groq (`10` read/analysis tools + `request_approval`), orchestrator + SSE, 4 eksekutor server-only (`pdf-lib`, dispute, refund, Telegram/Resend), HITL Approve/Modify/Reject re-plan, rate limit `POST /api/runs`.
  - **Frontend (100% halaman MVP selesai dibangun dengan desain Full Dark Precision Console):**
    - Tipografi **`Anton`** (judul & angka raksasa) + **`Geist`** (UI ringkas) + **`Geist Mono`** (`tabular-nums` Rupiah, ID, kode `L1..L4`).
    - Palet gelap obsidian (`#0a0b0b` / `#111212` / ledger `#171817`) dengan **2 aksen saja**: Electric Lime (`#d4f01e` fill khusus teks `#111111`, kontras `14.64:1`) + Coral-Vermilion (`#ff706b` / `#fb3e39`); Emerald & pelangi 4 warna `L1..L4` dihapus.
    - Teks UI ekstrem minim (`~10-27` kata chrome per layar), navigasi ganda **Top Notch** (`SETTLEPROFIT`, titik API, menu `...`) + **Bottom Floating Pill** (5 ikon utama, label aktif saja), `ConsolePrimitives.tsx` (`CrosshairCorners`, `CountUpInt`, `SegmentedMeter`), pure CSS motion (`@property` count-up, `scroll-timeline` wordmark, `prefers-reduced-motion`), `public/favicon.svg`, dan `DashboardPage` lazy-loaded.
    - Seluruh 8 halaman MVP aktif: `LandingPage`, `DashboardPage`, `ImportDataPage`, `AuditRunPage`, `ApprovalInboxPage`, `CaseDetailPage`, `SandboxSellerCenterPage`, `AuditLogPage`.
  - **Status Git terbaru:** `origin/main` di `0d3c9ff` sudah mengabaikan & meng-untrack `.codegraph/`. Merge lokal ada di `d6e6fd1` (catatan: commit `68a06b5` hanya merekam penghapusan `.codegraph/`, jadi **seluruh file UI redesign + `ROADMAP.md` + `TODO.md` masih uncommitted** dan siap di-commit & push).
  - **Infra & Deploy:** D1 remote APAC tim sudah dibuat & dimigrasi, live deploy awal aktif; **Worker secrets (`GEMINI_API_KEY`, dll.) & `.dev.vars` lokal masih placeholder/kosong** (butuh diisi sebelum uji live LLM & redeploy produksi).
  - **Testing & Verifikasi:** Unit test Phase 1-2 ([`tests/phase1-2.test.ts`](./tests/phase1-2.test.ts)) lolos **7/7 pass**, `npm run typecheck` exit `0`, `npm run build` exit `0` (0 chunk warning: main `350.89 kB`, Dashboard `406.71 kB`, CSS `32.49 kB`, worker `2,022.21 kB`), static anti-slop scan `0` hits, dan verifikasi headless Chrome CDP di `1366x768`, `768x1024`, `375x812` dengan `0` console error & `0` overflow.

### Matriks Status Per Fase (`docs/ROADMAP.md`)

| Fase | Ruang Lingkup | Status | Commit Utama |
|---|---|---|---|
| **Fase 1** | Skema D1 14 tabel, migrasi, seed 12 SKU/rule/100 order/12 retur + `ground_truth.json`, demo API | **Selesai** | `dfd5026`, `cf24523` |
| **Fase 2** | Upload CSV hardened + `db.batch()`, pre-screening L1-L4 akurat + `calculations.ts`, Sandbox API | **Selesai** | `7bc0011`, `cf24523` |
| **Fase 3** | Klien LLM Gemini+Groq, 11 tools, orchestrator loop (cap 25/40), `/api/runs` + SSE | **Selesai** | `4daf856` |
| **Fase 4** | UI Full Dark Precision Console: Landing, Dashboard, Import Data, Audit Run (3 panel + SSE), Detail Kasus | **Selesai** (perlu commit & uji live LLM key) | lokal (uncommitted) |
| **Fase 5** | Backend HITL + 4 eksekutor + PDF + dashboard/audit API + UI Approval Inbox | **Selesai** (perlu commit & uji live LLM re-plan) | `45de91d` + lokal |
| **Fase 6** | Sandbox Seller Center UI, Audit Log UI, rate limit `POST /api/runs`, deploy Cloudflare + D1 APAC | **Kode & Deploy Awal Selesai, Sisa Secrets & Redeploy** | `fa1d6f9`, `d1a8492`, `0d3c9ff` |
| **Freeze & Uji** | Feature freeze 2 Jan, test agentic/HITL, 10x konsistensi, Excel vs Settleprofit | **Sebagian (Phase 1-2 unit test 7/7 pass)** | `cf24523` |
| **Deliverables** | Proposal Teknis, Screenshot, Poster `1080x1350`, Video 1-take, Surat Orisinalitas, Submit | **Belum** | - |

### Matriks Status Fitur MVP (`F-01` s.d. `F-17`)

- **Full-stack selesai dibangun (17/17):** `F-01` s.d. `F-17` seluruhnya sudah memiliki backend + UI Full Dark Precision Console terhubung.
- **Perlu verifikasi akhir dengan API key live (`.dev.vars` & Worker secrets):** Streaming LLM live (`F-06..F-08`), Re-plan LLM pasca Reject (`F-12`), grafik non-nol & `CaseDetailPage` dari run agen nyata (`F-13`, `F-16`), serta pengiriman notifikasi eksternal nyata Telegram/Resend (`F-14`).

---

## Bagian A: Status Setup Perangkat & Environment Lokal (Windows / PowerShell)

### 1. Prasyarat Software
- [x] **Git** terpasang (`git version 2.48.1.windows.1`).
- [x] **Node.js >= 22.19.0** terpasang: sudah di-update dari `v22.17.0` ke **`v22.24.0`** (`npm 10.9.9`) via `winget upgrade OpenJS.NodeJS.22`.
- [x] **Browser modern** terpasang (Google Chrome `159.0.8154.113`).
- [x] **Editor** terpasang (VS Code, Cursor, dan Antigravity; ekstensi VS Code `ms-vscode.vscode-typescript-next` & `esbenp.prettier-vscode` ada).

### 2. Clone & Install Dependensi
- [x] Repo di-clone ke `c:\laragon\www\Lomba\SettleProfit`, `node_modules/` lengkap (`189` entry top-level, `npm ls --depth=0` exit `0`).
- [x] `npm audit` sudah dicek (`6` vulnerability: `4` moderate, `2` high, `0` critical; jangan jalankan `npm audit fix --force` tanpa uji kompatibilitas).

### 3. Environment Lokal (`.dev.vars`)
- [x] File `.dev.vars` sudah tersedia di root project dan diabaikan oleh Git (`.gitignore:5:.dev.vars`).
- [ ] **Isi API key asli di `.dev.vars`** (dibutuhkan untuk uji live AI & notifikasi lokal; saat ini `GEMINI_API_KEY` masih `PLACEHOLDER`, lainnya masih `EMPTY`):

| Variabel | Wajib? | Default | Status Lokal | Cara Mendapatkan |
|---|---|---|---|---|
| `GEMINI_API_KEY` | **Ya (untuk live AI)** | - | `PLACEHOLDER` | Google AI Studio (`aistudio.google.com`) -> *Get API key* |
| `GEMINI_MODEL` | Opsional | `gemini-2.5-flash` | `gemini-2.5-flash` | Biarkan default kecuali kuota/model berubah |
| `GROQ_API_KEY` | Sangat disarankan | *(kosong)* | `EMPTY` | Groq Console (`console.groq.com`) -> fallback otomatis saat Gemini `429`/`5xx` |
| `GROQ_MODEL` | Opsional | `llama-3.3-70b-versatile` | `llama-3.3-70b-versatile` | Biarkan default |
| `RESEND_API_KEY` | Opsional | *(kosong)* | `EMPTY` | `resend.com` -> API Keys (mode sandbox hanya kirim ke email pemilik akun) |
| `RESEND_FROM_EMAIL` | Opsional | `onboarding@resend.dev` | `onboarding@resend.dev` | Pakai domain terverifikasi jika kirim ke email bebas |
| `TELEGRAM_BOT_TOKEN` | Sangat disarankan | *(kosong)* | `EMPTY` | `@BotFather` -> `/newbot` (paling andal untuk live demo) |
| `TELEGRAM_CHAT_ID` | Sangat disarankan | *(kosong)* | `EMPTY` | Chat bot lalu cek `getUpdates` atau pakai `@userinfobot` |

### 4. Migrasi Database Cloudflare D1 Lokal
- [x] `npm run db:migrate:local` sukses (`0000_slippery_sunset_bain.sql`, exit `0`; re-verifikasi pada 31 Des: `No migrations to apply!`).
- [x] Verifikasi 14 tabel aplikasi di D1 lokal sukses (`stores`, `sku_master`, `fee_rules`, `courier_rules`, `import_batches`, `orders`, `returns`, `audit_runs`, `agent_steps`, `cases`, `proposed_actions`, `dispute_tickets`, `notifications`, `audit_logs`).

### 5. Dev Server, Build & Unit Test Lokal
- [x] Smoke test `npm run dev` (`http://localhost:5173/`), API dasar (`health`, `demo/login`, `imports/demo`, `candidates`), dan `npm run typecheck && npm run build` terverifikasi exit `0`.
- [x] Menjalankan unit test lokal (`tests/phase1-2.test.ts`, saat ini 7/7 pass):
```powershell
npx esbuild tests/phase1-2.test.ts --bundle --platform=node --format=esm --outfile="$env:TEMP\phase1-2.test.mjs"; if ($LASTEXITCODE -eq 0) { node --test "$env:TEMP\phase1-2.test.mjs" }
```

### 6. Akun Cloudflare & Deployment Tim
- [x] **Akun Cloudflare lokal:** Login Wrangler aktif (`mautidur34@gmail.com`, Account ID `2a99a046d10c878eef729cec604edb4b`; pernah membuat D1 pribadi `d1efb30a-5eac-4e5d-8ed8-562afc665f29`).
- [x] **Konfigurasi deployment resmi tim di `wrangler.jsonc` (`d1a8492`):**
  - Worker `name`: `"settleprofit"`
  - `account_id` tim: `"1c846a67b9d32cc3fe83f55187f94ea7"`
  - D1 remote APAC: `profit-leak-agent-db` (`9f6d8181-847c-4c22-9bf2-6f3da58f34f3`), migrasi 14 tabel sudah diterapkan
  - Live URL: `https://settleprofit.profit-leak-dispute-agent.workers.dev`
- [ ] **Pasang Worker secrets produksi** (oleh pemilik akun deployment tim `1c846a67b9d32cc3fe83f55187f94ea7` via `npx wrangler secret put`):
  - `GEMINI_API_KEY` (wajib)
  - `GROQ_API_KEY` (sangat disarankan)
  - `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` (sangat disarankan)
  - `RESEND_API_KEY` (opsional; tambah `GEMINI_MODEL`, `GROQ_MODEL`, `RESEND_FROM_EMAIL` bila non-default)

---

## Bagian B: To-Do List Pengembangan & Finalisasi (Urut Prioritas)

### 0. Kebersihan Repo & Utang Teknis Pasca-Merge
- [x] **Bug prescreening & rumus bersama (`cf24523`):** Label L2 fixed + guard low-value/rounding & L4 settlement negatif, `totalClaimableLoss` (`Rp504.846`) dipisah dari `totalEstimatedLoss` (`Rp729.846`), `referenceDate` aman Jan 2027, `dataWarnings`, rumus bersama `src/worker/services/calculations.ts`.
- [x] **Seed tanggal `RET-0008..0010` (`cf24523`):** Tanggal kronologis di `seed-data.ts` & `seed/returns_demo.csv` diperbaiki.
- [x] **Hardening `src/worker/routes/imports.ts` (`cf24523`):** Limit ukuran file (`413`), `Papa.parse` errors + `skipEmptyLines: "greedy"`, validasi ISO date/`YYYY-MM`/angka wajib/duplikasi ID setelah `.trim()`, `db.batch()`, dan `GROUP BY` di `GET /api/imports`.
- [x] **Penamaan & dokumen (`cf24523`):** `package.json` & `wrangler.jsonc` (`"settleprofit"`), `AGENTS.md` (`F-01..F-17`), `docs/PRD.md`, `Secure` cookie HTTPS di `demo.ts`.
- [x] **Bersihkan `.codegraph/` dari Git tracking (`0d3c9ff` pada `origin/main`, merged di `d6e6fd1`):** `.codegraph/` sudah masuk `.gitignore` dan dihapus dari tracking Git.
- [x] **Tambah `public/favicon.svg`:** Menghilangkan console 404 `/favicon.ico`.
- [ ] **Commit & push perubahan UI redesign Fase 4-5 + `ROADMAP.md` + `TODO.md` ke `origin/main`:** Commit `68a06b5` hanya merekam penghapusan `.codegraph/`, sehingga seluruh file UI baru & perubahan `index.html` / `src/client/*` / `src/shared/types.ts` / `public/favicon.svg` masih uncommitted di lokal.
- [ ] **Opsional - Tambah `app.onError` di `src/worker/index.ts`:** Mengembalikan JSON error terstruktur `500`/`HTTPException`.
- [ ] **Opsional - Hardening `src/worker/routes/sandbox.ts`:** Verifikasi `caseId` & `cases.returnId` sebelum insert/update dispute/retur, serta bungkus multi-table update dengan `db.batch()`.
- [ ] **Opsional - Bersihkan `.gitkeep` kosong:** Hapus file `.gitkeep` di folder yang sudah terisi (`src/client/lib/`, `src/client/pages/`, `src/worker/agent/`, `src/worker/routes/`, `src/worker/services/`).

---

### 1. Fase 3: Inti Agentic AI & Streaming - SELESAI (`4daf856`)
- [x] `src/shared/types.ts`: Kontrak Zod & TS lengkap untuk `audit_runs`, `agent_steps`, `cases`, `proposed_actions`, HITL, `notifications`, `audit_logs`, SSE, `CreateRunRequestSchema`, `PlanStepSchema`.
- [x] `src/worker/agent/llm-client.ts`: Primary Gemini (`@google/genai`, `gemini-2.5-flash`) + retry + fallback otomatis Groq (`llama-3.3-70b-versatile`).
- [x] `src/worker/agent/tools.ts`: 10 read/analysis tools + 1 pause tool (`request_approval`). Eksekutor terpisah penuh dari LLM.
- [x] `src/worker/agent/orchestrator.ts`: Loop agen dengan cap 25 steps / 40 tool calls, mitigasi prompt injection, verifikasi aritmetika server-side, simpan `agent_steps` & `audit_logs`.
- [x] `src/worker/routes/runs.ts`: `GET /api/runs`, `POST /api/runs` (dengan rate limit), `GET /api/runs/:id`, dan SSE `GET /api/runs/:id/stream`.

---

### 2. Fase 5 Backend: HITL, Re-plan & 4 Eksekutor - SELESAI (`45de91d`)
- [x] `src/worker/services/pdf-dossier.ts` & `src/worker/services/executors.ts`: 4 eksekutor server-only (`generateDisputeDossierPdf` via `pdf-lib`, `submitDisputeTicket`, `decideRefund`, `sendNotification` via Telegram/Resend).
- [x] `src/worker/routes/actions.ts`: `GET /api/actions` & `POST /api/actions/:id/decision` (Approve, Modify + diff `before_json`/`after_json`, Reject wajib alasan + re-plan nyata).
- [x] `src/worker/routes/cases.ts`: `GET /api/cases/:id` & `GET /api/cases/:id/pdf` (streaming PDF).
- [x] `src/worker/routes/dashboard.ts`: `GET /api/dashboard/summary` & `GET /api/audit-logs`.

---

### 3. Frontend UI Fase 4 & Fase 5-6 (Full Dark Precision Console) - SELESAI (Uncommitted di Lokal)

#### 3.1 Design System, Primitives, API Client & Navigasi (`index.html`, `index.css`, `ConsolePrimitives.tsx`, `api.ts`, `App.tsx`)
- [x] **Tipografi & Palet (`index.html`, `src/client/index.css`, `src/client/lib/badges.ts`):** `Anton` + `Geist` + `Geist Mono` (`tabular-nums`), Full Dark obsidian (`#0a0b0b`/`#111212`/`#171817`), 2 aksen (Electric Lime `#d4f01e` fill-only + `#111111` ink; Coral-Vermilion `#ff706b`/`#fb3e39`), WCAG 2.1 AA pass, pure CSS motion (`@property` count-up, `scroll-timeline` wordmark, `prefers-reduced-motion`).
- [x] **Signature Primitives (`src/client/components/ConsolePrimitives.tsx`):** `CrosshairCorners` (`+` di grid hairline), `CountUpInt` (`@property` counter), dan `SegmentedMeter` (meter bersegmen untuk cap 25 turn / 40 tool).
- [x] **API Client (`src/client/lib/api.ts` & `src/client/lib/format.ts`):** Seluruh wrapper endpoint Fase 2-5 + `subscribeRunStream` (`EventSource`) + label Indonesia akurat sesuai `prescreening.ts` & `ground_truth.json`.
- [x] **Dual Navigation (`src/client/App.tsx`):** Top Notch (status API kiri, wordmark `SETTLEPROFIT` tengah, menu `...` kanan: Beranda, Audit Log, Reset Data dengan focus trap, GitHub Repo) + Bottom Floating Pill (5 ikon: Dashboard, Import, Audit Run, Approval + badge pending live, Sandbox; mobile `375px` lebar penuh margin `12px`), full History API router 8 route, lazy-load `DashboardPage`.

#### 3.2 Halaman Landing (`src/client/pages/LandingPage.tsx`) - `F-01`
- [x] Prompt-first Audit Command box + 3 preset chips + CTA Electric Lime + strip data sintetis (`Rp 504.846`, `16` anomali, `100` order).
- [x] Submit otomatis `demoLogin()` + muat demo batch (jika kosong) -> navigasi ke `/runs?batchId=...&prompt=...` (tanpa auto-run agar kuota LLM aman).

#### 3.3 Halaman Dashboard (`src/client/pages/DashboardPage.tsx`) - `F-16`
- [x] Lazy-loaded via `React.lazy`, 4 KPI `Anton` count-up sejajar rapi, 2 grafik `recharts` dark console (bar `#676964` rasio `3.38:1` + highlight Coral-Vermilion + tooltip kontras `16.60:1`), tabel run terakhir -> `/runs/:id`.

#### 3.4 Halaman Import Data (`src/client/pages/ImportDataPage.tsx`) - `F-03`, `F-04`, `F-05`
- [x] Tombol **Muat Demo** 1 klik + form unggah 2 CSV (`orders`, `returns`, `period`) dengan tabel `rowErrors` inline + panduan kolom, selector batch, tabel kandidat pre-screening L1-L4 (`totalClaimableLoss` vs `totalEstimatedLoss`, `dataWarnings`, filter kode mono `L1..L4`, CTA `Audit Batch` -> `/runs?batchId=...`).

#### 3.5 Halaman Audit Run (`src/client/pages/AuditRunPage.tsx`) - `F-06`, `F-07`, `F-08`
- [x] Baca `?batchId=` & `?prompt=`, bar perintah ringkas + preset + handling `429`, 3-Panel Workbench: Plan Checklist + **Segmented Meters** (`Turn LLM` / `Tool Call`), kartu step ringkas 1 baris dengan JSON tertutup di `<details>` + ref-stabilized single `EventSource` SSE + surface error `Gagal: ...` pada step `final`, serta panel temuan & banner Approval Gate.

#### 3.6 Halaman Approval Inbox (`src/client/pages/ApprovalInboxPage.tsx`) - `F-09`, `F-10`, `F-11`, `F-12`, `F-14`
- [x] Angka `Anton` pending + tab status (`Pending`, `Selesai`, `Ditolak`, `Semua`), kartu HITL dark ledger (`action.editedPayload ?? action.payload`), modal pratinjau PDF dengan focus trap, tombol `Approve`, inline `Modify` (`submit_dispute`/`decide_refund`/`send_notification` `subject`+`message`), dan `Reject` wajib alasan (`>= 3` karakter).

#### 3.7 Halaman Detail Kasus (`src/client/pages/CaseDetailPage.tsx`) - `F-13`
- [x] Header loss `Anton` + tombol `Unduh PDF`, tabel Expected vs Actual (termasuk rincian per komponen L2 Admin/Service/Payment), panel SKU/Order/Return/AWB tracking, pratinjau PDF `<iframe>` kertas terang dalam bingkai gelap, dan 404 recovery via `ApiError`.

#### 3.8 Halaman Fase 6 Diselaraskan (`SandboxSellerCenterPage.tsx` `F-15`, `AuditLogPage.tsx` `F-17`)
- [x] Diselaraskan penuh ke Full Dark Precision Console + ledger inset + copy minimal + focus trap modal PDF, dengan seluruh filter, lookup AWB, dan diff `before_json`/`after_json` tetap utuh.

---

### 4. PRIORITAS #1 SEKARANG - Commit/Push, Secrets Produksi, Redeploy & Smoke Test Live (Target: 1 Jan 2027)
- [x] Rate limit `POST /api/runs` (`src/worker/services/rate-limit.ts`, sliding window 10 run/jam/IP via D1 + SHA-256).
- [x] Setup D1 remote APAC (`9f6d8181-847c-4c22-9bf2-6f3da58f34f3`) + migrasi remote + deploy awal live (`https://settleprofit.profit-leak-dispute-agent.workers.dev`) + update URL di `README.md`.
- [ ] **Commit & push redesign Fase 4-5 + `ROADMAP.md` + `TODO.md` ke `origin/main`:** Pastikan `git status` bersih dan seluruh tim sinkron.
- [ ] **Isi `.dev.vars` lokal & pasang Worker secrets di akun Cloudflare tim (`1c846a67b9d32cc3fe83f55187f94ea7`):** `GEMINI_API_KEY`, `GROQ_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, dan/atau `RESEND_API_KEY`.
- [ ] **Redeploy produksi setelah UI Fase 4-5 di-commit:** `npm run typecheck && npm run build && npm run deploy`.
- [ ] **Rapikan `README.md` minor:** Tambahkan alternatif perintah PowerShell (`Copy-Item .dev.vars.example .dev.vars`), dokumentasikan `npm run cf-typegen`, dan pastikan seluruh 9 bagian wajib README tetap utuh & selaras dengan UI final.
- [ ] **Smoke test produksi end-to-end (tanpa login Cloudflare, dari perangkat lain / mode incognito):**
  - Landing (kirim prompt) -> Audit Run (klik Jalankan, live trace SSE + plan checklist + segmented meters) -> Approval Inbox (pratinjau PDF + Modify + Approve -> cek nomor tiket & notif Telegram/Email) -> Reject + re-plan -> Approve usulan re-plan -> Case Detail (PDF inline + L2 breakdown) -> Sandbox Seller Center -> Dashboard (grafik Recharts non-nol) -> Audit Log -> Reset Data Demo (`< 5 detik`).

---

### 5. Testing, Validasi Akurasi & Eksperimen Komparatif (Target: 2 Jan 2027 - Feature Freeze)
- [x] **Unit test Phase 1-2 (`tests/phase1-2.test.ts`):** 7/7 pass mencakup validasi tanggal/periode, kronologi seed `RET-0008..0010`, 100% recall (16/16) & 0% FP pada `seed/ground_truth.json` (`Rp504.846` claimable, 3 trap aman), guard L2/L4, HTTPS cookie check, dan validasi ketat CSV schema.
- [ ] **Tambah automated test untuk Fase 3, 5, dan 6:**
  - Keamanan agen: verifikasi 4 eksekutor (`generateDisputeDossierPdf`, `submitDisputeTicket`, `decideRefund`, `sendNotification`) **tidak pernah** terdaftar di deklarasi tools LLM (`tools.ts`).
  - Verifikasi cap 25 steps / 40 tool calls & sanitasi delimiter prompt injection (`reason_text`).
  - Verifikasi `POST /api/actions/:id/decision`: Approve mengeksekusi, Modify mencatat diff `before_json`/`after_json` & hitung ulang server-side, Reject menolak tanpa `note` dan memicu re-plan saat ada `note`.
  - Verifikasi `GET /api/cases/:id/pdf` menghasilkan binary `%PDF-` valid dan `rate-limit.ts` memblokir pada request ke-11 (`429`).
- [ ] **Uji konsistensi agen live (10x run):** Pastikan prompt stabil, waktu sampai approval pertama `<= 60 detik`, trace tidak macet, dan fallback Groq (`llama-3.3-70b-versatile`) aktif saat Gemini disimulasikan gagal (`429`).
- [ ] **Uji komparatif manual Excel vs Settleprofit (2 Jan):** 1 anggota tim mengaudit 100 pesanan + 12 retur secara manual di Excel; catat durasi, jumlah anomali ditemukan, recall/FP, dan bandingkan dengan Settleprofit untuk Proposal Teknis.
- [ ] **Verifikasi akhir sebelum Feature Freeze:** `npm run typecheck` exit `0`, `npm run build` exit `0`, seluruh test pass, dan uji visual UI live dengan data run nyata di `1366x768` + mobile `375x812`.

---

### 6. Deliverables & Pengumpulan Kompetisi (Target: 2-6 Jan 2027)
- [ ] **Proposal Teknis (2-4 Jan):**
  - Masukkan data hasil uji `ground_truth.json` (recall/FP/total Rp504.846), hasil eksperimen komparatif Excel vs Settleprofit, dan kutipan referensi IEEE/kebijakan resmi marketplace (tanpa klaim wawancara).
  - Sertakan 3-6 tangkapan layar aplikasi berjalan (Landing, Dashboard grafik non-nol, Import & Pre-screening, Audit Run 3 panel live trace, Approval Inbox + PDF, Sandbox Seller Center / Audit Log).
- [ ] **Poster Karya (2-4 Jan):** Ukuran **`1080 x 1350 px`** + QR Code menuju `https://settleprofit.profit-leak-dispute-agent.workers.dev` (dan/atau video demo).
- [ ] **Video Demo Preliminary (4-5 Jan):**
  - **One-take**, durasi **90 detik - 3 menit**, resolusi minimal **720p**.
  - Ikuti storyboard `docs/PRD.md` bagian 13.1:
    - `0:00-0:15` Landing -> kirim prompt / masuk demo -> Dashboard / Import.
    - `0:15-0:30` Import -> Muat Dataset Demo (100 pesanan + 12 retur) -> kandidat L1-L4.
    - `0:30-1:15` Audit Run -> Plan Checklist + Segmented Meters + Live Trace (`calculate_billed_weight`, `calculate_expected_fees`, `inspect_return`).
    - `1:15-1:45` Approval Inbox -> buka klaim ongkir + PDF -> **Modify** nominal -> **Approve**.
    - `1:45-2:15` **Reject** usulan tolak refund (*"pelanggan VIP, terima saja"*) -> agen re-plan -> **Approve**.
    - `2:15-2:45` Sandbox Seller Center (tiket baru tampil) + notifikasi Telegram/Email masuk + Dashboard ter-update.
    - `2:45-3:00` Audit Log sebagai penutup.
- [ ] **Surat Pernyataan Orisinalitas (5 Jan):** Lengkapi & cantumkan deklarasi penggunaan AI sesuai aturan panitia.
- [ ] **Final Submit (5-6 Jan siang, jangan tunggu 23.59 WIB):** Cek format semua berkas, uji link live sekali lagi, lalu unggah di `league.gdgocipb.com`.
- [ ] **Pantau uptime & kuota AI:** Pastikan deployment aktif & kuota Gemini/Groq aman minimal sampai **19 Januari 2027, 23.59 WIB** (disarankan sampai 30 Januari 2027).

---

## Bagian C: Keputusan Tim yang Masih Terbuka (`docs/PRD.md` bagian 18)

Konfirmasi 3 hal ini bersama tim secepatnya (sebelum 1 Jan):
- [ ] Jalur notifikasi utama untuk demo & produksi: **Telegram**, **Email (Resend)**, atau **keduanya**? (Rekomendasi: Telegram utama + Resend opsional.)
- [ ] Pemilik akun **Cloudflare** tim sudah jelas (`1c846a67b9d32cc3fe83f55187f94ea7` / Fabian); konfirmasi siapa penyedia **Gemini API key** & **Groq API key** produksi (termasuk cadangan kuota selama penjurian sampai 19 Jan 2027).
- [ ] Siapa anggota tim yang menjadi PIC pengujian audit manual **Excel vs Settleprofit** pada **2 Januari 2027**?

---

## Ringkasan Urutan Eksekusi Tercepat (31 Des -> 6 Jan)

1. **Malam ini / 1 Jan (PRIORITAS #1):** Commit & push seluruh UI redesign Full Dark Precision Console + `ROADMAP.md` + `TODO.md` -> isi `.dev.vars` lokal & pasang Worker secrets di Cloudflare tim -> uji alur live LLM & Reject re-plan -> tambah automated test Fase 3/5/6 -> redeploy final.
2. **2 Jan (Feature Freeze):** Uji konsistensi agent 10x + fallback Groq, uji komparatif manual Excel vs Settleprofit, perbaiki bug akhir, pastikan `typecheck` & `build` exit `0`.
3. **2 - 4 Jan:** Ambil 3-6 screenshot aplikasi live (data run nyata), selesaikan Proposal Teknis, Poster (`1080x1350` + QR), dan finalisasi `README.md`.
4. **4 - 6 Jan siang:** Rekam video demo one-take (90 detik - 3 menit, min 720p), smoke test dari HP/laptop lain tanpa login, isi Surat Orisinalitas, dan submit di `league.gdgocipb.com`.
