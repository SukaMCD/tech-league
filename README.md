# E-Commerce Profit Leak & Dispute Agent

> Tech League 2026 — Software Development Competition (GDGoC IPB University)  
> Tema: *"Agentic Era: Human-AI Collaboration in the Digital Economy"*

## 1. Project Header
*TODO: Lengkapi deskripsi singkat produk, link live deployment, dan ringkasan masalah yang diselesaikan.*

## 2. Key Features
- *TODO: Daftar 3–5 fitur utama (CSV Ingestion, Multi-Step AI Audit Agent, Live Execution Trace, Human-in-the-Loop Approval Gate & Re-planning, PDF Dispute Dossier & External Dispatch).*

## 3. Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts
- **Backend & Edge Runtime:** Cloudflare Workers, Hono
- **Database & ORM:** Cloudflare D1 (SQLite), Drizzle ORM
- **AI Agent Layer:** Google Gemini (`@google/genai`) with structured tool calling
- **Utilities & External Actions:** `papaparse`, `pdf-lib`, Resend API / Telegram Bot API

## 4. System Prerequisites
- Node.js >= 20
- npm >= 10
- Cloudflare account & Wrangler CLI (untuk deploy ke Cloudflare Workers & D1)
- Google Gemini API Key

## 5. Environment Variables
Salin `.dev.vars.example` menjadi `.dev.vars` lalu isi nilai berikut:

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | API key Google Gemini untuk penalaran & *tool calling* agen |
| `GEMINI_MODEL` | No | Default: `gemini-2.5-flash` |
| `RESEND_API_KEY` | No | API key Resend untuk pengiriman email tiket banding nyata |
| `RESEND_FROM_EMAIL` | No | Alamat pengirim email Resend |
| `TELEGRAM_BOT_TOKEN` | No | Token bot Telegram untuk notifikasi webhook tiket banding |
| `TELEGRAM_CHAT_ID` | No | Chat ID tujuan notifikasi Telegram |

## 6. Getting Started
```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

## 7. Usage Example
*TODO: Tambahkan panduan langkah demi langkah cara menjalankan audit, meninjau execution trace, dan menyetujui/menolak aksi HITL.*

## 8. Demo Credentials
*TODO: Tambahkan URL live deployment dan kredensial akun demo (atau tombol 1-Click Demo Login).*

## 9. License & Acknowledgments
*TODO: Cantumkan lisensi proyek, daftar pustaka open-source utama, serta deklarasi penggunaan alat bantu AI.*
