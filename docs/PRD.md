# PRD - Settleprofit (E-Commerce Profit Leak & Dispute Agent)

| Item | Isi |
|---|---|
| Nama sistem | **Settleprofit** |
| Kompetisi | Tech League 2026 — Software Development (GDGoC IPB University) |
| Tema | *Agentic Era: Human-AI Collaboration in the Digital Economy* |
| Platform | Aplikasi web (Cloudflare Workers + D1 + React) |
| Versi dokumen | v1.0 — 26 Desember 2026 |
| Deadline Code Freeze | **6 Januari 2027, 23.59 WIB** |

---

## 1. Ringkasan

Settleprofit adalah aplikasi web untuk seller multi-marketplace yang mengaudit laporan *settlement* secara otomatis, menemukan uang yang bocor (selisih ongkir, potongan biaya berlebih, retur bermasalah, dana tidak cair), lalu menyiapkan klaim banding lengkap dengan bukti. Agen AI merencanakan audit, memanggil *tools* untuk memeriksa data, dan menyusun aksi. Setiap aksi yang berdampak uang atau keluar sistem (kirim klaim, putuskan refund, kirim notifikasi) wajib disetujui pemilik toko sebelum dieksekusi.

---

## 2. Masalah

### 2.1 Pernyataan masalah
Seller dengan omzet Rp50–500 juta/bulan memproses ratusan sampai ribuan pesanan per bulan di 2–3 marketplace. Setiap pesanan dipotong beberapa komponen (biaya admin, biaya layanan, biaya program, ongkir, voucher). Kesalahan potongan, salah timbang kurir, dan retur yang tidak sah jarang dicek karena:

1. Format laporan tiap marketplace berbeda dan harus dicocokkan manual di Excel.
2. Kesalahan per pesanan kecil (Rp2.000–Rp30.000), sehingga terasa tidak sepadan dicek satu per satu, padahal akumulasinya besar.
3. Klaim banding punya batas waktu dan butuh bukti yang tersusun (berat SKU, resi, foto, perhitungan). Kalau terlambat, uang hangus.

### 2.2 Pendekatan validasi masalah dan dampak (Proposal)
> [!IMPORTANT]
> Proposal (bagian Latar Belakang & Dampak) wajib memakai sumber yang dapat diverifikasi dan data uji jujur tanpa angka karangan. Validasi dilakukan dengan dua pendekatan: **studi kebijakan resmi & data publik (IEEE)** serta **pengujian komparatif manual vs Settleprofit** pada dataset sintetis.

| Aspek | Sumber / Metode Validasi |
|---|---|
| Skala pasar & mekanisme potongan | Laporan publik *e-Conomy SEA 2025* / BPS dan dokumentasi kebijakan resmi Shopee, Tokopedia, serta TikTok Shop (penyesuaian ongkir otomatis, struktur biaya berlapis, tenggat banding 2-7 hari kerja) |
| Efisiensi waktu audit | Pengujian komparatif langsung oleh tim: durasi audit manual di Excel vs durasi audit Settleprofit pada 100 pesanan + 12 retur sintetis |
| Potensi pemulihan dana | Pengukuran langsung pada dataset uji sintetis (*ground truth* 16 anomali = Rp504.846 potensi klaim + 100% berkas bukti PDF) |
| Kebutuhan kendali manusia (HITL) | Telaah kebijakan penalti toko/poin pelanggaran marketplace bila klaim atau penolakan retur keliru |

---

## 3. Target Pengguna

### 3.1 Pelanggan utama (satu ICP)
**Pemilik toko online multi-marketplace** (Shopee, Tokopedia, TikTok Shop), omzet Rp50–500 juta/bulan, 300–3.000 pesanan/bulan, 1–3 admin, barang fisik dengan berat bervariasi (fesyen, kosmetik, aksesoris, perlengkapan rumah).

### 3.2 Persona
**Rina, 29 tahun, pemilik toko kosmetik lokal.**
- Jualan di 3 marketplace, ±1.200 pesanan/bulan, 2 admin.
- Tutup buku tiap awal bulan pakai Excel, sering selisih Rp1–3 juta tapi tidak tahu dari mana.
- Pernah mau banding selisih ongkir tapi malas mengumpulkan bukti.
- Tidak mau bot mengirim klaim atau menolak refund pembeli tanpa ia lihat dulu, karena takut kena penalti toko.

