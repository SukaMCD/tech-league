# Settleprofit - E-Commerce Profit Leak & Dispute Agent

> **Tech League 2026 - Cabang Software Development (GDGoC IPB University)**  
> **Tema:** *"Agentic Era: Human-AI Collaboration in the Digital Economy"*  
> **Tim:** Ijin Tampil (SMK Budi Luhur, Kota Tangerang)

---

## 1. Project Header

**Settleprofit** adalah aplikasi web berbasis agen AI untuk pemilik toko daring multi-*marketplace* (Shopee, Tokopedia, TikTok Shop) yang mengaudit laporan *settlement* dan retur secara otomatis, mendeteksi kebocoran profit pada empat kategori utama (`L1`–`L4`), menyusun paket bukti banding (PDF), serta mengeksekusi klaim dan keputusan *refund* di bawah kendali penuh manusia (*Human-in-the-Loop*).

- **Live Deployment:** https://settleprofit.profit-leak-dispute-agent.workers.dev
- **Repositori Publik:** https://github.com/SukaMCD/tech-league
- **Dokumen Spesifikasi:** [docs/PRD.md](./docs/PRD.md)

> **Catatan Data & Kepatuhan:** Seluruh pesanan, SKU, nomor resi, nama toko, email, serta tarif potongan biaya (`fee_rules`) dan ongkir (`courier_rules`) pada aplikasi ini adalah **100% data sintetis/dummy** untuk keperluan demonstrasi kompetisi dan bukan merupakan tarif resmi marketplace maupun ekspedisi mana pun.

---

## 2. Key Features

1. **Impor Data Terpadu & Dataset Demo (1 Klik):** Mendukung unggah dua berkas CSV terpadu (`orders_settlement.csv` dan `returns.csv`) sekaligus tombol **Muat Dataset Demo** berisi 100 pesanan sintetis dan 12 retur (termasuk 16 anomali terukur dan 3 kasus jebakan untuk uji *false positive*).
2. **Pre-Screening Deterministik (`L1`–`L4`):** Menyaring kandidat kebocoran secara cepat dan deterministik di server/D1 sebelum memanggil LLM:
   - **L1:** Selisih berat tagih kurir vs berat aktual/volumetrik SKU.
   - **L2:** Potongan biaya platform berlebih atau terpotong ganda.
   - **L3:** Retur bermasalah (barang tidak kembali ke gudang, klaim rusak tanpa bukti/barang kondisi `GOOD`, atau pengajuan *pending* mencurigakan).
   - **L4:** Pesanan selesai tanpa pencairan *settlement* atau nominal cair kurang tanpa penjelas.
3. **Agen AI Otonom & Live Execution Trace:** Agen Gemini (`gemini-2.5-flash`) memecah instruksi pengguna menjadi *sub-tasks* (`create_plan`), melakukan *tool calling* ke basis data & *Sandbox Courier API*, serta mengalirkan setiap langkah secara *real-time* via *Server-Sent Events* (SSE).
4. **Human-in-the-Loop (Approval Inbox & Re-Planning):** Pemisahan keras antara *read/analysis tools* milik LLM dan *executors* milik server. Sebelum aksi berisiko dijalankan, agen berhenti di `request_approval`. Pemilik toko dapat memilih **Approve**, **Modify** (edit nominal/alasan disertai *diff* audit), atau **Reject** (wajib alasan) yang memicu agen melakukan **re-planning** secara adaptif.
5. **Eksekutor Terverifikasi, PDF Bukti, Sandbox Seller Center & Audit Log:** Setelah disetujui, server menghasilkan **PDF Paket Bukti Banding** (`pdf-lib`), mengirim tiket resmi ke **Sandbox Seller Center**, mengirim notifikasi eksternal (Telegram/Resend), serta mencatat seluruh kejadian pada **Audit Log**.

---

## 3. Tech Stack

