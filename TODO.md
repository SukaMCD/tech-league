# TODO.md - Settleprofit (Tech League 2026)

> Terakhir diperbarui: **30 Desember 2026**  
> Repository: `https://github.com/SukaMCD/tech-league.git` (branch `main`, commit basis `e56a6d5`)  
> Target *Feature Freeze* internal: **2 Januari 2027**  
> Batas *Code Freeze* & pengumpulan Preliminary: **6 Januari 2027, 23.59 WIB** (target submit siang hari)  
> Uptime *live deployment*: minimal sampai **19 Januari 2027, 23.59 WIB** (disarankan sampai 30 Januari 2027)

---

## Ringkasan Posisi Saat Ini

- **Progress teknis keseluruhan:** ~70-75% (Backend Fase 1, 2, 3, 5, dan Fase 6 kode + deploy awal sudah selesai; sisa utama adalah UI Fase 4 + UI Approval Inbox Fase 5 + secrets + testing/deliverables).
- **Sudah selesai:**
  - Fase 1 (`dfd5026`): Skema D1 14 tabel (`src/worker/db/schema.ts`), migrasi `migrations/0000_slippery_sunset_bain.sql`, seed 12 SKU/rule/100 pesanan/12 retur + `seed/ground_truth.json`, endpoint demo login/reset/load.
  - Fase 2 (`7bc0011`) + perbaikan lokal Bagian B No. 0: Upload CSV hardened (`papaparse` + `zod` + `db.batch()`), *pre-screening* L1-L4 akurat (label L2 fixed, `totalClaimableLoss` dipisah, `referenceDate` aman untuk Jan 2027, rumus bersama `calculations.ts`), seed tanggal `RET-0008..0010` fixed, unit test `tests/phase1-2.test.ts` (7/7 pass).
  - Fase 3 (`4daf856`): Klien LLM Gemini+Groq (`llm-client.ts`), 10 read/analysis tools + `request_approval` (`tools.ts`), orchestrator loop (`orchestrator.ts`), dan `/api/runs` + SSE (`runs.ts`).
  - Fase 5 Backend (`45de91d`): 4 eksekutor server-only (`executors.ts`, `pdf-dossier.ts`), `/api/actions` + HITL decision + reject re-plan (`actions.ts`), `/api/cases/:id` + `/pdf` (`cases.ts`), `/api/dashboard/summary` & `/api/audit-logs` (`dashboard.ts`).
  - Fase 6 (`fa1d6f9`, `d1a8492`): Rate limit `POST /api/runs` (`rate-limit.ts`), App shell + `SandboxSellerCenterPage.tsx` + `AuditLogPage.tsx`, deploy Cloudflare Workers + D1 APAC (`https://settleprofit.profit-leak-dispute-agent.workers.dev`).
  - Validasi build pasca-merge: `npm run typecheck` (`0`), `npm run build` (`0`), unit test `tests/phase1-2.test.ts` (`7/7 pass`).
- **Belum selesai (kritis):**
  - Fase 4 UI: Halaman Landing, Dashboard, Import Data, Audit Run (3 panel + SSE), dan Detail Kasus.
  - Fase 5 UI: Halaman Approval Inbox (Approve / Modify / Reject + re-plan + pratinjau PDF).
  - Secrets & Deploy ulang: Pasang Worker secrets (`GEMINI_API_KEY`, `GROQ_API_KEY`, Telegram/Resend) + redeploy setelah UI Fase 4-5 masuk.
  - Testing lanjutan & Deliverables: Uji 10x agent konsistensi, Excel vs Settleprofit, Proposal, Poster, Video 1-take, Surat Orisinalitas.

---

## Bagian A: Panduan Setup Lengkap di Perangkat Lokal (Windows / PowerShell)

Ikuti langkah ini berurutan agar bisa langsung lanjut ngoding dan menjalankan proyek di laptopmu.

