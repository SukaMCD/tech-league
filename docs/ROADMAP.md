# Roadmap Pengembangan - Settleprofit

> Tech League 2026 (Cabang Software Development, GDGoC IPB University)  
> Target *Feature Freeze* Internal: **2 Januari 2027** | Batas *Code Freeze* Preliminary: **6 Januari 2027 (23.59 WIB)**

---

## 1. Jadwal Tahapan Pengembangan (Selaras dengan Proposal)

| Tanggal | Fase | Target Pengerjaan dan Luaran | Status |
|---|---|---|---|
| 26-27 Des 2026 | Fase 1 | Skema D1, migrasi, *seed* aturan tarif, dan generator dataset demo + *ground truth* | Selesai (`dfd5026`) |
| 27-28 Des 2026 | Fase 2 | Fitur impor CSV, *pre-screening* L1-L4, dan *endpoint sandbox* | Selesai (`7bc0011`) |
| 28-30 Des 2026 | Fase 3 | *Agent loop* Gemini (+ *fallback* Groq), seluruh *tools*, *SSE trace*, dan penyimpanan status | Selesai (`4daf856`) |
| 29-31 Des 2026 | Fase 4 | Antarmuka *Landing*, *Dashboard*, *Import Data*, *Audit Run*, dan *Detail Kasus* (Full Dark Precision Console) | Selesai |
| 31 Des-1 Jan 2027 | Fase 5 | *Approval Inbox*, *Modify/Reject*, *re-planning*, PDF, dan notifikasi | Selesai |
| 1-2 Jan 2027 | Fase 6 | *Sandbox Seller Center*, *Audit Log*, *rate limit*, dan *deployment* Cloudflare | Selesai (`fa1d6f9`, `d1a8492`), Sisa Secrets |
| 2 Jan 2027 | Freeze | *Feature freeze* internal, uji *ground truth*, dan perbaikan *bug* | Belum |
| 2-4 Jan 2027 | Dokumen | Penyusunan proposal teknis, tangkapan layar, README, dan poster | Berjalan |
| 4-6 Jan 2027 | Finalisasi | Perekaman video demo satu *take*, *smoke test*, dan pengumpulan berkas | Belum |

---

## 2. Checklist Progres Detail

### Fase 1 (26-27 Des 2026) - Selesai
- [x] Skema Cloudflare D1 (14 tabel Drizzle ORM) + migrasi lokal (`0000_slippery_sunset_bain.sql`)
- [x] *Seed* 12 SKU sintetis, `fee_rules`, dan `courier_rules`
- [x] Generator 100 pesanan + 12 retur (16 anomali L1-L4 + 3 kasus jebakan) + `seed/ground_truth.json`
- [x] Endpoint `POST /api/demo/login`, `POST /api/demo/reset`, dan `POST /api/imports/demo`

### Fase 2 (27-28 Des 2026) - Selesai
- [x] Upload CSV (`POST /api/imports/csv`) dengan `papaparse` + validasi `zod` per baris
- [x] Mesin *pre-screening* deterministik L1-L4 (`GET /api/imports/:batchId/candidates`) - lolos **100% Recall (16/16), 0% False Positive**
- [x] Sandbox Marketplace API (`POST/GET /api/sandbox/marketplace/disputes`, `POST /api/sandbox/marketplace/returns/:id/decision`)
- [x] Sandbox Courier Tracking API (`GET /api/sandbox/courier/tracking/:awb`)

### Fase 3 (28-30 Des 2026) - Selesai
- [x] Klien LLM multi-provider: Primary `gemini-2.5-flash` (`@google/genai`) + Fallback otomatis Groq (`llama-3.3-70b-versatile`)
- [x] 10 *read/analysis tools* (`create_plan`, `list_candidate_cases`, `get_order_detail`, `get_sku_master`, `calculate_billed_weight`, `calculate_expected_fees`, `inspect_return`, `get_courier_tracking`, `record_finding`, `draft_dispute`)
- [x] Tool `request_approval` (menjeda run ke `awaiting_approval`, eksekutor terpisah total dari LLM)
- [x] *Agent orchestrator loop* (maks. 25 langkah / 40 *tool call*, mitigasi *prompt injection*, simpan `agent_steps`)
- [x] Endpoint `POST /api/runs`, `GET /api/runs/:id`, dan *SSE streaming* `GET /api/runs/:id/stream`

