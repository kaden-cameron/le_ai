import type { DeterministicRiskResult } from "@/types/analysis";

const LEVEL_STROKE: Record<DeterministicRiskResult["level"], string> = {
  low: "var(--color-risk-low)",
  moderate: "var(--color-risk-moderate)",
  high: "var(--color-risk-high)",
};

export const LEVEL_SHORT_LABEL: Record<DeterministicRiskResult["level"], string> = {
  low: "Atenção baixa",
  moderate: "Atenção moderada",
  high: "Atenção alta",
};

/** Gap between the score arc and the remaining track, in path-length units (of 100). */
const GAP = 3;
const ARC = "M 20 110 A 90 90 0 0 1 200 110";

/** Semicircle gauge (0–100) in the style of the reference "Security status" card. */
export function AttentionGauge({ score, level }: Pick<DeterministicRiskResult, "score" | "level">) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const trackLength = Math.max(0, 100 - value - (value > 0 ? GAP : 0));

  return (
    <div className="relative mx-auto w-full max-w-[16rem]">
      <svg viewBox="0 0 220 124" className="w-full" aria-hidden>
        {trackLength > 0 ? (
          <path
            d={ARC}
            pathLength={100}
            fill="none"
            stroke="var(--color-panel)"
            strokeWidth="26"
            strokeLinecap="round"
            strokeDasharray={`${trackLength} 200`}
            strokeDashoffset={-(100 - trackLength)}
          />
        ) : null}
        {value > 0 ? (
          <path
            d={ARC}
            pathLength={100}
            fill="none"
            stroke={LEVEL_STROKE[level]}
            strokeWidth="26"
            strokeLinecap="round"
            strokeDasharray={`${value} 200`}
          />
        ) : null}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <p className="text-5xl font-light leading-none tracking-tight text-ink">
          {value}
          <span className="text-xl text-ink-muted">/100</span>
        </p>
        <p className="mt-1.5 text-small font-medium text-ink-muted">{LEVEL_SHORT_LABEL[level]}</p>
      </div>
    </div>
  );
}