### 3.3 Jobs to be done
1. "Kasih tahu saya berapa uang yang bocor bulan ini dan kenapa."
2. "Siapkan klaimnya, saya tinggal cek dan setujui."
3. "Bantu saya memutuskan request retur yang mencurigakan."

---

## 4. Tujuan dan Metrik

### 4.1 Tujuan produk
1. Menemukan kebocoran dari laporan *settlement* dalam hitungan detik.
2. Menyiapkan klaim beserta bukti tanpa kerja manual.
3. Menjaga kendali penuh pemilik toko atas setiap aksi berisiko.

### 4.2 Metrik keberhasilan (diukur pada dataset demo)

| Metrik | Target |
|---|---|
| Recall anomali yang disisipkan (*ground truth*) | ≥ 90% |
| *False positive* (kasus ditandai bocor padahal normal) | ≤ 10% |
| Waktu audit 1 batch (±100 pesanan) sampai approval pertama | ≤ 60 detik |
| Aksi berisiko yang tereksekusi tanpa approval | **0** (wajib) |
| Klaim yang punya PDF bukti lengkap | 100% |

### 4.3 Metrik dampak (untuk proposal, hasil uji komparatif)
- Potensi Rupiah yang berhasil dideteksi dan disiapkan klaimnya pada dataset uji (target Rp504.846 pada 100 pesanan sintetis).
- Perbandingan waktu audit manual di Excel vs audit otomatis Settleprofit pada batch 100 pesanan + 12 retur.

---

## 5. Ruang Lingkup

### 5.1 Masuk MVP (wajib selesai 6 Januari)
1. Login demo satu klik + reset data demo.
2. Import data: unggah CSV (format terpadu) dan tombol **Muat Dataset Demo**.
3. *Pre-screening* deterministik untuk menyaring kandidat kasus.
4. Agen AI: perencanaan, *tool calling*, penilaian kasus, penyusunan aksi.
5. **Live Agent Execution Trace** (streaming langkah agen).
6. **Approval Inbox**: Approve, Reject (dengan alasan), Modify (edit nominal/alasan).
7. **Re-planning** setelah Reject.
8. Eksekusi setelah approval: PDF bukti banding, tiket ke Sandbox Marketplace API, notifikasi email (Resend) atau Telegram.
9. Dashboard ringkasan kebocoran.
10. Halaman **Sandbox Seller Center** (menampilkan tiket yang masuk) dan **Audit Log**.

### 5.2 Nice to have (jika waktu cukup)
- Adapter CSV format asli per marketplace (mapping kolom otomatis).
- Kebijakan approval yang bisa diatur pengguna (misalnya: klaim < Rp5.000 dilewati).
- Ekspor laporan bulanan PDF.

### 5.3 Di luar lingkup
- Integrasi Open API resmi Shopee/Tokopedia/TikTok Shop (butuh verifikasi partner).
- Pembayaran nyata, multi-user/role, aplikasi mobile.
- Data transaksi asli milik orang lain (dilarang aturan lomba; semua data sintetis).

---

## 6. Kategori Kebocoran dan Aturan Deteksi

Semua tarif dan aturan di bawah adalah **konfigurasi sintetis** yang disimpan di tabel `fee_rules` dan `courier_rules`. Jangan mengklaim angka ini sebagai tarif resmi marketplace di proposal.

### L1 — Selisih berat / ongkir
- Berat volumetrik = (P × L × T dalam cm) / 6000 → kg.
- Berat tagih seharusnya = `ceil(max(berat_aktual_total, berat_volumetrik_total))` per kg, dengan berat aktual = `berat_sku × qty + berat_kemasan`.
- **Kandidat** bila `charged_weight_g` > berat tagih seharusnya **dan** selisih ongkir ≥ Rp2.000.
- Kerugian = `shipping_fee_charged − ongkir_seharusnya` (dari tarif per kg kurir di `courier_rules`).

### L2 — Potongan biaya platform berlebih
- Biaya seharusnya = `item_total × rate` per komponen (admin, layanan, pembayaran) sesuai `channel`, `category`, dan program yang diikuti toko, dengan batas maksimum per komponen jika ada.
- **Kandidat** bila total potongan aktual − total seharusnya ≥ Rp1.000, atau ada komponen yang terpotong dua kali (duplikat).

