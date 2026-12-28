import React, { useMemo, useRef, useState } from 'react';
import {
  getLmsTable,
  INDICATOR_META,
  type GrowthIndicatorKey,
} from '../data/whoTables';
import type { Sex } from '../lib/ageCalculator';
import { interpolateLMS, valueFromZ, formatZScore } from '../lib/whoZScore';
import type { LocalRecord } from '../lib/storage';

interface GrowthCurveChartProps {
  indicator: GrowthIndicatorKey;
  sex: Sex;
  ageRangeMaxMonths?: number;
  currentPoint?: { x: number; y: number; label?: string; zScore?: number } | null;
  savedRecords: LocalRecord[];
  selectedChildName?: string;
}

const SD_LEVELS = [-3, -2, -1, 0, 1, 2, 3] as const;

const SVG_W = 860;
const SVG_H = 440;
const PAD = { top: 24, right: 64, bottom: 48, left: 60 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

export const GrowthCurveChart: React.FC<GrowthCurveChartProps> = ({
  indicator,
  sex,
  ageRangeMaxMonths,
  currentPoint,
  savedRecords,
  selectedChildName,
}) => {
  const meta = INDICATOR_META[indicator];
  const table = getLmsTable(indicator, sex);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const isHeightX = indicator === 'wflh';
  const minX = table[0][0];
  const maxX = isHeightX
    ? table[table.length - 1][0]
    : Math.min(table[table.length - 1][0], ageRangeMaxMonths ?? 60);

  // Sample dense points along the LMS table for crisp smooth polylines
  const sampled = useMemo(() => {
    const steps = 60;
    const rows: Array<{ x: number; values: Record<number, number> }> = [];
    for (let i = 0; i <= steps; i++) {
      const x = minX + ((maxX - minX) * i) / steps;
      const lms = interpolateLMS(table, x);
      if (!lms) continue;
      const values: Record<number, number> = {};
      for (const sd of SD_LEVELS) {
        values[sd] = valueFromZ(sd, lms.L, lms.M, lms.S);
      }
      rows.push({ x, values });
    }
    return rows;
  }, [table, minX, maxX]);

  // Filter saved history points matching sex, indicator, and optional child filter
  const historyPoints = useMemo(() => {
    return savedRecords
      .filter((rec) => {
        if (rec.type !== 'zscore' || rec.sex !== sex) return false;
        if (selectedChildName && rec.childName !== selectedChildName) return false;
        return true;
      })
      .map((rec) => {
        const snap = rec.indicators?.find((i) => i.indicator === indicator);
        const x = isHeightX ? rec.heightCm : rec.ageMonths;
        if (!snap || x === undefined || x < minX || x > maxX) return null;
        return {
          id: rec.id,
          x,
          y: snap.measuredValue,
          z: snap.zScore,
          childName: rec.childName,
          date: rec.measurementDate,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .sort((a, b) => a.x - b.x);
  }, [savedRecords, sex, indicator, isHeightX, minX, maxX, selectedChildName]);

  // Compute Y axis bounds cleanly encompassing -3/+3 curves and plotted points
  const { minY, maxY, yTicks } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of sampled) {
      if (r.values[-3] < lo) lo = r.values[-3];
      if (r.values[3] > hi) hi = r.values[3];
    }
    if (currentPoint && currentPoint.x >= minX && currentPoint.x <= maxX) {
      lo = Math.min(lo, currentPoint.y);
      hi = Math.max(hi, currentPoint.y);
    }
    for (const hp of historyPoints) {
      lo = Math.min(lo, hp.y);
      hi = Math.max(hi, hp.y);
    }
    const pad = (hi - lo) * 0.08;
    const rawMin = Math.max(0, lo - pad);
    const rawMax = hi + pad;
    const span = rawMax - rawMin;
    const approxStep = span / 6;
    const mag = Math.pow(10, Math.floor(Math.log10(approxStep)));
    const norm = approxStep / mag;
    const step = norm < 1.5 ? 1 * mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;

    const start = Math.floor(rawMin / step) * step;
    const end = Math.ceil(rawMax / step) * step;
    const ticks: number[] = [];
    for (let v = start; v <= end + 1e-6; v += step) {
      ticks.push(Number(v.toFixed(2)));
    }
    return { minY: start, maxY: end, yTicks: ticks };
  }, [sampled, currentPoint, historyPoints, minX, maxX]);

  const xTicks = useMemo(() => {
    const span = maxX - minX;
    let step = 12;
    if (isHeightX) step = 10;
    else if (span <= 24) step = 3;
    else if (span <= 60) step = 6;
    else if (span <= 120) step = 12;
    else step = 24;

    const ticks: number[] = [];
    const start = Math.ceil(minX / step) * step;
    if (minX < start) ticks.push(minX);
    for (let v = start; v <= maxX; v += step) {
      ticks.push(v);
    }
    return ticks;
  }, [minX, maxX, isHeightX]);

  const scaleX = (x: number) => PAD.left + ((x - minX) / (maxX - minX)) * PLOT_W;
  const scaleY = (y: number) => PAD.top + PLOT_H - ((y - minY) / (maxY - minY)) * PLOT_H;

  const pathForSd = (sd: number) =>
    sampled
      .map((r, i) => `${i === 0 ? 'M' : 'L'}${scaleX(r.x).toFixed(1)},${scaleY(r.values[sd]).toFixed(1)}`)
      .join(' ');

  // Shaded area between -2 SD and +2 SD (normal range)
  const normalBandPath = useMemo(() => {
    const upper = sampled.map((r, i) => `${i === 0 ? 'M' : 'L'}${scaleX(r.x).toFixed(1)},${scaleY(r.values[2]).toFixed(1)}`);
    const lower = [...sampled].reverse().map((r) => `L${scaleX(r.x).toFixed(1)},${scaleY(r.values[-2]).toFixed(1)}`);
    return `${upper.join(' ')} ${lower.join(' ')} Z`;
  }, [sampled, minX, maxX, minY, maxY]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    if (svgX < PAD.left || svgX > PAD.left + PLOT_W) {
      setHoverX(null);
      return;
    }
    const xVal = minX + ((svgX - PAD.left) / PLOT_W) * (maxX - minX);
    setHoverX(xVal);
  };

  const hoverLms = useMemo(() => {
    if (hoverX === null) return null;
    const lms = interpolateLMS(table, hoverX);
    if (!lms) return null;
    return {
      x: hoverX,
      sd3n: valueFromZ(-3, lms.L, lms.M, lms.S),
      sd2n: valueFromZ(-2, lms.L, lms.M, lms.S),
      med: lms.M,
      sd2p: valueFromZ(2, lms.L, lms.M, lms.S),
      sd3p: valueFromZ(3, lms.L, lms.M, lms.S),
    };
  }, [hoverX, table]);

  const sdStroke = (sd: number) => {
    if (sd === 0) return { stroke: '#0891B2', width: 2.5, dash: undefined };
    if (Math.abs(sd) === 1) return { stroke: '#64748B', width: 1.0, dash: '3 3' };
    if (Math.abs(sd) === 2) return { stroke: '#D97706', width: 1.5, dash: '5 4' };
    return { stroke: '#DC2626', width: 1.3, dash: undefined };
  };

  const activePointInRange =
    currentPoint && currentPoint.x >= minX && currentPoint.x <= maxX ? currentPoint : null;

  return (
    <div className="relative w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#2C5968]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[#0891B2]" />
            <span>Median (0 SD)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-[#64748B]" />
            <span>±1 SD</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-[1.5px] border-dashed border-[#D97706]" />
            <span>±2 SD</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[#DC2626]" />
            <span>±3 SD</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 rounded-sm bg-[#CFFAFE] border border-[#67E8F9]" />
            <span>Normal (−2 to +2 SD)</span>
          </span>
        </div>
        {hoverLms ? (
          <div className="font-mono text-[11px] text-[#082F3C] tabular-nums">
            {isHeightX ? `${hoverLms.x.toFixed(1)} cm` : `${hoverLms.x.toFixed(1)} mo`}
            <span className="mx-1.5 text-[#06B6D4]">·</span>
            −2 SD {hoverLms.sd2n.toFixed(1)}
            <span className="mx-1.5 text-[#06B6D4]">·</span>
            Median {hoverLms.med.toFixed(1)} {meta.unit}
            <span className="mx-1.5 text-[#06B6D4]">·</span>
            +2 SD {hoverLms.sd2p.toFixed(1)}
          </div>
        ) : (
          <span className="text-[#4B7888]">Hover or tap curve to inspect exact WHO values</span>
        )}
      </div>

      <div className="overflow-x-auto -mx-2 px-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="h-auto w-full min-w-[540px] touch-pan-x cursor-crosshair select-none"
          role="img"
          aria-label={`WHO ${meta.label} growth curve for ${sex === 'boy' ? 'boys' : 'girls'}`}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverX(null)}
        >
          {/* Plot background */}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={PLOT_W}
            height={PLOT_H}
            fill="#FBFEFF"
            stroke="#CBE8F0"
            strokeWidth={1}
          />

          {/* Horizontal gridlines */}
          {yTicks.map((v) => {
            const y = scaleY(v);
            return (
              <g key={`y-${v}`}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + PLOT_W}
                  y2={y}
                  stroke="#EEF2F6"
                  strokeWidth={1}
                />
                <text
                  x={PAD.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#64748B] font-mono text-[11px] tabular-nums"
                >
                  {Number.isInteger(v) ? v : v.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Vertical gridlines */}
          {xTicks.map((v) => {
            const x = scaleX(v);
            return (
              <g key={`x-${v}`}>
                <line
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={PAD.top + PLOT_H}
                  stroke="#EEF2F6"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={PAD.top + PLOT_H + 20}
                  textAnchor="middle"
                  className="fill-[#64748B] font-mono text-[11px] tabular-nums"
                >
                  {v}
                </text>
              </g>
            );
          })}

          {/* Shaded normal band (-2 to +2 SD) */}
          <path d={normalBandPath} fill="#06B6D4" fillOpacity={0.11} />

          {/* SD Curves */}
          {SD_LEVELS.map((sd) => {
            const s = sdStroke(sd);
            const endRow = sampled[sampled.length - 1];
            return (
              <g key={`sd-${sd}`}>
                <path
                  d={pathForSd(sd)}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth={s.width}
                  strokeDasharray={s.dash}
                  strokeLinecap="round"
                />
                {endRow && (
                  <text
                    x={PAD.left + PLOT_W + 8}
                    y={scaleY(endRow.values[sd]) + 4}
                    className="font-mono text-[11px] font-medium"
                    fill={sd === 0 ? '#0891B2' : Math.abs(sd) === 3 ? '#DC2626' : Math.abs(sd) === 2 ? '#D97706' : '#4B7888'}
                  >
                    {sd === 0 ? '0 SD' : sd > 0 ? `+${sd} SD` : `${sd} SD`}
                  </text>
                )}
              </g>
            );
          })}

          {/* Saved history trajectory line */}
          {historyPoints.length > 1 && (
            <path
              d={historyPoints
                .map((p, i) => `${i === 0 ? 'M' : 'L'}${scaleX(p.x).toFixed(1)},${scaleY(p.y).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="#0F172A"
              strokeWidth={1.6}
              strokeOpacity={0.65}
            />
          )}

          {/* Saved history points */}
          {historyPoints.map((p) => (
            <g key={p.id}>
              <circle
                cx={scaleX(p.x)}
                cy={scaleY(p.y)}
                r={4.5}
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth={2}
              />
              <title>
                {p.childName || 'Saved entry'} ({p.date}): {p.y.toFixed(1)} {meta.unit} (Z{' '}
                {formatZScore(p.z)})
              </title>
            </g>
          ))}

          {/* Current live measurement marker */}
          {activePointInRange && (
            <g>
              <line
                x1={scaleX(activePointInRange.x)}
                y1={PAD.top}
                x2={scaleX(activePointInRange.x)}
                y2={PAD.top + PLOT_H}
                stroke="#0891B2"
                strokeWidth={1.2}
                strokeDasharray="3 3"
                strokeOpacity={0.5}
              />
              <circle
                cx={scaleX(activePointInRange.x)}
                cy={scaleY(activePointInRange.y)}
                r={7.5}
                fill="#06B6D4"
                stroke="#FFFFFF"
                strokeWidth={2.5}
              />
              <circle
                cx={scaleX(activePointInRange.x)}
                cy={scaleY(activePointInRange.y)}
                r={12}
                fill="none"
                stroke="#06B6D4"
                strokeWidth={1.5}
                strokeOpacity={0.35}
              />
            </g>
          )}

          {/* Hover crosshair */}
          {hoverLms && (
            <g pointerEvents="none">
              <line
                x1={scaleX(hoverLms.x)}
                y1={PAD.top}
                x2={scaleX(hoverLms.x)}
                y2={PAD.top + PLOT_H}
                stroke="#082F3C"
                strokeWidth={1}
                strokeOpacity={0.28}
              />
              <circle
                cx={scaleX(hoverLms.x)}
                cy={scaleY(hoverLms.med)}
                r={4}
                fill="#0891B2"
              />
            </g>
          )}

          {/* Axis labels */}
          <text
            x={PAD.left + PLOT_W / 2}
            y={SVG_H - 10}
            textAnchor="middle"
            className="fill-[#475569] text-[12px] font-medium"
          >
            {isHeightX ? 'Length / Height (cm)' : 'Age (completed months)'}
          </text>
          <text
            x={18}
            y={PAD.top + PLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${PAD.top + PLOT_H / 2})`}
            className="fill-[#475569] text-[12px] font-medium"
          >
            {meta.label} ({meta.unit})
          </text>
        </svg>
      </div>
    </div>
  );
};
