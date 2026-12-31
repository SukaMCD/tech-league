import type { CSSProperties } from "react";

export function CrosshairCorners({ strong = false }: { strong?: boolean }) {
  const opacityClass = strong ? "opacity-90" : "opacity-55";
  return (
    <>
      <span
        aria-hidden="true"
        className={`sp-crosshair -top-[5px] -left-[5px] ${opacityClass}`}
      />
      <span
        aria-hidden="true"
        className={`sp-crosshair -top-[5px] -right-[5px] ${opacityClass}`}
      />
      <span
        aria-hidden="true"
        className={`sp-crosshair -bottom-[5px] -left-[5px] ${opacityClass}`}
      />
      <span
        aria-hidden="true"
        className={`sp-crosshair -bottom-[5px] -right-[5px] ${opacityClass}`}
      />
    </>
  );
}

export function CountUpInt({
  value,
  className = "",
}: {
  value: number;
  className?: string;
}) {
  const safe = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  const style = { "--sp-target": safe } as CSSProperties;
  return (
    <span className={`tabular-nums ${className}`}>
      <span className="sr-only">{safe}</span>
      <span
        key={safe}
        aria-hidden="true"
        className="sp-count-int"
        style={style}
      />
    </span>
  );
}

export function SegmentedMeter({
  label,
  value,
  max,
  segments = 20,
  dangerRatio = 0.85,
}: {
  label: string;
  value: number;
  max: number;
  segments?: number;
  dangerRatio?: number;
}) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const ratio = clamped / safeMax;
  const filledCount = Math.round(ratio * segments);
  const isDanger = ratio >= dangerRatio;

  return (
    <div
      className="space-y-2"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
    >
      <div className="flex items-baseline justify-between gap-2 font-mono text-[11px]">
        <span className="text-[var(--sp-ink-muted)] uppercase tracking-wider">
          {label}
        </span>
        <span
          className={`tabular-nums font-semibold ${
            isDanger ? "text-[var(--sp-coral)]" : "text-[var(--sp-ink)]"
          }`}
        >
          {clamped}
          <span className="text-[var(--sp-ink-muted)] font-normal">/{safeMax}</span>
        </span>
      </div>
      <div className="flex items-center gap-[3px]" aria-hidden="true">
        {Array.from({ length: segments }).map((_, idx) => {
          const active = idx < filledCount;
          const segColor = !active
            ? "bg-[var(--sp-elevated)] opacity-55 scale-y-75"
            : isDanger && idx >= Math.floor(segments * 0.7)
              ? "bg-[var(--sp-coral-fill)] opacity-100 scale-y-100"
              : "bg-[var(--sp-ink)] opacity-100 scale-y-100";
          return (
            <span
              key={idx}
              className={`sp-meter-seg h-2.5 flex-1 rounded-[1px] ${segColor}`}
            />
          );
        })}
      </div>
    </div>
  );
}