### L3 — Retur bermasalah
Tiga sub-kasus:
- **L3a Barang retur tidak kembali:** status `REFUNDED`, tapi `warehouse_received_at` kosong lebih dari 7 hari setelah refund → klaim ke platform.
- **L3b Retur rusak/tidak sesuai tanpa bukti kuat:** `buyer_evidence = none` atau kondisi barang saat diterima gudang `GOOD` → banding atas refund.
- **L3c Request retur pending yang mencurigakan:** di luar batas waktu retur, atau alasan tidak didukung bukti → rekomendasi **tolak refund** (aksi HITL).

### L4 — Dana tidak cair
- Pesanan `COMPLETED` tanpa baris *settlement* setelah lebih dari 5 hari kalender, atau `settlement_amount` lebih kecil dari nilai seharusnya tanpa komponen penjelas → klaim pencairan.

### 6.1 Ambang aksi default
| Kondisi | Aksi agen |
|---|---|
| Kerugian < Rp2.000 | Catat saja, tidak diklaim (write-off) |
| Kerugian ≥ Rp2.000 dan bukti cukup | Usulkan klaim (butuh approval) |
| Bukti kurang | Tandai "perlu cek manual", tidak diklaim |
| Request retur L3c | Usulkan terima/tolak refund (butuh approval) |

---

## 7. Data

### 7.1 Format CSV terpadu (MVP)
Satu file pesanan + *settlement* dan satu file retur. Adapter format asli marketplace masuk *nice to have*.

**`orders_settlement.csv`**

| Kolom | Tipe | Contoh |
|---|---|---|
| order_id | string | SHP-2612-0001 |
| channel | enum `shopee \| tokopedia \| tiktok` | shopee |
| order_date | ISO date | 2026-12-02 |
| completed_date | ISO date / kosong | 2026-12-06 |
| status | enum `COMPLETED \| RETURNED \| CANCELLED` | COMPLETED |
| sku | string | SRM-ACNE-30 |
| qty | int | 2 |
| item_price | int (Rp) | 85000 |
| seller_voucher | int | 5000 |
| admin_fee | int | 10200 |
| service_fee | int | 6800 |
| payment_fee | int | 3400 |
| courier | string | JNE-REG |
| awb | string | JNE0001234567 |
| charged_weight_g | int | 2000 |
| shipping_fee_charged | int | 24000 |
| buyer_paid_shipping | int | 10000 |
| settlement_amount | int / kosong | 139600 |
| settlement_date | ISO date / kosong | 2026-12-08 |

**`returns.csv`**

| Kolom | Tipe | Contoh |
|---|---|---|
| return_id | string | RET-0001 |
| order_id | string | SHP-2612-0042 |
| request_date | ISO date | 2026-12-10 |
| reason | enum `damaged \| wrong_item \| not_as_described \| changed_mind` | damaged |
| reason_text | string (teks pembeli) | "botol pecah" |
| buyer_evidence | enum `none \| photo \| video` | none |
| refund_amount | int | 85000 |
| status | enum `REQUESTED \| REFUNDED \| REJECTED` | REFUNDED |
| refunded_at | ISO date / kosong | 2026-12-11 |
| warehouse_received_at | ISO date / kosong | (kosong) |
| condition_on_receipt | enum `GOOD \| DAMAGED \| MISSING` / kosong | GOOD |

### 7.2 Dataset demo
- 100 pesanan, 3 channel, 12 SKU, periode Desember 2026, 12 retur.
- Anomali yang sengaja disisipkan (*ground truth* disimpan di `seed/ground_truth.json`):
  - 6 kasus L1, 4 kasus L2 (1 duplikat), 4 kasus L3 (1 L3a, 1 L3b, 2 L3c pending), 2 kasus L4.
  - 3 kasus "jebakan" yang terlihat aneh tapi sebenarnya normal (untuk menguji *false positive*).
- Total kerugian yang bisa diklaim di dataset: target Rp350.000–Rp600.000 (cukup terasa di demo).
- Semua nama, resi, dan nomor pesanan fiktif.