### 1. Prasyarat Software
- [x] **Git** terpasang (`git version 2.48.1.windows.1`).
- [x] **Node.js >= 22.19.0** terpasang: sudah di-update dari `v22.17.0` ke **`v22.24.0`** (`npm 10.9.9`) via `winget upgrade OpenJS.NodeJS.22`.
  - Cek versi: `node -v` dan `npm -v`
  - Jika nanti di perangkat lain masih `< 22.19.0`, install Node 22 LTS terbaru dari nodejs.org atau via `nvm` / `fnm` / `winget`.
- [x] **Browser modern** (Google Chrome `159.0.8154.113`).
- [x] **Editor** (VS Code, Cursor, dan Antigravity terpasang; ekstensi VS Code `ms-vscode.vscode-typescript-next` & `esbenp.prettier-vscode` ada).

### 2. Clone & Install Dependensi
Jika belum di-clone di perangkat lain (di workspace `c:\laragon\www\Lomba\SettleProfit` ini sudah selesai):
```powershell
git clone https://github.com/SukaMCD/tech-league.git SettleProfit
cd SettleProfit
npm ci
```
- [x] Pastikan `node_modules/` sudah ada (`EXISTS=True`, 189 entry top-level, `npm ls --depth=0` exit `0`; ada 2 paket extraneous: `@emnapi/runtime@1.11.3`, `@img/sharp-wasm32@0.35.5`).
- [x] Opsional cek audit keamanan dependensi: `npm audit` sudah dicek (6 vulnerability: 4 moderate, 2 high, 0 critical; jangan jalankan `npm audit fix --force` tanpa cek kompatibilitas dulu).

### 3. Siapkan File Environment Lokal (`.dev.vars`)
Jangan pernah commit `.dev.vars` ke Git (sudah ada di `.gitignore`).
```powershell
Copy-Item .dev.vars.example .dev.vars
```
- [x] File `.dev.vars` sudah tersedia di root project dan diabaikan oleh Git (`.gitignore:4:.dev.vars`).
- [ ] Isi variabel berikut di `.dev.vars` sesuai kunci API yang kamu punya (saat ini `GEMINI_API_KEY` masih placeholder, `GROQ_API_KEY`/`RESEND_API_KEY`/`TELEGRAM_*` masih kosong):

| Variabel | Wajib? | Default | Cara Mendapatkan |
|---|---|---|---|
| `GEMINI_API_KEY` | **Ya** | - | Google AI Studio (aistudio.google.com) -> *Get API key* |
| `GEMINI_MODEL` | Opsional | `gemini-2.5-flash` | Biarkan default kecuali kuota/model berubah |
| `GROQ_API_KEY` | Sangat disarankan | *(kosong)* | Groq Console (console.groq.com) -> API Keys (untuk fallback otomatis jika Gemini kena 429/5xx) |
| `GROQ_MODEL` | Opsional | `llama-3.3-70b-versatile` | Biarkan default |
| `RESEND_API_KEY` | Opsional (pilih salah satu notif) | *(kosong)* | resend.com -> API Keys (catatan: mode sandbox `onboarding@resend.dev` biasanya hanya kirim ke email pemilik akun) |
| `RESEND_FROM_EMAIL` | Opsional | `onboarding@resend.dev` | Gunakan domain terverifikasi jika ingin kirim ke email bebas |
| `TELEGRAM_BOT_TOKEN` | Sangat disarankan | *(kosong)* | Chat `@BotFather` di Telegram -> `/newbot` -> salin token |
| `TELEGRAM_CHAT_ID` | Sangat disarankan | *(kosong)* | Kirim pesan ke bot, lalu cek `https://api.telegram.org/bot<TOKEN>/getUpdates` atau pakai `@userinfobot` |

> **Tip lomba:** Telegram lebih andal untuk demo live dibanding Resend (tidak rawan masuk spam dan tidak butuh verifikasi domain).

### 4. Migrasi Database Cloudflare D1 Lokal
Pastikan tabel lokal dibuat di `.wrangler/state/` sebelum menjalankan server:
```powershell
npm run db:migrate:local
```
- [x] Jalankan perintah di atas dan pastikan migrasi `0000_slippery_sunset_bain.sql` sukses tanpa error (`32 commands executed successfully`, exit `0`).
- [x] Verifikasi tabel lokal (opsional):
```powershell
npx wrangler d1 execute DB --local --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```
- [x] Harus muncul **14 tabel aplikasi** (`stores`, `sku_master`, `fee_rules`, `courier_rules`, `import_batches`, `orders`, `returns`, `audit_runs`, `agent_steps`, `cases`, `proposed_actions`, `dispute_tickets`, `notifications`, `audit_logs`), terverifikasi (+ 2 tabel sistem: `d1_migrations`, `sqlite_sequence`).

