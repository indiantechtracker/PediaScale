import React, { useMemo, useState } from 'react';
import {
  INDICATOR_META,
  type GrowthIndicatorKey,
} from '../data/whoTables';
import type { Sex } from '../lib/ageCalculator';
import type { LocalRecord } from '../lib/storage';
import { GrowthCurveChart } from './GrowthCurveChart';

interface GrowthCurvesViewProps {
  selectedIndicator: GrowthIndicatorKey;
  onSelectIndicator: (key: GrowthIndicatorKey) => void;
  sex: Sex;
  onSelectSex: (sex: Sex) => void;
  currentPointMap: Partial<Record<GrowthIndicatorKey, { x: number; y: number; zScore: number }>>;
  savedRecords: LocalRecord[];
}

const INDICATOR_ORDER: GrowthIndicatorKey[] = ['wfa', 'lhfa', 'wflh', 'bfa'];

export const GrowthCurvesView: React.FC<GrowthCurvesViewProps> = ({
  selectedIndicator,
  onSelectIndicator,
  sex,
  onSelectSex,
  currentPointMap,
  savedRecords,
}) => {
  const [rangeMonths, setRangeMonths] = useState<number>(60);
  const [childFilter, setChildFilter] = useState<string>('');

  const meta = INDICATOR_META[selectedIndicator];

  const uniqueChildren = useMemo(() => {
    const set = new Set<string>();
    for (const r of savedRecords) {
      if (r.type === 'zscore' && r.sex === sex && r.childName) {
        set.add(r.childName);
      }
    }
    return Array.from(set).sort();
  }, [savedRecords, sex]);

  const effectiveRange = useMemo(() => {
    if (selectedIndicator === 'wflh') return 120;
    if (selectedIndicator === 'wfa') return Math.min(rangeMonths, 120);
    return rangeMonths;
  }, [selectedIndicator, rangeMonths]);

  const currentPoint = currentPointMap[selectedIndicator] ?? null;

  const availableRanges = useMemo(() => {
    const list: Array<{ label: string; months: number }> = [
      { label: '0–24 mo', months: 24 },
      { label: '0–5 yrs', months: 60 },
    ];
    if (selectedIndicator === 'wfa' || selectedIndicator === 'lhfa' || selectedIndicator === 'bfa') {
      list.push({ label: '0–10 yrs', months: 120 });
    }
    if (selectedIndicator === 'lhfa' || selectedIndicator === 'bfa') {
      list.push({ label: '0–19 yrs', months: 228 });
    }
    return list;
  }, [selectedIndicator]);

  return (
    <div className="space-y-4">
      <section className="cyan-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6F5F9] pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#082F3C] sm:text-2xl">
              WHO Growth Curves
            </h1>
            <p className="mt-1 text-sm text-[#4B7888]">
              {meta.label} ({sex === 'boy' ? 'Boys' : 'Girls'})
              {selectedIndicator !== 'wflh' &&
                ` · 0 to ${effectiveRange === 24 ? '24 months' : `${effectiveRange / 12} years`}`}
              {selectedIndicator === 'wflh' && ' · 45 to 120 cm'}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#E6F5F9] p-1">
            {(['girl', 'boy'] as Sex[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSex(s)}
                className={`tactile-press min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                  sex === s
                    ? 'bg-gradient-to-r from-[#0891B2] to-[#06B6D4] text-white shadow-xs'
                    : 'text-[#2C5968] hover:text-[#082F3C]'
                }`}
              >
                {s === 'girl' ? 'Girls' : 'Boys'}
              </button>
            ))}
          </div>
        </div>

        {/* Indicator tabs + range controls */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#E6F5F9] p-1 sm:inline-flex">
            {INDICATOR_ORDER.map((key) => {
              const info = INDICATOR_META[key];
              const active = selectedIndicator === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectIndicator(key)}
                  className={`tactile-press min-h-[38px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    active ? 'bg-white text-[#0891B2] shadow-xs' : 'text-[#4B7888] hover:text-[#082F3C]'
                  }`}
                >
                  {info.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIndicator !== 'wflh' && (
              <div className="flex items-center gap-0.5 rounded-xl bg-[#E6F5F9] p-1">
                {availableRanges.map((opt) => (
                  <button
                    key={opt.months}
                    type="button"
                    onClick={() => setRangeMonths(opt.months)}
                    className={`tactile-press min-h-[34px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      effectiveRange === opt.months
                        ? 'bg-white text-[#0891B2] shadow-xs'
                        : 'text-[#4B7888] hover:text-[#082F3C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {uniqueChildren.length > 0 && (
              <select
                aria-label="Filter saved trajectory by child"
                value={childFilter}
                onChange={(e) => setChildFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3 text-xs font-medium text-[#082F3C]"
              >
                <option value="">All saved entries ({uniqueChildren.length})</option>
                {uniqueChildren.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* SVG Chart */}
        <div className="mt-5">
          <GrowthCurveChart
            indicator={selectedIndicator}
            sex={sex}
            ageRangeMaxMonths={effectiveRange}
            currentPoint={currentPoint}
            savedRecords={savedRecords}
            selectedChildName={childFilter || undefined}
          />
        </div>
      </section>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="cyan-card rounded-2xl p-4">
          <div className="text-xs text-[#4B7888]">Active measurement (cyan dot)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#082F3C] tabular-nums">
            {currentPoint
              ? `${currentPoint.y.toFixed(meta.unit === 'kg/m²' ? 2 : 1)} ${meta.unit}`
              : 'Not entered'}
          </div>
          {currentPoint && (
            <div className="mt-0.5 font-mono text-xs font-medium text-[#0891B2] tabular-nums">
              Z {currentPoint.zScore > 0 ? '+' : ''}
              {currentPoint.zScore.toFixed(2)} SD
            </div>
          )}
        </div>
        <div className="cyan-card rounded-2xl p-4">
          <div className="text-xs text-[#4B7888]">Saved history points (outlined dots)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#082F3C] tabular-nums">
            {
              savedRecords.filter(
                (r) =>
                  r.type === 'zscore' &&
                  r.sex === sex &&
                  (!childFilter || r.childName === childFilter) &&
                  r.indicators?.some((i) => i.indicator === selectedIndicator)
              ).length
            }
          </div>
          <div className="mt-0.5 text-xs text-[#4B7888]">Stored locally on this device</div>
        </div>
        <div className="cyan-card rounded-2xl p-4">
          <div className="text-xs text-[#4B7888]">WHO reference source</div>
          <div className="mt-1 text-sm font-semibold text-[#082F3C]">
            {effectiveRange <= 60 || selectedIndicator === 'wflh'
              ? 'WHO 2006 Standards'
              : 'WHO 2006 & 2007 Reference'}
          </div>
          <div className="mt-0.5 text-xs text-[#4B7888]">Embedded offline · LMS method</div>
        </div>
      </section>
    </div>
  );
};
