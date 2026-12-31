import { useState } from "react";
import { AlertCircle, ArrowRight, ChevronDown, Loader2, Play } from "lucide-react";
import { demoLogin, getImports, loadDemoDataset } from "../lib/api";
import { formatRupiah } from "../lib/format";
import { CountUpInt, CrosshairCorners } from "../components/ConsolePrimitives";

export interface LandingPageProps {
  onNavigate: (path: string) => void;
  onStoreReady?: (storeName: string) => void;
}

const PRESETS = [
  {
    id: "full",
    label: "Audit Penuh",
    prompt:
      "Audit settlement Desember semua channel, ajukan klaim untuk kebocoran di atas Rp5.000, dan putuskan request retur yang masih pending.",
  },
  {
    id: "l1l2",
    label: "Fokus L1 & L2",
    prompt:
      "Audit selisih berat ongkir L1 dan potongan biaya platform berlapis L2 di atas Rp10.000, lalu siapkan draf banding untuk disetujui.",
  },
  {
    id: "l3l4",
    label: "Retur & L4",
    prompt:
      "Periksa seluruh retur bermasalah L3 dan dana settlement belum cair L4, hitung ulang kerugian di server, dan ajukan persetujuan tindakan.",
  },
] as const;

const SEED_INDEX = [
  { code: "L1", label: "Ongkir & Berat", ref: "TKP-2612-0005", loss: "+Rp 23.000" },
  { code: "L2", label: "Biaya Platform", ref: "TKP-2612-0008", loss: "+Rp 18.000" },
  { code: "L3", label: "Retur & Refund", ref: "RET-0001", loss: "Rp 95.000" },
  { code: "L4", label: "Belum Cair > H+5", ref: "TTK-2612-0084", loss: "Rp 80.946" },
] as const;

export function LandingPage({ onNavigate, onStoreReady }: LandingPageProps) {
  const [prompt, setPrompt] = useState<string>(PRESETS[0].prompt);
  const [activePreset, setActivePreset] = useState<string>(PRESETS[0].id);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      setError("Isi instruksi audit minimal 3 karakter.");
      return;
    }

    setIsPreparing(true);
    setError(null);
    try {
      const loginRes = await demoLogin();
      onStoreReady?.(loginRes.store.name);

      const importsRes = await getImports();
      let batchId = importsRes.batches[0]?.id ?? "";
      if (!batchId) {
        const demoRes = await loadDemoDataset();
        batchId = demoRes.batchId;
      }

      const params = new URLSearchParams();
      if (batchId) params.set("batchId", batchId);
      params.set("prompt", cleaned);
      onNavigate(`/runs?${params.toString()}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyiapkan sesi demo.",
      );
    } finally {
      setIsPreparing(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-12rem)] flex flex-col justify-center gap-8 py-4 sm:py-8">
      {/* Giant Anchor Headline + Hero Numeral */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        <div className="lg:col-span-7">
          <h1 className="sp-anton text-[clamp(3.6rem,11vw,8.25rem)] text-[var(--sp-ink)] uppercase tracking-normal">
            AUDIT PROFIT
          </h1>
        </div>
        <div className="lg:col-span-5 lg:text-right space-y-1">
          <p className="sp-num-hero sp-digit-roll text-[clamp(2.8rem,7vw,5.4rem)] text-[var(--sp-coral)]">
            {formatRupiah(504846)}
          </p>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--sp-ink-muted)]">
            Ground Truth · HITL
          </p>
        </div>
      </section>

      {/* Direct Audit Command Box */}
      <section className="sp-panel-strong p-4 sm:p-6 space-y-4">
        <CrosshairCorners strong />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label htmlFor="landing-audit-prompt" className="sr-only">
            Instruksi audit
          </label>
          <textarea
            id="landing-audit-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setActivePreset("");
            }}
            placeholder="Tulis perintah audit settlement..."
            className="sp-input w-full min-h-[108px] sm:min-h-[84px] py-3 px-4 font-mono text-sm leading-relaxed resize-none"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preset prompt">
              {PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPrompt(preset.prompt);
                      setActivePreset(preset.id);
                    }}
                    className={`min-h-[36px] px-3 rounded-sm font-mono text-xs border transition-colors ${
                      selected
                        ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)] border-[var(--sp-ink)] font-semibold"
                        : "bg-[var(--sp-ledger)] text-[var(--sp-ink-2)] border-[var(--sp-line-strong)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              className="sp-btn-lime min-h-[44px] px-6 shrink-0"
              disabled={isPreparing}
            >
              {isPreparing ? (
                <Loader2 className="w-4 h-4 sp-stream-spinner" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isPreparing ? "Menyiapkan..." : "Jalankan"}</span>
              {!isPreparing && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="border border-[var(--sp-coral-line)] bg-[var(--sp-coral-soft)] text-[var(--sp-coral)] px-3.5 py-2.5 text-xs font-mono flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Compact Mono Telemetry Strip */}
      <section
        aria-label="Telemetri dataset sintetis"
        className="border border-[var(--sp-line)] bg-[var(--sp-line)] grid grid-cols-2 lg:grid-cols-4 gap-px"
      >
        <div className="bg-[var(--sp-ledger)] px-4 py-3.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-xs text-[var(--sp-coral)] font-semibold tabular-nums whitespace-nowrap">
            {formatRupiah(504846)}
          </span>
          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)] whitespace-nowrap">
            Klaim
          </span>
        </div>
        <div className="bg-[var(--sp-ledger)] px-4 py-3.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-xs text-[var(--sp-ink)] font-semibold whitespace-nowrap">
            <CountUpInt value={16} /> ANOMALI
          </span>
          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)] whitespace-nowrap">
            L1-L4
          </span>
        </div>
        <div className="bg-[var(--sp-ledger)] px-4 py-3.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-xs text-[var(--sp-ink)] font-semibold whitespace-nowrap">
            <CountUpInt value={100} /> ORDER
          </span>
          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)] whitespace-nowrap">
            Batch
          </span>
        </div>
        <div className="bg-[var(--sp-ledger)] px-4 py-3.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-xs text-[var(--sp-ink-2)] font-semibold whitespace-nowrap">
            DATA SINTETIS
          </span>
          <span className="font-mono text-[10px] uppercase text-[var(--sp-ink-muted)] whitespace-nowrap">
            3 Kanal
          </span>
        </div>
      </section>

      {/* Secondary Seed Index collapsed by default */}
      <details className="sp-panel group">
        <summary className="sp-summary px-4 py-3 flex items-center justify-between gap-3 cursor-pointer font-mono text-xs text-[var(--sp-ink-2)]">
          <span>L1-L4 Indeks Kasus &amp; Guardrail</span>
          <ChevronDown
            className="w-4 h-4 text-[var(--sp-ink-muted)] transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-[var(--sp-line)] overflow-x-auto">
          <table className="w-full text-xs font-mono border-collapse">
            <tbody>
              {SEED_INDEX.map((row) => (
                <tr key={row.code} className="border-b border-[var(--sp-line)] last:border-b-0 sp-row-hover">
                  <td className="px-4 py-2.5 text-[var(--sp-ink)] font-semibold w-14">
                    {row.code}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--sp-ink-2)] font-sans">
                    {row.label}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--sp-ink-muted)]">
                    {row.ref}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--sp-coral)] tabular-nums font-semibold">
                    {row.loss}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