### 7.3 Skema database (Cloudflare D1)

| Tabel | Isi utama |
|---|---|
| `stores` | id, name, owner_email, telegram_chat_id |
| `sku_master` | sku, name, category, weight_g, length_cm, width_cm, height_cm, packaging_g, hpp |
| `fee_rules` | channel, category, component, rate, max_amount, program |
| `courier_rules` | courier, price_per_kg, min_kg |
| `import_batches` | id, store_id, source (`csv \| demo`), period, row_count, created_at |
| `orders` | kolom `orders_settlement.csv` + batch_id |
| `returns` | kolom `returns.csv` + batch_id |
| `audit_runs` | id, batch_id, instruction, status (`running \| awaiting_approval \| completed \| failed`), plan_json, totals_json, step_count, created_at |
| `agent_steps` | id, run_id, seq, type (`plan \| thought \| tool_call \| tool_result \| approval_request \| human_decision \| execution \| final`), name, input_json, output_json, duration_ms, created_at |
| `cases` | id, run_id, category (`L1..L4`), order_id, return_id, expected_amount, actual_amount, loss_amount, confidence, verdict (`claim \| write_off \| manual_review \| refund_decision`), evidence_json, status |
| `proposed_actions` | id, run_id, case_id, action_type, payload_json, rationale, risk_level, status (`pending \| approved \| modified \| rejected \| executed \| failed`), decided_by, decided_at, decision_note, edited_payload_json |
| `dispute_tickets` | id (nomor tiket sandbox), case_id, channel, amount, reason, status (`submitted \| under_review \| accepted \| rejected`), pdf_key, created_at |
| `notifications` | id, action_id, channel (`email \| telegram`), target, status, provider_response, sent_at |
| `audit_logs` | id, actor (`agent \| user \| system`), event, ref_type, ref_id, before_json, after_json, created_at |

PDF bukti disimpan sebagai BLOB di D1 (MVP) atau Cloudflare R2 bila ukuran membengkak.

---

## 8. Desain Agen AI

### 8.1 Model dan pendekatan
- **Model utama (Primary):** `gemini-2.5-flash` lewat `@google/genai` dengan *function calling*.
- **Model cadangan (Fallback):** **Groq (`llama-3.3-70b-versatile`)** melalui OpenAI-compatible REST API (`fetch` native, opsional jika `GROQ_API_KEY` dikonfigurasi). Dipicu otomatis bila Gemini terkena *rate limit* (`429`), *timeout*, atau error `5xx` setelah retry.
- Pola: **plan → act → observe → propose**, dengan status run disimpan di D1 sehingga bisa dijeda saat menunggu approval dan dilanjutkan setelahnya.
- *Pre-screening* deterministik (SQL/TypeScript) berjalan dulu agar agen hanya mendalami kandidat kasus, bukan 100 baris satu per satu. Ini menjaga latensi, biaya token, dan batas Workers.

### 8.2 Alur satu run

```mermaid
sequenceDiagram
    participant U as Pemilik Toko
    participant FE as Web App
    participant W as Worker (Hono)
    participant A as Agen (Gemini)
    participant DB as D1
    participant X as Sandbox API / Email / Telegram

    U->>FE: Instruksi audit + pilih batch
    FE->>W: POST /api/runs
    W->>DB: Pre-screening kandidat kasus
    W->>A: Instruksi + ringkasan kandidat + daftar tools
    A-->>W: create_plan (sub-tasks)
    loop tiap kandidat
        A->>W: tool_call (get_order_detail, calculate_*, inspect_*)
        W->>DB: query
        W-->>A: hasil tool
        A->>W: record_finding / draft_dispute
    end
    A->>W: request_approval (aksi berisiko)
    W->>DB: simpan proposed_actions, status = awaiting_approval
    W-->>FE: SSE: trace + kartu approval
    U->>FE: Approve / Modify / Reject
    FE->>W: POST /api/actions/:id/decision
    alt Approve / Modify
        W->>X: eksekusi (PDF, tiket sandbox, notifikasi)
        W->>DB: audit_logs + status executed
    else Reject + alasan
        W->>A: hasil "rejected" + alasan
        A-->>W: re-plan (aksi alternatif / write-off)
    end
    A-->>W: final_summary
```