### 5. Jalankan Server Dev & Smoke Test Awal
```powershell
npm run dev
```
- [x] Buka URL lokal yang tampil di terminal (`http://localhost:5173/`, title `Settleprofit - E-Commerce Profit Leak & Dispute Agent`).
- [x] Pastikan kartu status menampilkan status `ok` dari `GET /api/health` (terverifikasi: `"Worker API Status: ok (cloudflare-workers-hono)"`; catatan minor: 1 console 404 untuk `/favicon.ico`).
- [x] Uji endpoint yang sudah ada via PowerShell:
```powershell
Invoke-RestMethod http://localhost:5173/api/health
Invoke-RestMethod -Method Post http://localhost:5173/api/demo/login
$batch = Invoke-RestMethod -Method Post http://localhost:5173/api/imports/demo
Invoke-RestMethod "http://localhost:5173/api/imports/$($batch.batchId)/candidates"
```
  (Hasil: `health=ok`, `demo/login=authenticated` + `seededMasterData=true`, `imports/demo=100 order/12 retur` (`batch_demo_af2259ab`), `candidates=16` / `totalEstimatedLoss=729846`.)
- [x] Cek hasil `typecheck` dan `build` sebelum setiap commit:
```powershell
npm run typecheck; if ($LASTEXITCODE -eq 0) { npm run build }
```
  (Hasil: `FINAL_EXIT=0`, worker bundle `445.37 kB`, client JS `224.70 kB` gzip `69.94 kB`.)

### 6. Setup Akun Cloudflare (Dibutuhkan Sebelum Fase 6 / Deploy)
- [x] Pastikan sudah punya akun Cloudflare (terverifikasi dari screenshot dashboard & `wrangler whoami`: `Mautidur34@gmail.com's Account`, Free Plan cukup untuk awal; siapkan opsi Workers Paid US$5/bulan jika kena limit CPU 10 ms / 50 subrequest).
- [x] Login CLI Wrangler (terverifikasi: `mautidur34@gmail.com`, Account ID `2a99a046d10c878eef729cec604edb4b`):
```powershell
npx wrangler login
```
- [x] Buat database D1 remote (`profit-leak-agent-db`, UUID `d1efb30a-5eac-4e5d-8ed8-562afc665f29`, `num_tables: 0`):
```powershell
npx wrangler d1 create profit-leak-agent-db
```
- [x] Salin `database_id` yang keluar ke `wrangler.jsonc` menggantikan `"REPLACE_WITH_YOUR_D1_DATABASE_ID"` (sudah diperbaiki ke binding `DB` tunggal tanpa `"remote": true`; terverifikasi lewat `wrangler d1 migrations list DB --remote`).
- [x] Terapkan migrasi remote (`0000_slippery_sunset_bain.sql` sukses, 32 commands in 3.58ms):
```powershell
npm run db:migrate:remote
```
- [ ] Set seluruh secret produksi (nilai tidak disimpan di repo; menunggu pengisian API key asli karena `.dev.vars` masih placeholder/kosong):
```powershell
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put RESEND_API_KEY
```
  (Tambahkan `GEMINI_MODEL`, `GROQ_MODEL`, `RESEND_FROM_EMAIL` jika memakai nilai non-default.)

### 7. Catatan Perintah Database & Tipe (Saat Mengubah Schema)
- Jika nanti mengubah `src/worker/db/schema.ts`, **jangan edit** file SQL lama yang sudah di-apply. Jalankan:
  - `npm run db:generate` (buat file migrasi baru)
  - `npm run db:migrate:local`
  - `npm run db:migrate:remote` (saat deploy)
- Jika mengubah binding di `wrangler.jsonc`, jalankan `npm run cf-typegen` untuk memperbarui tipe Cloudflare.