### Fase 4 (29-31 Des 2026) - Selesai
- [x] Halaman *Landing* (kolom perintah audit langsung + 3 preset + login & muat demo otomatis 1 klik)
- [x] Halaman *Dashboard* (angka raksasa `Anton` + grafik Recharts per kategori & channel + daftar run terakhir)
- [x] Halaman *Import Data* (unggah 2 CSV / tombol **Muat Demo** + tabel kandidat *pre-screening* L1-L4)
- [x] Halaman *Audit Run* (input instruksi, *Plan Checklist*, *Segmented Meters* 25/40, *Live Agent Execution Trace* SSE kartu ringkas, ringkasan temuan)
- [x] Halaman *Detail Kasus* (tabel *expected vs actual*, data SKU, tracking, retur, pratinjau PDF inline)

### Fase 5 (31 Des-1 Jan 2027) - Selesai
- [x] Halaman *Approval Inbox* (badge pending, kartu bukti, pratinjau PDF, tombol **Approve / Modify / Reject**)
- [x] Endpoint `GET /api/actions` & `POST /api/actions/:id/decision`
- [x] *Re-planning* nyata oleh agen saat user memilih **Reject** beserta alasan
- [x] 4 eksekutor sisi server (`generateDisputeDossierPdf` via `pdf-lib`, `submitDisputeTicket`, `decideRefund`, `sendNotification` via Telegram/Resend)
- [x] Endpoint `GET /api/cases/:id`, `GET /api/cases/:id/pdf`, `GET /api/dashboard/summary`, & `GET /api/audit-logs`

### Fase 6 (1-2 Jan 2027) - Kode & Deploy Awal Selesai (`fa1d6f9`, `d1a8492`)
- [x] Halaman *Sandbox Seller Center* (daftar tiket banding masuk & status keputusan retur)
- [x] Halaman *Audit Log* (`GET /api/audit-logs`, tabel kronologis `agent`/`user`/`system` + *diff*)
- [x] *Rate limit* pada `POST /api/runs` (10 run/jam/IP via sliding window D1 + SHA-256 hash)
- [x] Setup D1 remote APAC (`profit-leak-agent-db`) + migrasi 14 tabel + *deployment* live Cloudflare Workers (`https://settleprofit.profit-leak-dispute-agent.workers.dev`)
- [ ] Pasang Worker secrets (`GEMINI_API_KEY`, opsional `GROQ_API_KEY` / Telegram) & *redeploy* setelah UI Fase 4-5 masuk

### Feature Freeze & Deliverables (2-6 Jan 2027)
- [ ] **2 Jan:** *Feature freeze* internal, uji akurasi *ground truth* (*recall* >= 90%, *false positive* <= 10%), perbaikan *bug*
- [ ] **2-4 Jan:** Lengkapi hasil uji komparatif manual Excel vs Settleprofit, hasil *ground truth*, dan 3-6 tangkapan layar aplikasi berjalan di Proposal Teknis
- [ ] **2-4 Jan:** Finalisasi `README.md` (masukkan URL live deployment) dan Poster Karya (1080 x 1350 px + QR Code)
- [ ] **4-5 Jan:** Rekam video demonstrasi *one-take* (90 detik - 3 menit, min. 720p) & uji *smoke test* dari perangkat lain
- [ ] **5-6 Jan siang:** Isi Surat Pernyataan Orisinalitas (deklarasi AI), cek format semua berkas, dan kumpulkan di `league.gdgocipb.com`

---

## 3. Roadmap Pasca-Kompetisi

1. Penambahan *adapter* CSV format laporan asli Shopee, Tokopedia, dan TikTok Shop.
2. Integrasi Open API mitra resmi *marketplace* untuk menggantikan *sandbox* tanpa mengubah logika inti agen AI.
3. Audit terjadwal otomatis setiap pekan dengan ambang batas persetujuan (*approval policy*) yang dapat diatur pemilik toko.
4. Pelacakan hasil akhir klaim (diterima/ditolak) untuk menghitung total dana yang benar-benar kembali.
5. Model langganan berbasis jumlah pesanan bulanan atau persentase dana yang berhasil dipulihkan.
