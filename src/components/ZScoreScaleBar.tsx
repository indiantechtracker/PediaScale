import React from 'react';
import type { SeverityTone } from '../lib/whoZScore';

interface ZScoreScaleBarProps {
  zScore: number;
  tone: SeverityTone;
  isBmiOrWfh?: boolean;
}

const MIN_Z = -4;
const MAX_Z = 4;

export const ZScoreScaleBar: React.FC<ZScoreScaleBarProps> = ({
  zScore,
  tone,
  isBmiOrWfh = false,
}) => {
  const clamped = Math.max(MIN_Z, Math.min(MAX_Z, zScore));
  const pct = ((clamped - MIN_Z) / (MAX_Z - MIN_Z)) * 100;
  const pos = (sd: number) => ((sd - MIN_Z) / (MAX_Z - MIN_Z)) * 100;

  const markerColor =
    tone === 'critical'
      ? '#DC2626'
      : tone === 'caution'
      ? '#D97706'
      : tone === 'neutral'
      ? '#0284C7'
      : '#0891B2';

  const ticks = [-3, -2, -1, 0, 1, 2, 3];

  return (
    <div
      className="mt-3.5 select-none"
      aria-label={`Z-score position ${zScore.toFixed(2)} on scale from -4 to +4`}
    >
      <div className="relative flex h-6 items-center">
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#E6F5F9]">
          {/* Severe low (< -3) */}
          <div
            className="absolute inset-y-0 left-0 bg-[#FECACA]"
            style={{ width: `${pos(-3)}%` }}
          />
          {/* MAM - Moderate (-3 to -2) */}
          <div
            className="absolute inset-y-0 bg-[#FDE68A]"
            style={{ left: `${pos(-3)}%`, width: `${pos(-2) - pos(-3)}%` }}
          />
          {/* Optimal Cyan band */}
          <div
            className="absolute inset-y-0 bg-[#A5F3FC]"
            style={{
              left: `${pos(-2)}%`,
              width: `${pos(isBmiOrWfh ? 1 : 2) - pos(-2)}%`,
            }}
          />
          {/* High caution band */}
          <div
            className="absolute inset-y-0 bg-[#FDE68A]"
            style={{
              left: `${pos(isBmiOrWfh ? 1 : 2)}%`,
              width: `${pos(3) - pos(isBmiOrWfh ? 1 : 2)}%`,
            }}
          />
          {/* Severe high (> +3) */}
          <div
            className="absolute inset-y-0 right-0 bg-[#FECACA]"
            style={{ left: `${pos(3)}%` }}
          />

          {/* Median reference line */}
          <div
            className="absolute inset-y-0 w-[2px] bg-[#0891B2]/55"
            style={{ left: `${pos(0)}%` }}
          />
        </div>

        {/* Smooth gliding marker using compositor-only transform inside full-width layer */}
        <div
          className="z-marker-glide pointer-events-none absolute inset-x-0 top-1/2"
          style={{
            transform: `translate3d(${pct}%, -50%, 0)`,
            transition: 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div
            className="-ml-2 h-4 w-4 rounded-full border-2 border-white shadow-md"
            style={{
              backgroundColor: markerColor,
              boxShadow: `0 0 0 3px ${markerColor}28`,
            }}
          />
        </div>
      </div>

      <div className="relative mt-1 h-4 font-mono text-[10px] text-[#4B7888] tabular-nums">
        {ticks.map((sd) => (
          <span
            key={sd}
            className="absolute -translate-x-1/2"
            style={{ left: `${pos(sd)}%` }}
          >
            {sd > 0 ? `+${sd}` : sd}
          </span>
        ))}
      </div>
    </div>
  );
};
