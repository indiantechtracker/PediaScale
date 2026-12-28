import React, { useMemo, useState } from 'react';
import {
  Printer,
  RotateCcw,
  Save,
  TrendingUp,
  Check,
  CalendarDays,
} from 'lucide-react';
import {
  calculateExactAge,
  formatExactAgeLong,
  getTodayISO,
  type Sex,
} from '../lib/ageCalculator';
import {
  evaluateGrowthAssessment,
  formatPercentile,
  formatZScore,
  type SeverityTone,
  type ZScoreResult,
} from '../lib/whoZScore';
import {
  fromCm,
  fromKg,
  generateRecordId,
  toCm,
  toKg,
  type LocalRecord,
} from '../lib/storage';
import type { GrowthIndicatorKey } from '../data/whoTables';
import { ZScoreScaleBar } from './ZScoreScaleBar';

export interface ZScoreFormState {
  childName: string;
  notes: string;
  sex: Sex;
  ageMode: 'dates' | 'manual';
  birthDate: string;
  measurementDate: string;
  manualMonths: string;
  weight: string;
  height: string;
  measuredPosition: 'recumbent' | 'standing';
}

interface ZScoreViewProps {
  form: ZScoreFormState;
  setForm: React.Dispatch<React.SetStateAction<ZScoreFormState>>;
  weightUnit: 'kg' | 'lb';
  lengthUnit: 'cm' | 'in';
  onChangeWeightUnit: (u: 'kg' | 'lb') => void;
  onChangeLengthUnit: (u: 'cm' | 'in') => void;
  onSaveRecord: (record: LocalRecord) => boolean;
  onOpenAgeCalculator: () => void;
  onInspectCurve: (indicator: GrowthIndicatorKey) => void;
  onReset: () => void;
}

function toneTextClass(tone: SeverityTone): string {
  switch (tone) {
    case 'critical':
      return 'text-[#B91C1C]';
    case 'caution':
      return 'text-[#B45309]';
    case 'neutral':
      return 'text-[#0284C7]';
    default:
      return 'text-[#0E7490]';
  }
}

function toneGlyph(tone: SeverityTone): string {
  switch (tone) {
    case 'critical':
      return '✖';
    case 'caution':
      return '▲';
    case 'neutral':
      return '◆';
    default:
      return '●';
  }
}