| Layer | Teknologi / Pustaka | Versi | Lisensi |
|---|---|---|---|
| **Frontend** | React, Vite, Tailwind CSS | `19.1.0`, `6.3.5`, `4.1.0` | MIT |
| **Visualisasi & Ikon** | Recharts, Lucide React | `2.15.3`, `0.511.0` | MIT / ISC |
| **Backend & Edge Runtime** | Cloudflare Workers (Wrangler), Hono | `4.14.0`, `4.7.0` | Apache-2.0 / MIT |
| **Database & ORM** | Cloudflare D1 (SQLite), Drizzle ORM, Drizzle Kit | `0.41.0`, `0.30.6` | Apache-2.0 |
| **AI Agent Layer** | Google Gemini API (`@google/genai`, `gemini-2.5-flash`) + Groq Fallback (`llama-3.3-70b-versatile` via REST) | `1.0.0` / HTTP API | Apache-2.0 |
| **Validasi, CSV & PDF** | Zod, PapaParse, pdf-lib | `3.24.2`, `5.5.2`, `1.17.1` | MIT |
| **Notifikasi Eksternal** | Telegram Bot API / Resend HTTP API | HTTP API | - |

---

## 4. System Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`
- **Cloudflare Wrangler CLI** (sudah terpasang via `devDependencies`)
- **Google Gemini API Key** (dari Google AI Studio)
- *(Opsional)* Token Bot Telegram (`TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`) atau API Key Resend (`RESEND_API_KEY`) untuk notifikasi eksternal nyata

---

## 5. Environment Variables

Salin `.dev.vars.example` menjadi `.dev.vars` untuk pengembangan lokal (berkas `.dev.vars` otomatis diabaikan oleh `.gitignore`). Untuk *production* di Cloudflare Workers, atur via `npx wrangler secret put <NAMA_VARIABLE>`.

| Variable | Wajib | Deskripsi |
|---|---|---|
| `GEMINI_API_KEY` | Ya | API key Google Gemini untuk penalaran & *function calling* agen (primary) |
| `GEMINI_MODEL` | Tidak | Nama model Gemini (default: `gemini-2.5-flash`) |
| `GROQ_API_KEY` | Tidak | API key Groq sebagai *fallback* otomatis bila Gemini kena *rate limit* (`429`) / error `5xx` |
| `GROQ_MODEL` | Tidak | Nama model Groq fallback (default: `llama-3.3-70b-versatile`) |
| `TELEGRAM_BOT_TOKEN` | Tidak | Token bot Telegram untuk mengirim notifikasi tiket klaim nyata |
| `TELEGRAM_CHAT_ID` | Tidak | Chat ID tujuan notifikasi Telegram |
| `RESEND_API_KEY` | Tidak | API key Resend untuk pengiriman email tiket banding |
| `RESEND_FROM_EMAIL` | Tidak | Alamat pengirim email Resend (default: `onboarding@resend.dev`) |
| `RUN_RATE_LIMIT_MAX` | Tidak | Batas maksimal audit run per IP per jendela waktu (default: `10`) |
| `RUN_RATE_LIMIT_WINDOW_SEC` | Tidak | Durasi jendela *rate limit* dalam detik (default: `3600`) |

---

## 6. Getting Started

```bash
# 1. Clone repositori
git clone https://github.com/SukaMCD/tech-league.git
cd tech-league

# 2. Install dependensi
npm install

# 3. Siapkan variabel lingkungan lokal
cp .dev.vars.example .dev.vars
# Buka .dev.vars dan isi GEMINI_API_KEY

# 4. Terapkan migrasi Cloudflare D1 lokal (14 tabel)
npm run db:migrate:local

# 5. Jalankan server pengembangan (React + Cloudflare Workers + D1 lokal)
npm run dev
```

Perintah verifikasi dan *deployment*:

```bash
npm run typecheck         # Cek TypeScript strict (client, worker, shared)
npm run build             # Build bundle client + Worker
npm run db:migrate:remote # Terapkan migrasi ke D1 remote
npm run deploy            # Build & deploy ke Cloudflare Workers
```