---

## Bagian B: To-Do List Pengembangan (Prioritas Berurutan)

### 0. Perbaikan Bug & Utang Teknis Fase 1-2 (Cepat, Kerjakan Dulu atau Paralel)
- [x] **Bug label L2 di `src/worker/services/prescreening.ts`:** Pisahkan deteksi *duplicate platform fee* dari *fee overcharge* (`admin_fee_overcharge`, `payment_fee_overcharge`, `multi_fee_overcharge`) karena saat ini GT-L2-1, GT-L2-3, GT-L2-4 salah label jadi `duplicate_platform_fee`.
- [x] **Pisahkan total loss vs claimable loss di `prescreening.ts`:** Jangan gabungkan nilai retur pending L3c (`Rp225.000`) ke angka *claimable loss* (`Rp504.846` vs total `Rp729.846`), atau sediakan dua field terpisah.
- [x] **Hapus hardcode `referenceDate = "2026-12-27"` di `prescreening.ts`:** Gunakan tanggal aktual (atau fallback parameter dari batch/request) dan tangani tanggal malformed secara eksplisit (jangan diam-diam `diffDays = 0`).
- [x] **Cek fallback retur tanpa order di `prescreening.ts`:** Jangan diam-diam fallback ke `channel = "shopee"` dan `sku = "UNKNOWN"`; tandai anomali data/error yang jelas.
- [x] **Bug tanggal seed di `src/worker/db/seed-data.ts` & `seed/returns_demo.csv`:** Perbaiki `RET-0008`, `RET-0009`, `RET-0010` yang saat ini memiliki `refunded_at` (`2026-12-14`) dan `warehouse_received_at` (`2026-12-16`) lebih awal dari `request_date` (`2026-12-16..20`).
- [x] **Duplikasi rumus di `seed-data.ts`:** Reuse helper kalkulasi berat & fee dari satu sumber bersama agar tidak drift dengan `prescreening.ts`.
- [x] **Hardening `src/worker/routes/imports.ts`:**
  - Tambah batas ukuran file upload sebelum memanggil `.text()`.
  - Tangani `parsedOrders.errors` dan `parsedReturns.errors` (saat ini diabaikan).
  - Validasi format ISO date / `YYYY-MM` dan deteksi duplikasi `order_id` / `return_id` di dalam file.
  - Ganti insert loop sekuensial (`await db.insert(...)`) dengan `db.batch()` supaya hemat round-trip D1 (limit subrequest Workers).
  - Ganti `GET /api/imports` agar tidak memuat seluruh tabel `returns` ke RAM (pakai SQL `GROUP BY`).
- [ ] **Isolasi batch & validasi di `src/worker/routes/sandbox.ts`** *(saat merge memakai versi `origin/main` temanmu; opsional diperketat lagi setelah UI selesai)*:
  - Scope query `returns/:id/decision` dan `tracking/:awb` berdasarkan `batchId`/`storeId` (jangan `orderBy(desc(id)).limit(1)` global).
  - Di `POST /api/sandbox/marketplace/disputes`, verifikasi `caseId` benar-benar ada sebelum insert/update (hindari error FK 500 atau orphan row).
- [ ] **Global error handling & auth demo** *(saat merge memakai `index.ts` & `App.tsx` versi `origin/main` temanmu; flag `Secure` HTTPS di `demo.ts` tetap aktif)*:
  - Tambahkan `app.onError` di `src/worker/index.ts` agar semua error mengembalikan JSON terstruktur rapi.
  - Verifikasi cookie `demo_store_id` (opsional soft-auth agar tidak menghambat smoke test tanpa login).
- [x] **Rapikan penamaan/dokumen lama:**
  - Sinkronkan `name` di `package.json` dan `wrangler.jsonc` (`"settleprofit"`).
  - Sinkronkan `AGENTS.md` (`F-01..F-17`, prioritas inti `F-01..F-14`).
  - Perbaiki kontradiksi di `docs/PRD.md` baris 429 (hapus klaim wawancara, selaraskan dengan baris 31).
  - Ubah placeholder `Pemilik (isi nama)` di `docs/PRD.md` bagian 15 menjadi `Peran`.

