import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface DisputeDossierInput {
  ticketId?: string;
  caseId: string;
  category: string;
  channel: string;
  orderId: string;
  returnId?: string | null;
  sku?: string | null;
  skuName?: string | null;
  awb?: string | null;
  courier?: string | null;
  expectedAmount: number;
  actualAmount: number;
  claimAmount: number;
  reason: string;
  evidenceSummary: string;
  evidenceRefs?: string[];
  generatedAt?: string;
}

function formatRp(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

function sanitizeAscii(text: string): string {
  // Standard Helvetica in pdf-lib supports WinAnsi; strip non-printable or exotic unicode
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = sanitizeAscii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxChars) {
      current = (current + " " + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ["-"];
}

/**
 * SERVER-ONLY EXECUTOR: Generates a lightweight, edge-compatible Dispute Dossier PDF
 * using pdf-lib + StandardFonts.Helvetica (fast < 5ms CPU on Cloudflare Workers).
 */
export async function generateDisputeDossierPdf(
  input: DisputeDossierInput,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dark = rgb(0.08, 0.11, 0.18);
  const muted = rgb(0.35, 0.4, 0.48);
  const accent = rgb(0.11, 0.31, 0.85);
  const lineCol = rgb(0.84, 0.87, 0.91);

  let y = 790;
  const left = 48;

  // Header
  page.drawText("SETTLEPROFIT - PAKET BUKTI BANDING (DISPUTE DOSSIER)", {
    x: left,
    y,
    size: 13,
    font: fontBold,
    color: accent,
  });
  y -= 18;
  page.drawText(
    sanitizeAscii(
      `Status: ${input.ticketId ? `DIAJUKAN (${input.ticketId})` : "PRATINJAU SEBELUM APPROVAL"} | Dibuat: ${input.generatedAt ?? new Date().toISOString()}`,
    ),
    { x: left, y, size: 9, font: fontRegular, color: muted },
  );
  y -= 12;
  page.drawLine({
    start: { x: left, y },
    end: { x: 547, y },
    thickness: 1,
    color: lineCol,
  });

  // Metadata section
  y -= 24;
  page.drawText("1. IDENTITAS KASUS & PESANAN", {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  y -= 18;

  const metaRows: Array<[string, string]> = [
    ["Case ID", input.caseId],
    ["Nomor Tiket Sandbox", input.ticketId ?? "(Menunggu Persetujuan Pemilik Toko)"],
    ["Channel Marketplace", input.channel.toUpperCase()],
    ["Order ID", input.orderId],
    ["Return ID", input.returnId ?? "-"],
    ["SKU Produk", input.sku ? `${input.sku}${input.skuName ? ` - ${input.skuName}` : ""}` : "-"],
    ["Kurir / Resi (AWB)", input.courier ? `${input.courier} / ${input.awb ?? "-"}` : "-"],
    ["Kategori Kebocoran", input.category],
  ];

  for (const [label, value] of metaRows) {
    page.drawText(sanitizeAscii(label), {
      x: left,
      y,
      size: 9.5,
      font: fontBold,
      color: muted,
    });
    page.drawText(sanitizeAscii(`: ${value}`), {
      x: left + 145,
      y,
      size: 9.5,
      font: fontRegular,
      color: dark,
    });
    y -= 16;
  }

  // Financial calculation section
  y -= 10;
  page.drawText("2. PERHITUNGAN KEUANGAN (TERVERIFIKASI SERVER)", {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  y -= 18;

  const calcRows: Array<[string, string]> = [
    ["Nilai Seharusnya (Expected)", formatRp(input.expectedAmount)],
    ["Nilai Aktual (Actual)", formatRp(input.actualAmount)],
    ["Nominal Klaim Diajukan", formatRp(input.claimAmount)],
  ];
  for (const [label, value] of calcRows) {
    page.drawText(label, {
      x: left,
      y,
      size: 10,
      font: fontBold,
      color: muted,
    });
    page.drawText(value, {
      x: left + 185,
      y,
      size: 10,
      font: fontBold,
      color: label.includes("Klaim") ? accent : dark,
    });
    y -= 18;
  }

  // Reason section
  y -= 10;
  page.drawText("3. ARGUMEN BANDING", {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  y -= 16;
  for (const line of wrapText(input.reason, 84)) {
    page.drawText(line, { x: left, y, size: 9.5, font: fontRegular, color: dark });
    y -= 14;
  }

  // Evidence summary
  y -= 10;
  page.drawText("4. RINGKASAN BUKTI PENDUKUNG", {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: dark,
  });
  y -= 16;
  for (const line of wrapText(input.evidenceSummary, 84)) {
    page.drawText(line, { x: left, y, size: 9.5, font: fontRegular, color: dark });
    y -= 14;
  }

  if (input.evidenceRefs && input.evidenceRefs.length > 0) {
    y -= 6;
    for (const ref of input.evidenceRefs.slice(0, 8)) {
      for (const line of wrapText(`- ${ref}`, 82)) {
        if (y < 70) break;
        page.drawText(line, {
          x: left + 8,
          y,
          size: 9,
          font: fontRegular,
          color: muted,
        });
        y -= 13;
      }
    }
  }

  // Footer
  page.drawLine({
    start: { x: left, y: 58 },
    end: { x: 547, y: 58 },
    thickness: 0.75,
    color: lineCol,
  });
  page.drawText(
    "Dokumen ini dihasilkan otomatis oleh Settleprofit (Data Sintetis Demo - Tech League 2026 GDGoC IPB).",
    { x: left, y: 42, size: 8, font: fontRegular, color: muted },
  );

  return pdfDoc.save();
}