---

## 7. Usage Example

### Alur Penggunaan di Web App
1. Buka halaman utama, lalu klik **Coba Demo (1 Klik)** untuk masuk ke toko demo tanpa perlu registrasi.
2. Masuk ke halaman **Import Data**, lalu klik **Muat Dataset Demo** (atau unggah berkas `seed/orders_settlement_demo.csv` dan `seed/returns_demo.csv`). Sistem langsung menjalankan *pre-screening* kandidat `L1`–`L4`.
3. Buka halaman **Audit Run**, pilih *batch* data, masukkan instruksi (misal: *"Audit settlement Desember semua channel, ajukan klaim kebocoran di atas Rp5.000, dan cek retur pending"*), lalu klik **Mulai Audit**.
4. Pantau **Live Agent Execution Trace** hingga agen berhenti pada status *Menunggu Persetujuan*.
5. Buka **Approval Inbox** untuk memeriksa bukti perhitungan dan pratinjau PDF, lalu pilih:
   - **Approve** untuk mengeksekusi tiket banding / keputusan refund.
   - **Modify** untuk menyesuaikan nominal/alasan sebelum eksekusi.
   - **Reject** (disertai alasan) agar agen menyusun rencana ulang (*re-plan*).
6. Periksa hasil tiket masuk di **Sandbox Seller Center**, unduh PDF bukti banding, dan tinjau kronologi di **Audit Log**.

### Contoh Cek Cepat Endpoint Lokal
```bash
curl http://localhost:5173/api/health
curl -X POST http://localhost:5173/api/demo/login
curl -X POST http://localhost:5173/api/imports/demo
```

---

## 8. Demo Credentials

Aplikasi dirancang agar dapat diuji secara mandiri (*smoke test*) **tanpa hambatan otorisasi**:

- **URL Aplikasi Berjalan:** https://settleprofit.profit-leak-dispute-agent.workers.dev
- **Cara Masuk:** Klik tombol **Coba Demo (1 Klik)** di halaman awal (tidak membutuhkan email/password manual).
- **Profil Toko Demo Sintetis:**
  - Store ID: `store-demo-01`
  - Nama Toko: `GlowNusa Beauty Official (Demo)`
  - Email Sintetis: `rina.demo@glownusa.example`
- **Reset Data Demo:** Tersedia tombol **Reset Data Demo** (`POST /api/demo/reset`) untuk mengembalikan seluruh basis data ke kondisi awal secara bersih kapan saja.

---

## 9. License & Acknowledgments

### Lisensi
Proyek ini dilisensikan di bawah **MIT License**. Lihat berkas [LICENSE](./LICENSE) untuk rincian lengkap.

### Tim Pengembang (Tim Ijin Tampil, SMK Budi Luhur, Kota Tangerang)
- Fabian Rizky Pratama
- Benedictus Abigail Triwiyatno
- Zabdan Harjati Purnomo
- Muhammad Zahir Siraj

### Pustaka Pihak Ketiga
Terima kasih kepada ekosistem *open-source*: React, Vite, Tailwind CSS, Hono, Cloudflare Workers & D1, Drizzle ORM, Google GenAI SDK (`@google/genai`), Zod, PapaParse, `pdf-lib`, Recharts, dan Lucide Icons.

### Deklarasi Penggunaan Alat Bantu AI
Sesuai ketentuan orisinalitas Tech League 2026:
1. Aplikasi ini mengintegrasikan **Google Gemini API (`gemini-2.5-flash`)** sebagai mesin penalaran utama serta **Groq API (`llama-3.3-70b-versatile`)** sebagai *fallback* otomatis pada fitur agen AI.
2. Selama proses pengembangan, tim memanfaatkan alat bantu AI (seperti Gemini dan Claude) untuk keperluan *brainstorming*, penyusunan dokumentasi teknis, *debugging*, serta *refactoring* kode dengan pengawasan, verifikasi, dan penguasaan penuh dari seluruh anggota tim.