---

### 1. Fase 3: Inti Agentic AI & Streaming - Selesai (`4daf856`)
- [x] **Lengkapi kontrak di `src/shared/types.ts`:** Schema Zod & tipe TS untuk `audit_runs`, `agent_steps`, `cases`, `proposed_actions`, HITL, `notifications`, `audit_logs`, payload SSE, dan `POST /api/runs`.
- [x] **Klien LLM multi-provider (`src/worker/agent/llm-client.ts`):** Primary Gemini (`gemini-2.5-flash`) + retry + fallback otomatis Groq (`llama-3.3-70b-versatile`).
- [x] **Definisi LLM Tools (`src/worker/agent/tools.ts`):** 10 read/analysis tools + 1 pause tool `request_approval` (4 eksekutor terpisah dari LLM).
- [x] **Agent Orchestrator Loop (`src/worker/agent/orchestrator.ts`):** Cap 25 steps / 40 tool calls, mitigasi prompt injection, hitung ulang server-side, simpan `agent_steps` & `audit_logs`.
- [x] **Routes Run & SSE (`src/worker/routes/runs.ts`):** `POST /api/runs`, `GET /api/runs/:id`, dan SSE `GET /api/runs/:id/stream`.

---

### 2. Fase 5 Backend: HITL, Reject + Re-plan & 4 Eksekutor - Selesai (`45de91d`)
- [x] **4 Eksekutor Server-Only (`src/worker/services/executors.ts`, `src/worker/services/pdf-dossier.ts`):** `generateDisputeDossierPdf` (`pdf-lib`), `submitDisputeTicket`, `decideRefund`, `sendNotification` (Telegram/Resend).
- [x] **Routes Actions & HITL (`src/worker/routes/actions.ts`):** `GET /api/actions` & `POST /api/actions/:id/decision` (Approve, Modify + diff, Reject + re-plan nyata).
- [x] **Routes Cases & PDF (`src/worker/routes/cases.ts`):** `GET /api/cases/:id` & `GET /api/cases/:id/pdf`.
- [x] **Routes Dashboard & Audit Log (`src/worker/routes/dashboard.ts`):** `GET /api/dashboard/summary` & `GET /api/audit-logs`.

---

### 3. Fase 4 & 5-6 Frontend UI (`src/client/`) (Target: 31 Des 2026 - 2 Jan 2027 - PRIORITAS #1 SEKARANG)
> **Standar UI & Aksesibilitas:** Bahasa Indonesia alami (istilah teknis seperti *settlement*, *tool call*, *approve*, *audit log* boleh Inggris), nyaman di desktop **`1366x768+`** dan terbaca di mobile, kontras teks/background **>= 4.5:1 (WCAG 2.1 AA)**, transisi interaktif dengan `cubic-bezier` custom + fallback `prefers-reduced-motion`, tipografi dan palet intentional (hindari tampilan template generik).

- [x] **Design system & layout shell awal (`src/client/index.css`, `src/client/App.tsx`, `src/client/lib/api.ts`, `src/client/lib/format.ts`):** Shell navigasi, tombol Reset Data Demo, client API wrapper & formatter dasar sudah dibuat di `fa1d6f9` (perlu ditambah API wrapper Fase 4-5 & badge pending approval live).
- [ ] **Halaman Landing (`F-01`):**
  - Penjelasan singkat masalah profit leak multi-marketplace.
  - Tombol utama **Coba Demo (1 Klik)** -> `POST /api/demo/login` -> masuk Dashboard.
- [ ] **Halaman Dashboard (`F-16`):**
  - Kartu metrik: Total Kebocoran, Sudah Diklaim, Pending Approval, Estimasi Recovery.
  - Grafik `recharts` per kategori (L1-L4) & per channel (Shopee/Tokopedia/TikTok).
  - Daftar audit run terakhir.
- [ ] **Halaman Import Data (`F-03`, `F-04`, `F-05`):**
  - Form unggah 2 CSV (`orders_settlement`, `returns`) dengan validasi & tampilan error per baris.
  - Tombol **Muat Dataset Demo** (1 klik = 100 pesanan + 12 retur).
  - Pratinjau baris & tabel kandidat hasil *pre-screening* L1-L4 (target `< 2 detik`).