### 8.3 Contoh instruksi pengguna
- "Audit settlement Desember semua channel, ajukan klaim untuk kebocoran di atas Rp5.000, dan putuskan request retur yang masih pending."
- "Cek hanya selisih ongkir TikTok Shop minggu ini."

### 8.4 Daftar tools

**A. Tools baca/analisis — dijalankan otomatis tanpa approval**

| Tool | Parameter | Output |
|---|---|---|
| `create_plan` | `steps: {id, title, category}[]` | Plan tersimpan, tampil sebagai checklist di UI |
| `list_candidate_cases` | `batch_id, category?` | Daftar kandidat hasil pre-screening |
| `get_order_detail` | `order_id` | Data pesanan + settlement |
| `get_sku_master` | `sku` | Berat, dimensi, kategori, kemasan |
| `calculate_billed_weight` | `sku, qty, courier` | Berat aktual, volumetrik, berat tagih seharusnya, ongkir seharusnya |
| `calculate_expected_fees` | `channel, category, item_total, programs[]` | Rincian biaya seharusnya per komponen |
| `inspect_return` | `return_id` | Alasan, bukti pembeli, status gudang, kondisi barang, batas waktu |
| `get_courier_tracking` | `awb` | Riwayat tracking dari Sandbox Courier API (termasuk berat timbang kurir) |
| `record_finding` | `case_id, verdict, loss_amount, confidence, evidence_summary` | Kasus tersimpan |
| `draft_dispute` | `case_id, reason, amount, evidence_refs[]` | Draf klaim tersimpan (belum terkirim) |

**B. Tool permintaan approval — menjeda run**

| Tool | Parameter | Efek |
|---|---|---|
| `request_approval` | `action_type (submit_dispute \| decide_refund \| send_notification), case_ids[], payload, rationale, risk_level` | Membuat `proposed_actions` berstatus `pending`, run berubah ke `awaiting_approval` |

**C. Eksekutor — hanya dipanggil server setelah approval, tidak pernah diberikan ke LLM**

| Eksekutor | Efek nyata |
|---|---|
| `generateDisputeDossierPdf` | PDF berisi ringkasan kasus, perhitungan, data SKU, tracking, timeline |
| `submitDisputeTicket` | `POST /api/sandbox/marketplace/disputes`, mengembalikan nomor tiket |
| `decideRefund` | `POST /api/sandbox/marketplace/returns/:id/decision` (accept/reject) |
| `sendNotification` | Email via Resend dan/atau pesan Telegram berisi ringkasan + nomor tiket |

> [!IMPORTANT]
> Pemisahan B dan C adalah inti desain keamanan: LLM **secara teknis tidak bisa** mengeksekusi aksi berisiko karena fungsi eksekutor tidak ada di daftar tools-nya. Ini poin kuat untuk sesi tanya jawab juri.

### 8.5 Human-in-the-loop

| Keputusan | Yang terjadi |
|---|---|
| **Approve** | Server mengeksekusi payload apa adanya, mencatat `audit_logs`, melanjutkan run |
| **Modify** | Pengguna mengubah nominal, alasan, atau kasus yang disertakan. Server mengeksekusi payload hasil edit dan menyimpan *diff* sebelum/sesudah |
| **Reject** (alasan wajib) | Agen menerima `{status: "rejected", reason}` lalu wajib re-plan: usulkan aksi alternatif, gabungkan klaim, turunkan nominal, atau tandai kasus sebagai write-off/manual review |

Kartu approval menampilkan: jenis aksi, nominal, kasus terkait, bukti (tabel perhitungan + tautan PDF pratinjau), alasan agen, tingkat risiko, dan apa yang akan terjadi jika disetujui.

### 8.6 Batasan dan pengaman agen
- Maksimum 25 langkah dan 40 tool call per run; jika lewat, run berhenti dengan ringkasan parsial.
- Semua hasil tool berupa JSON terstruktur dan divalidasi `zod`.
- Teks dari CSV (misalnya `reason_text`) diperlakukan sebagai data, dibungkus penanda khusus di prompt, dan tidak pernah dieksekusi sebagai instruksi (mitigasi *prompt injection*).
- Nominal klaim akhir dihitung ulang oleh server dari data, bukan diambil mentah dari teks LLM.
- Retry 2× dengan *backoff* untuk error Gemini; jika tetap gagal (mis. `429`/`5xx`) dan `GROQ_API_KEY` tersedia, otomatis *fallback* ke Groq (`llama-3.3-70b-versatile`) dengan skema tool & validasi `zod` yang sama. Jika keduanya gagal, run berstatus `failed` dengan pesan jelas di UI.