export const ZScoreView: React.FC<ZScoreViewProps> = ({
  form,
  setForm,
  weightUnit,
  lengthUnit,
  onChangeWeightUnit,
  onChangeLengthUnit,
  onSaveRecord,
  onOpenAgeCalculator,
  onInspectCurve,
  onReset,
}) => {
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saved' | 'error'>('idle');

  const ageCalc = useMemo(
    () => calculateExactAge(form.birthDate, form.measurementDate),
    [form.birthDate, form.measurementDate]
  );

  const effectiveAgeMonths = useMemo(() => {
    if (form.ageMode === 'manual') {
      const parsed = parseFloat(form.manualMonths);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : NaN;
    }
    return ageCalc.isValid ? ageCalc.totalMonthsExact : NaN;
  }, [form.ageMode, form.manualMonths, ageCalc]);

  const weightKg = useMemo(() => {
    const val = parseFloat(form.weight);
    return Number.isFinite(val) && val > 0 ? toKg(val, weightUnit) : undefined;
  }, [form.weight, weightUnit]);

  const heightCm = useMemo(() => {
    const val = parseFloat(form.height);
    return Number.isFinite(val) && val > 0 ? toCm(val, lengthUnit) : undefined;
  }, [form.height, lengthUnit]);

  const assessment = useMemo(() => {
    if (!Number.isFinite(effectiveAgeMonths) || effectiveAgeMonths < 0) return null;
    if (!weightKg && !heightCm) return null;
    return evaluateGrowthAssessment({
      sex: form.sex,
      ageMonths: effectiveAgeMonths,
      weightKg,
      heightCm,
      measuredPosition: form.measuredPosition,
    });
  }, [form.sex, effectiveAgeMonths, weightKg, heightCm, form.measuredPosition]);

  const handleUnitWeightToggle = (next: 'kg' | 'lb') => {
    if (next === weightUnit) return;
    const current = parseFloat(form.weight);
    if (Number.isFinite(current) && current > 0) {
      const kg = toKg(current, weightUnit);
      const converted = fromKg(kg, next);
      setForm((prev) => ({ ...prev, weight: converted.toFixed(next === 'kg' ? 2 : 1) }));
    }
    onChangeWeightUnit(next);
  };

  const handleUnitLengthToggle = (next: 'cm' | 'in') => {
    if (next === lengthUnit) return;
    const hVal = parseFloat(form.height);
    setForm((prev) => ({
      ...prev,
      height:
        Number.isFinite(hVal) && hVal > 0
          ? fromCm(toCm(hVal, lengthUnit), next).toFixed(1)
          : prev.height,
    }));
    onChangeLengthUnit(next);
  };

  const handleSave = () => {
    if (!assessment || assessment.results.length === 0) return;
    const rec: LocalRecord = {
      id: generateRecordId(),
      type: 'zscore',
      savedAt: new Date().toISOString(),
      childName: form.childName.trim() || 'Unnamed child',
      notes: form.notes.trim() || undefined,
      sex: form.sex,
      ageMode: form.ageMode,
      birthDate: form.ageMode === 'dates' ? form.birthDate : undefined,
      measurementDate: form.measurementDate || getTodayISO(),
      ageMonths: effectiveAgeMonths,
      ageSummary:
        form.ageMode === 'dates' && ageCalc.isValid
          ? `${ageCalc.years} yr, ${ageCalc.months} mo, ${ageCalc.days} d`
          : `${effectiveAgeMonths.toFixed(1)} mo`,
      exactYears: form.ageMode === 'dates' && ageCalc.isValid ? ageCalc.years : undefined,
      exactMonths: form.ageMode === 'dates' && ageCalc.isValid ? ageCalc.months : undefined,
      exactDays: form.ageMode === 'dates' && ageCalc.isValid ? ageCalc.days : undefined,
      totalDays: form.ageMode === 'dates' && ageCalc.isValid ? ageCalc.totalDays : undefined,
      weightKg,
      heightCm: assessment.adjustedHeightCm,
      measuredPosition: form.measuredPosition,
      bmi: assessment.bmi,
      indicators: assessment.results.map((r) => ({
        indicator: r.indicator,
        shortLabel: r.shortLabel,
        label: r.label,
        zScore: r.zScore,
        percentile: r.percentile,
        classification: r.classification,
        tone: r.tone,
        measuredValue: r.measuredValue,
        unit: r.unit,
        median: r.M,
      })),
    };
    const ok = onSaveRecord(rec);
    setSaveFeedback(ok ? 'saved' : 'error');
    window.setTimeout(() => setSaveFeedback('idle'), 2400);
  };

  const renderResultCard = (r: ZScoreResult, index: number) => {
    const isBmiOrWfh = r.indicator === 'bfa' || r.indicator === 'wflh';
    const decimals = r.unit === 'kg/m²' ? 2 : 1;

    return (
      <article
        key={r.indicator}
        style={{ animationDelay: `${index * 45}ms` }}
        className="animate-card-rise cyan-card cyan-card-interactive rounded-3xl p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#082F3C]">{r.label}</h3>
            <p className="mt-0.5 text-xs text-[#4B7888]">
              {r.sourceStandard}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {r.measuredValue.toFixed(decimals)} {r.unit}
              {r.wasRestricted && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  SD23 adjusted
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onInspectCurve(r.indicator)}
            className="tactile-press no-print inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#ECFEFF] px-3 py-1.5 text-xs font-medium text-[#0E7490] hover:bg-[#CFFAFE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Curve</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[32px] font-semibold leading-none tracking-tight text-[#082F3C] tabular-nums sm:text-4xl">
              {formatZScore(r.zScore)}
            </span>
            <span className="font-mono text-xs font-medium text-[#4B7888]">SD</span>
          </div>
          <div className="text-right">
            <div className={`text-sm font-semibold ${toneTextClass(r.tone)}`}>
              <span aria-hidden="true" className="mr-1.5">
                {toneGlyph(r.tone)}
              </span>
              {r.classification}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#4B7888] tabular-nums">
              {formatPercentile(r.percentile)} percentile
            </div>
          </div>
        </div>

        <ZScoreScaleBar zScore={r.zScore} tone={r.tone} isBmiOrWfh={isBmiOrWfh} />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6F5F9] pt-3 text-xs text-[#2C5968]">
          <span className="font-mono tabular-nums text-[#4B7888]">
            −2 SD {r.sdMinus2.toFixed(decimals)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Median {r.M.toFixed(decimals)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            +2 SD {r.sdPlus2.toFixed(decimals)} {r.unit}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#4B7888]">{r.clinicalNote}</p>
      </article>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
      {/* Left Input Column */}
      <section
        aria-label="Child measurement inputs"
        className="cyan-card rounded-3xl p-5 sm:p-6 lg:col-span-5 xl:col-span-4 no-print"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#E6F5F9] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#082F3C]">Child Measurements</h2>
            <p className="mt-0.5 text-xs text-[#4B7888]">
              WHO 2006 (0–5 yrs) &amp; 2007 (5–19 yrs)
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#2C5968] hover:bg-[#ECFEFF] hover:text-[#0891B2] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Sex Selector */}
          <div>
            <label className="block text-sm font-medium text-[#082F3C]">Sex</label>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-[#E6F5F9] p-1">
              {(['girl', 'boy'] as Sex[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, sex: s }))}
                  className={`tactile-press min-h-[46px] rounded-xl text-sm font-semibold cursor-pointer ${
                    form.sex === s
                      ? 'bg-gradient-to-r from-[#0891B2] to-[#06B6D4] text-white shadow-sm shadow-[#0891B2]/20'
                      : 'text-[#2C5968] hover:text-[#082F3C]'
                  }`}
                >
                  {s === 'girl' ? 'Girl' : 'Boy'}
                </button>
              ))}
            </div>
          </div>

          {/* Age Entry Mode */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium text-[#082F3C]">Age entry</label>
              <div className="flex items-center gap-0.5 rounded-xl bg-[#E6F5F9] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, ageMode: 'dates' }))}
                  className={`tactile-press min-h-[34px] rounded-lg px-3 font-medium cursor-pointer ${
                    form.ageMode === 'dates'
                      ? 'bg-white text-[#0891B2] shadow-xs'
                      : 'text-[#4B7888] hover:text-[#082F3C]'
                  }`}
                >
                  By dates
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, ageMode: 'manual' }))}
                  className={`tactile-press min-h-[34px] rounded-lg px-3 font-medium cursor-pointer ${
                    form.ageMode === 'manual'
                      ? 'bg-white text-[#0891B2] shadow-xs'
                      : 'text-[#4B7888] hover:text-[#082F3C]'
                  }`}
                >
                  By months
                </button>
              </div>
            </div>

            {form.ageMode === 'dates' ? (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="z-dob" className="block text-xs font-medium text-[#2C5968]">
                    Birth date
                  </label>
                  <input
                    id="z-dob"
                    type="date"
                    max={form.measurementDate || getTodayISO()}
                    value={form.birthDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, birthDate: e.target.value }))}
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="z-mdate" className="block text-xs font-medium text-[#2C5968]">
                      Today&apos;s date
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, measurementDate: getTodayISO() }))
                      }
                      className="text-xs font-semibold text-[#0891B2] hover:underline cursor-pointer"
                    >
                      Today
                    </button>
                  </div>
                  <input
                    id="z-mdate"
                    type="date"
                    value={form.measurementDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, measurementDate: e.target.value }))
                    }
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
                  />
                </div>
                {!ageCalc.isValid && form.birthDate && form.measurementDate && (
                  <p className="sm:col-span-2 text-xs font-medium text-[#B91C1C]">
                    {ageCalc.error}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-3">
                <label htmlFor="z-manual-mo" className="block text-xs font-medium text-[#2C5968]">
                  Age in months (0–228)
                </label>
                <input
                  id="z-manual-mo"
                  type="number"
                  step="0.1"
                  min="0"
                  max="228"
                  inputMode="decimal"
                  placeholder="e.g. 18.0"
                  value={form.manualMonths}
                  onChange={(e) => setForm((prev) => ({ ...prev, manualMonths: e.target.value }))}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
                />
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-[#E6F5F9] pt-5">
            {/* Weight */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="z-weight" className="text-sm font-medium text-[#082F3C]">
                  Weight
                </label>
                <div className="flex items-center gap-0.5 rounded-lg bg-[#E6F5F9] p-0.5 font-mono text-xs">
                  {(['kg', 'lb'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => handleUnitWeightToggle(u)}
                      className={`tactile-press min-h-[30px] rounded-md px-2.5 font-medium cursor-pointer ${
                        weightUnit === u ? 'bg-white text-[#0891B2] shadow-xs' : 'text-[#4B7888]'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="z-weight"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder={weightUnit === 'kg' ? 'e.g. 10.20' : 'e.g. 22.5'}
                value={form.weight}
                onChange={(e) => setForm((prev) => ({ ...prev, weight: e.target.value }))}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
              />
            </div>

            {/* Length / Height */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="z-height" className="text-sm font-medium text-[#082F3C]">
                  {Number.isFinite(effectiveAgeMonths) && effectiveAgeMonths < 24
                    ? 'Length'
                    : 'Height'}
                </label>
                <div className="flex items-center gap-0.5 rounded-lg bg-[#E6F5F9] p-0.5 font-mono text-xs">
                  {(['cm', 'in'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => handleUnitLengthToggle(u)}
                      className={`tactile-press min-h-[30px] rounded-md px-2.5 font-medium cursor-pointer ${
                        lengthUnit === u ? 'bg-white text-[#0891B2] shadow-xs' : 'text-[#4B7888]'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="z-height"
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                placeholder={lengthUnit === 'cm' ? 'e.g. 80.7' : 'e.g. 31.8'}
                value={form.height}
                onChange={(e) => setForm((prev) => ({ ...prev, height: e.target.value }))}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
              />
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-[#E6F5F9] p-1">
                {(['recumbent', 'standing'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, measuredPosition: pos }))}
                    className={`tactile-press min-h-[38px] rounded-lg text-xs font-medium cursor-pointer ${
                      form.measuredPosition === pos
                        ? 'bg-white text-[#0891B2] shadow-xs'
                        : 'text-[#4B7888] hover:text-[#082F3C]'
                    }`}
                  >
                    {pos === 'recumbent' ? 'Lying down' : 'Standing up'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Optional label for saving locally */}
          <div className="space-y-3 border-t border-[#E6F5F9] pt-5">
            <div>
              <label htmlFor="z-name" className="block text-sm font-medium text-[#082F3C]">
                Child name or ID
              </label>
              <input
                id="z-name"
                type="text"
                maxLength={60}
                placeholder="Optional — saved only on this phone"
                value={form.childName}
                onChange={(e) => setForm((prev) => ({ ...prev, childName: e.target.value }))}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 text-sm text-[#082F3C] transition-colors focus:border-[#06B6D4] focus:bg-white"
              />
            </div>
            <div>
              <label htmlFor="z-notes" className="block text-xs font-medium text-[#2C5968]">
                Note (optional)
              </label>
              <input
                id="z-notes"
                type="text"
                maxLength={120}
                placeholder="e.g. Monthly check"
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 text-sm text-[#082F3C] transition-colors focus:border-[#06B6D4] focus:bg-white"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Right Results Stage */}
      <section aria-label="WHO Z-score assessment results" className="space-y-4 lg:col-span-7 xl:col-span-8">
        {/* Vibrant Cyan Hero Age Summary Card */}
        <div className="cyan-hero-surface rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#CFFAFE]">
                {form.childName.trim() ? `${form.childName.trim()} · ` : ''}
                {form.sex === 'girl' ? 'Girl' : 'Boy'}
                <span className="mx-1.5 opacity-70" aria-hidden="true">·</span>
                {form.measurementDate || getTodayISO()}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl text-balance">
                {form.ageMode === 'dates' && ageCalc.isValid
                  ? formatExactAgeLong(ageCalc)
                  : Number.isFinite(effectiveAgeMonths)
                  ? `${effectiveAgeMonths.toFixed(1)} months`
                  : 'Enter valid age'}
              </h1>
              {form.ageMode === 'dates' && ageCalc.isValid && (
                <p className="mt-1.5 font-mono text-xs text-[#ECFEFF]/90 tabular-nums">
                  {ageCalc.totalMonths} mo completed ({ageCalc.totalMonthsExact.toFixed(2)} exact)
                  <span className="mx-1.5 opacity-60" aria-hidden="true">·</span>
                  {ageCalc.totalDays.toLocaleString()} days
                  {assessment?.bmi !== undefined && (
                    <>
                      <span className="mx-1.5 opacity-60" aria-hidden="true">·</span>
                      BMI {assessment.bmi.toFixed(2)}
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              {form.ageMode === 'dates' && (
                <button
                  type="button"
                  onClick={onOpenAgeCalculator}
                  className="tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs hover:bg-white/25 whitespace-nowrap cursor-pointer"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>Full Age</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!assessment || assessment.results.length === 0}
                className="tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs hover:bg-white/25 disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!assessment || assessment.results.length === 0}
                className="tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0E7490] shadow-xs hover:bg-[#ECFEFF] disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                {saveFeedback === 'saved' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Saved Locally</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>Save to Device</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {saveFeedback === 'error' && (
            <p className="mt-3 text-xs font-medium text-[#FEE2E2]">
              Could not save to local device storage. Storage may be full or restricted.
            </p>
          )}

          {assessment?.heightAdjustmentNote && (
            <p className="mt-3 border-t border-white/20 pt-3 text-xs text-[#FEF3C7]">
              ▲ {assessment.heightAdjustmentNote}
            </p>
          )}
        </div>

        {/* Classification Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-xs text-[#2C5968]">
          <span className="font-semibold text-[#0E7490]">
            <span aria-hidden="true" className="mr-1">●</span>Normal (−2 to +1/+2 SD)
          </span>
          <span className="font-semibold text-[#B45309]">
            <span aria-hidden="true" className="mr-1">▲</span>MAM - Moderate (−3 to −2 SD)
          </span>
          <span className="font-semibold text-[#B91C1C]">
            <span aria-hidden="true" className="mr-1">✖</span>SAM - Severe (below −3 SD)
          </span>
        </div>

        {/* Z-Score Indicator Cards */}
        {assessment && assessment.results.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {assessment.results.map((r, i) => renderResultCard(r, i))}
          </div>
        ) : (
          <div className="cyan-card rounded-3xl p-10 text-center">
            <p className="text-base font-semibold text-[#082F3C]">
              Enter age and weight or height
            </p>
            <p className="mt-1 text-sm text-[#4B7888]">
              Results compute instantly offline using WHO growth standards.
            </p>
          </div>
        )}

        {/* Skipped / Out-of-Range Indicators */}
        {assessment && assessment.skippedIndicators.length > 0 && (
          <div className="rounded-2xl border border-[#CBE8F0] bg-[#ECFEFF]/70 px-5 py-4 text-xs text-[#2C5968]">
            <div className="font-semibold text-[#082F3C]">Indicators not applicable for this entry</div>
            <ul className="mt-2 space-y-1">
              {assessment.skippedIndicators.map((item) => (
                <li key={item.label}>
                  <span className="font-medium text-[#082F3C]">{item.label}</span>
                  <span className="mx-1.5 text-[#0891B2]" aria-hidden="true">—</span>
                  <span>{item.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="px-1 text-xs leading-relaxed text-[#4B7888]">
          Calculated offline with the WHO LMS Box-Cox method (with SD23 tail adjustment for weight-based
          indicators outside ±3 SD). Growth screening values support review and do not replace
          examination by a qualified health professional.
        </p>
      </section>
    </div>
  );
};