- [ ] **Halaman Audit Run (`F-06`, `F-07`, `F-08`):**
  - Input instruksi bebas + pilihan batch + tombol Jalankan Audit.
  - Layout 3 panel untuk demo zoom:
    - Kiri: *Plan Checklist* (sub-task dari `create_plan` tercentang otomatis).
    - Tengah: *Live Agent Execution Trace* via SSE (`plan`, `thought`, `tool_call`, `tool_result`, `approval_request`, `human_decision`, `execution`, `final`).
    - Kanan: ringkasan temuan berjalan + link cepat ke Approval Inbox.
- [ ] **Halaman Approval Inbox (`F-09`, `F-10`, `F-11`, `F-12`):**
  - Daftar kartu aksi `pending` berisi: jenis aksi, nominal (Rp), kasus terkait, bukti perhitungan, tautan pratinjau PDF, alasan agen, `risk_level`, dan dampak bila disetujui.
  - Tombol **Approve** -> tampilkan nomor tiket & status notifikasi setelah eksekusi.
  - Mode **Modify** -> form edit nominal/alasan/kasus sebelum eksekusi.
  - Mode **Reject** -> textarea alasan **wajib** -> trigger re-plan & tampilkan indikator/tautan ke trace baru.
- [ ] **Halaman Detail Kasus (`F-13`):**
  - Tabel perbandingan *expected vs actual*, data SKU master, riwayat tracking kurir, data retur & bukti pembeli.
  - Pratinjau inline + tombol unduh PDF dossier (`GET /api/cases/:id/pdf`).
- [x] **Halaman Sandbox Seller Center (`F-15`):** `src/client/pages/SandboxSellerCenterPage.tsx` selesai di `fa1d6f9`.
- [x] **Halaman Audit Log (`F-17`):** `src/client/pages/AuditLogPage.tsx` selesai di `fa1d6f9`.

> **Rencana Pangkas Jika Waktu Mepet (sesuai `PRD.md`):** Prioritaskan **`F-01` s.d. `F-14`**. (`F-15` dan `F-17` sudah selesai!)

---

### 4. Fase 6: Keamanan, Rate Limit & Production Deploy - Hampir Selesai (`fa1d6f9`, `d1a8492`)
- [x] **Rate limit pada `POST /api/runs`:** Sliding window 10 run/jam/IP di `src/worker/services/rate-limit.ts`.
- [x] **Setup D1 remote & deploy awal Cloudflare Workers:** D1 APAC `profit-leak-agent-db` (`9f6d8181-847c-4c22-9bf2-6f3da58f34f3`) + live URL `https://settleprofit.profit-leak-dispute-agent.workers.dev`.
- [x] **Update URL live di `README.md`:** Sudah diisi di `d1a8492` (opsional rapikan instruksi PowerShell & `npm run cf-typegen`).
- [ ] **Pasang Worker secrets & redeploy final:** `GEMINI_API_KEY`, `GROQ_API_KEY`, Telegram/Resend via `wrangler secret put` + `npm run deploy` setelah UI Fase 4-5 selesai.
- [ ] **Uji smoke test produksi:** Buka URL live dari perangkat lain / mode incognito tanpa login Cloudflare, jalankan full flow (Coba Demo -> Muat Dataset -> Audit Run -> Modify & Approve -> Reject & Re-plan -> Cek PDF & Telegram/Email -> Reset Data Demo).

---

### 5. Testing & Validasi Akurasi (Target: 2 Jan 2027 - Feature Freeze)
- [ ] **Minimal test runner / automated check:** Tambahkan pengujian ringan (misal `vitest` atau skrip assert Node) untuk fungsi kritis:
  - Perhitungan berat volumetrik/ongkir (`L1`), fee (`L2`), retur (`L3`), settlement (`L4`).
  - Akurasi *pre-screening* terhadap `seed/ground_truth.json` (target **Recall >= 90%**, **False Positive <= 10%**, total klaim **Rp504.846** pada 16 anomali, 3 trap tidak salah klaim).
  - Jaminan keamanan: eksekutor tidak muncul di daftar tools LLM; reject memicu re-plan; nominal akhir selalu dihitung ulang server.