---

## 9. Kebutuhan Fungsional

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| F-01 | Login demo satu klik | Dari halaman awal, satu klik masuk dashboard dengan data demo siap |
| F-02 | Reset data demo | Tombol reset mengembalikan semua data ke kondisi awal dalam < 5 detik |
| F-03 | Unggah CSV | Menerima 2 file format terpadu, validasi kolom, menampilkan error per baris jika ada |
| F-04 | Muat dataset demo | Satu klik membuat batch berisi 100 pesanan + 12 retur |
| F-05 | Pre-screening | Menghasilkan daftar kandidat per kategori L1–L4 dalam < 2 detik |
| F-06 | Jalankan audit | Input instruksi bebas + pilih batch; run dimulai dan trace tampil < 3 detik |
| F-07 | Live trace | Setiap plan, tool call (nama, input, output ringkas), dan keputusan tampil berurutan secara streaming |
| F-08 | Plan checklist | Sub-task dari `create_plan` tampil dan tercentang saat selesai |
| F-09 | Approval inbox | Semua aksi `pending` tampil dengan bukti; badge jumlah pending di navigasi |
| F-10 | Approve | Aksi tereksekusi, status berubah `executed`, nomor tiket tampil |
| F-11 | Modify | Field nominal/alasan bisa diedit; *diff* tercatat di audit log |
| F-12 | Reject + re-plan | Alasan wajib diisi; agen menampilkan langkah re-plan baru di trace dalam < 15 detik |
| F-13 | PDF bukti | PDF bisa dipratinjau dan diunduh; memuat perhitungan dan data pendukung |
| F-14 | Notifikasi nyata | Email (Resend) dan/atau Telegram terkirim setelah approval; status pengiriman tercatat |
| F-15 | Sandbox Seller Center | Halaman yang menampilkan tiket banding dan keputusan refund yang masuk ke sandbox |
| F-16 | Dashboard | Total kebocoran, jumlah per kategori dan channel (grafik), jumlah yang sudah diklaim |
| F-17 | Audit log | Semua aksi agen, user, dan sistem tercatat dengan waktu dan aktor |

---

## 10. Kebutuhan Non-Fungsional

| Area | Kebutuhan |
|---|---|
| Ketersediaan | Live deployment aktif tanpa henti sampai minimal 19 Januari 2027, 23.59 WIB (disarankan sampai 30 Januari) |
| Performa | Halaman awal < 2 detik; audit batch demo sampai approval pertama ≤ 60 detik |
| Batas Workers | Free plan: CPU 10 ms/request, 50 subrequest/request. Waktu tunggu Gemini tidak dihitung CPU, tapi pembuatan PDF dan parsing CSV bisa mendekati batas. **Jika terkena batas, upgrade ke Workers Paid (US\$5/bulan)** atau pecah proses per request |
| Kuota AI | Rate limit endpoint `POST /api/runs` (misalnya 10 run/jam per IP) agar kuota Gemini tidak habis saat juri menguji |
| Keamanan | API key hanya di Worker secrets; tidak ada data pribadi asli; validasi input dengan `zod` |
| Privasi | 100% data sintetis; tertulis di README dan proposal |
| Kompatibilitas | Chrome, Edge, Firefox terbaru; layout nyaman di 1366×768 ke atas, tetap terbaca di mobile |
| Bahasa | Antarmuka Bahasa Indonesia; istilah teknis boleh Inggris |

---