- [ ] **Uji konsistensi agen (10x run):** Pastikan prompt stabil, trace tidak macet, fallback Groq bekerja saat Gemini disimulasikan gagal (`429`), dan waktu sampai approval pertama `<= 60 detik`.
- [ ] **Uji komparatif manual Excel vs Settleprofit:** Catat waktu & akurasi audit manual 100 pesanan + 12 retur oleh anggota tim untuk bahan Proposal Teknis.
- [ ] **Uji `npm run typecheck` dan `npm run build`:** Wajib exit `0` sebelum *feature freeze*.

---

### 6. Deliverables & Pengumpulan Kompetisi (Target: 2-6 Jan 2027)
- [ ] **Proposal Teknis (2-4 Jan):**
  - Masukkan hasil uji *ground truth* (recall/FP), perbandingan waktu Excel vs Settleprofit, kutipan referensi IEEE/data publik resmi (bukan klaim wawancara tanpa bukti).
  - Masukkan 3-6 tangkapan layar aplikasi berjalan.
- [ ] **Poster Karya (2-4 Jan):** Ukuran `1080 x 1350 px` + QR Code ke URL live deployment / video demo.
- [ ] **Video Demo Preliminary (4-5 Jan):**
  - *One-take*, durasi **90 detik - 3 menit**, resolusi min. **720p**.
  - Alur sesuai `PRD.md` bagian 13.1: Landing -> Coba Demo -> Muat Dataset Demo -> Audit Run (live trace) -> Approval Inbox (Modify + Approve + PDF) -> Reject + Re-plan -> Sandbox Seller Center + Notif -> Dashboard -> Audit Log.
- [ ] **Surat Pernyataan Orisinalitas (5 Jan):** Isi & sertakan deklarasi penggunaan AI sesuai aturan panitia.
- [ ] **Final Submit (5-6 Jan siang, jangan tunggu 23.59 WIB):**
  - Cek format seluruh berkas, pastikan URL live aktif, lalu unggah di `league.gdgocipb.com`.
- [ ] **Pantau uptime live deployment:** Pastikan tetap menyala sampai minimal **19 Januari 2027, 23.59 WIB** (rekomendasi sampai 30 Januari 2027).

---

## Bagian C: Keputusan Tim yang Masih Terbuka (`docs/PRD.md` bagian 18)

Konfirmasi 3 hal ini bersama tim sebelum mulai coding Fase 5-6:
- [ ] Jalur notifikasi utama: **Telegram**, **Email (Resend)**, atau **keduanya**?
- [ ] Siapa pemilik akun **Cloudflare**, **Gemini API key**, dan **Groq API key** untuk deployment final?
- [ ] Siapa anggota tim yang melakukan uji audit manual **Excel vs Settleprofit** pada **2 Januari 2027**?

---

## Ringkasan Urutan Eksekusi Tercepat (Hari Ini -> Submit)

1. **Hari ini - 31 Des:** Bangun UI **Fase 4** (Landing, Dashboard, Import Data, Audit Run 3 panel + SSE, Detail Kasus) & UI **Approval Inbox** (Fase 5).
2. **1 Jan:** Pasang Worker secrets (`GEMINI_API_KEY`, `GROQ_API_KEY`, Telegram/Resend), commit/push perubahan, dan redeploy live Cloudflare.
3. **2 Jan (Feature Freeze):** Uji konsistensi agent 10x, uji akurasi `ground_truth.json`, uji komparatif manual Excel vs Settleprofit, dan perbaikan bug akhir.
4. **2 - 4 Jan:** Ambil 3-6 screenshot aplikasi berjalan, finalisasi Proposal Teknis, Poster (1080x1350 + QR), dan `README.md`.
5. **4 - 6 Jan siang:** Rekam video demo one-take (90 detik - 3 menit, min 720p), smoke test dari HP/laptop lain, isi Surat Orisinalitas, submit di `league.gdgocipb.com`.