## 11. API Backend (Hono)

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/health` | Cek status |
| POST | `/api/demo/login` | Login demo, set cookie sesi |
| POST | `/api/demo/reset` | Reset data demo |
| POST | `/api/imports/demo` | Muat dataset demo |
| POST | `/api/imports/csv` | Unggah CSV (multipart) |
| GET | `/api/imports/:batchId/candidates` | Hasil pre-screening |
| POST | `/api/runs` | Mulai audit run |
| GET | `/api/runs/:id/stream` | SSE trace langkah agen |
| GET | `/api/runs/:id` | Detail run, plan, ringkasan |
| GET | `/api/actions?status=pending` | Daftar aksi untuk approval inbox |
| POST | `/api/actions/:id/decision` | `{decision: approve \| modify \| reject, note?, edited_payload?}` |
| GET | `/api/cases/:id` | Detail kasus + bukti |
| GET | `/api/cases/:id/pdf` | Unduh PDF bukti |
| GET | `/api/dashboard/summary` | Data dashboard |
| GET | `/api/audit-logs` | Audit log |
| POST | `/api/sandbox/marketplace/disputes` | Sandbox: terima tiket banding |
| GET | `/api/sandbox/marketplace/disputes` | Sandbox: daftar tiket |
| POST | `/api/sandbox/marketplace/returns/:id/decision` | Sandbox: keputusan refund |
| GET | `/api/sandbox/courier/tracking/:awb` | Sandbox: tracking kurir |

---

## 12. Halaman dan Alur UI

| Halaman | Isi |
|---|---|
| **Landing** | Penjelasan singkat masalah + tombol "Coba Demo (1 Klik)" |
| **Dashboard** | Kartu total bocor / sudah diklaim / pending approval, grafik per kategori dan channel, daftar run terakhir |
| **Import Data** | Unggah 2 CSV atau Muat Dataset Demo, pratinjau baris, hasil pre-screening |
| **Audit Run** | Kolom instruksi; panel kiri plan checklist; panel tengah live trace; panel kanan ringkasan temuan berjalan |
| **Approval Inbox** | Kartu aksi dengan bukti, form edit (Modify), tombol Approve / Reject (wajib alasan) |
| **Detail Kasus** | Perhitungan expected vs actual, data SKU, tracking, retur, pratinjau PDF |
| **Sandbox Seller Center** | Tampilan tiruan portal marketplace berisi tiket yang masuk dan statusnya (bukti efek nyata) |
| **Audit Log** | Tabel kronologis seluruh event |

Alur utama: Landing → Coba Demo → Import (Muat Dataset Demo) → Audit Run → Approval Inbox → Sandbox Seller Center + cek email/Telegram.

---

## 13. Skenario Demo

### 13.1 Video Preliminary (90 detik – 3 menit, satu take)
| Waktu | Adegan |
|---|---|
| 0:00–0:15 | Landing, klik Coba Demo, tampil dashboard kosong |
| 0:15–0:30 | Muat Dataset Demo, tampil 100 pesanan + kandidat per kategori |
| 0:30–1:15 | Ketik instruksi audit, trace berjalan: plan, tool call `calculate_billed_weight`, `calculate_expected_fees`, `inspect_return` dengan output terlihat |
| 1:15–1:45 | Approval Inbox: buka klaim selisih ongkir, lihat bukti dan PDF, **Modify** nominal lalu Approve |
| 1:45–2:15 | **Reject** usulan tolak refund dengan alasan "pelanggan VIP, terima saja"; agen re-plan menjadi terima refund + catat kerugian; Approve |
| 2:15–2:45 | Sandbox Seller Center menampilkan tiket baru; email/Telegram masuk; dashboard ter-update |
| 2:45–3:00 | Audit log sebagai penutup |

### 13.2 Live demo Final (10 menit total presentasi)
- 3 menit masalah dan solusi, 5 menit live demo (alur sama dengan video), 2 menit arsitektur dan dampak.
- Siapkan video cadangan dan akun demo cadangan. Jika demo gagal, maksimal 2 menit pemulihan lalu pindah ke video.

---

## 14. Pemetaan ke Rubrik Penilaian

| Kriteria (bobot Preliminary) | Bagaimana PRD ini menjawabnya |
|---|---|
| Implementasi Agen AI & Kolaborasi Manusia (25%) | Plan + tool calling nyata (bagian 8.4), approval gate untuk semua aksi berisiko, Modify, Reject + re-plan, eksekutor terpisah dari LLM |
| Fungsionalitas & Kualitas Teknis (20%) | Alur end-to-end, dataset demo, reset data, README 9 bagian, error handling dan retry |
| Identifikasi Masalah & Nilai Solusi (20%) | Satu ICP jelas (bagian 3), validasi berbasis studi kebijakan resmi, data publik (IEEE), serta uji komparatif manual vs Settleprofit (bagian 2.2), keunggulan dibanding cek Excel manual |
| Arsitektur Sistem (15%) | Workers + D1 + Hono, adapter CSV, sandbox API, state run tersimpan, diagram bagian 8.2 |
| UI/UX & Poster (10%) | Live trace, approval card yang jelas, dashboard ringkas |
| Dampak & Keberlanjutan (10%) | Rupiah terklaim per toko, roadmap ke Open API resmi |

---

## 15. Rencana Kerja (26 Desember 2026 – 6 Januari 2027)

| Tanggal | Target | Peran |
|---|---|---|
| 26–27 Des | Skema D1 + migrasi, seed SKU/fee/courier rules, generator dataset demo + ground truth | Backend |
| 27–28 Des | Import CSV + pre-screening L1–L4 + endpoint sandbox | Backend |
| 28–30 Des | Agent loop Gemini, semua tools, SSE trace, simpan state run | AI Agent |
| 29–31 Des | UI: Landing, Dashboard, Import, Audit Run (trace) | Frontend |
| 31 Des–1 Jan | Approval Inbox, Modify/Reject, re-plan, eksekutor (PDF, sandbox, Resend/Telegram) | AI Agent + Backend |
| 1–2 Jan | Sandbox Seller Center, Audit Log, rate limit, deploy ke Cloudflare | Full stack |
| 2 Jan | **Feature freeze internal.** Uji ground truth (recall/false positive), perbaikan bug | Semua |
| 2–4 Jan | Proposal teknis, screenshot, README lengkap, poster 1080×1350 + QR | Dokumen |
| 4–5 Jan | Rekam video satu take, uji smoke test dari perangkat lain tanpa login | Semua |
| 5 Jan | Cek format semua berkas, isi Surat Orisinalitas (deklarasi AI) | Ketua |
| **6 Jan siang** | **Submit semua berkas** (jangan menunggu malam) | Ketua |

---

## 16. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Kuota/limit Gemini habis saat juri menguji | Fitur utama mati | Otomatis *fallback* ke Groq (`llama-3.3-70b-versatile`), rate limit per IP, pantau kuota, siapkan API key cadangan (pengisian ulang kuota diizinkan setelah code freeze) |
| Batas CPU Workers free plan | Request gagal | Pre-screening ringan, PDF sederhana, upgrade Workers Paid bila perlu |
| Agen menghasilkan nominal salah | Klaim keliru | Nominal dihitung ulang server, validasi zod, HITL |
| Output agen tidak konsisten antar run | Demo tidak stabil | Temperature rendah, prompt sistem ketat, uji 10× sebelum rekam video |
| Email masuk spam / Resend butuh domain | Bukti aksi tidak terlihat | Pakai Telegram sebagai jalur utama, email sebagai tambahan |
| Waktu habis | Fitur setengah jadi | Prioritaskan F-01 s.d. F-14; F-15 s.d. F-17 dipangkas bila terlambat |
| Klaim angka masalah tanpa sumber | Nilai Identifikasi Masalah turun | Gunakan kutipan IEEE kebijakan resmi 3 marketplace & laporan publik, serta data eksperimen komparatif manual vs Settleprofit |

---

## 17. Roadmap Pasca-Kompetisi
1. Adapter format laporan asli tiap marketplace.
2. Integrasi Open API partner resmi (mengganti sandbox tanpa mengubah logika agen).
3. Audit terjadwal otomatis tiap minggu + kebijakan approval yang bisa diatur.
4. Pelacakan hasil klaim (diterima/ditolak) untuk mengukur Rupiah yang benar-benar kembali.
5. Model langganan berbasis jumlah pesanan atau persentase dana yang berhasil diklaim.

---

## 18. Pertanyaan Terbuka untuk Tim
1. Jalur notifikasi utama: Telegram, email, atau keduanya?
2. Siapa pemilik akun Cloudflare, Gemini API key, dan Groq API key untuk deployment final?
3. Siapa anggota tim yang melakukan pengujian waktu audit manual Excel vs Settleprofit pada 2 Januari?
