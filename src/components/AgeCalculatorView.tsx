import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, RotateCcw, Save } from 'lucide-react';
import {
  calculateExactAge,
  formatExactAgeLong,
  formatReadableDate,
  getTodayISO,
  pluralize,
  type Sex,
} from '../lib/ageCalculator';
import { generateRecordId, type LocalRecord } from '../lib/storage';

interface AgeCalculatorViewProps {
  birthDate: string;
  targetDate: string;
  childName: string;
  sex: Sex;
  onChangeBirthDate: (d: string) => void;
  onChangeTargetDate: (d: string) => void;
  onChangeChildName: (n: string) => void;
  onSaveRecord: (rec: LocalRecord) => boolean;
  onSendToZScore: () => void;
}

export const AgeCalculatorView: React.FC<AgeCalculatorViewProps> = ({
  birthDate,
  targetDate,
  childName,
  sex,
  onChangeBirthDate,
  onChangeTargetDate,
  onChangeChildName,
  onSaveRecord,
  onSendToZScore,
}) => {
  const [savedState, setSavedState] = useState<'idle' | 'saved' | 'error'>('idle');

  const age = useMemo(
    () => calculateExactAge(birthDate, targetDate),
    [birthDate, targetDate]
  );

  const handleReset = () => {
    onChangeBirthDate('');
    onChangeTargetDate(getTodayISO());
    onChangeChildName('');
  };

  const handleSave = () => {
    if (!age.isValid) return;
    const rec: LocalRecord = {
      id: generateRecordId(),
      type: 'age',
      savedAt: new Date().toISOString(),
      childName: childName.trim() || 'Age check',
      sex,
      ageMode: 'dates',
      birthDate,
      measurementDate: targetDate,
      ageMonths: age.totalMonthsExact,
      ageSummary: `${age.years} yr, ${age.months} mo, ${age.days} d`,
      exactYears: age.years,
      exactMonths: age.months,
      exactDays: age.days,
      totalDays: age.totalDays,
    };
    const ok = onSaveRecord(rec);
    setSavedState(ok ? 'saved' : 'error');
    window.setTimeout(() => setSavedState('idle'), 2400);
  };

  return (
    <div className="space-y-5">
      {/* Inputs Card */}
      <section className="cyan-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6F5F9] pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#082F3C] sm:text-2xl">
              Exact Age Calculator
            </h1>
            <p className="mt-1 text-sm text-[#4B7888]">
              Pick a birthdate and today&apos;s date to see exact age in years, months, and days.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#2C5968] hover:bg-[#ECFEFF] hover:text-[#0891B2] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="age-dob" className="block text-sm font-medium text-[#082F3C]">
              Birthdate
            </label>
            <input
              id="age-dob"
              type="date"
              max={targetDate || undefined}
              value={birthDate}
              onChange={(e) => onChangeBirthDate(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="age-today" className="text-sm font-medium text-[#082F3C]">
                Today&apos;s date
              </label>
              <button
                type="button"
                onClick={() => onChangeTargetDate(getTodayISO())}
                className="text-xs font-semibold text-[#0891B2] hover:underline cursor-pointer"
              >
                Set to Today
              </button>
            </div>
            <input
              id="age-today"
              type="date"
              value={targetDate}
              onChange={(e) => onChangeTargetDate(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 font-mono text-sm text-[#082F3C] tabular-nums transition-colors focus:border-[#06B6D4] focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="age-name" className="block text-sm font-medium text-[#082F3C]">
              Label or name (optional)
            </label>
            <input
              id="age-name"
              type="text"
              maxLength={60}
              placeholder="e.g. Child name"
              value={childName}
              onChange={(e) => onChangeChildName(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3.5 py-2 text-sm text-[#082F3C] transition-colors focus:border-[#06B6D4] focus:bg-white"
            />
          </div>
        </div>

        {!age.isValid && birthDate && targetDate && (
          <p className="mt-4 text-sm font-medium text-[#B91C1C]">{age.error}</p>
        )}
      </section>

      {/* Results Area */}
      {age.isValid ? (
        <>
          {/* Combined Exact Age Cyan Hero Card */}
          <section className="animate-card-rise cyan-hero-surface rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#CFFAFE]">
                  Exact age · {formatReadableDate(birthDate)} to {formatReadableDate(targetDate)}
                </p>
                <div className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl text-balance">
                  {formatExactAgeLong(age)}
                </div>
                <p className="mt-3 text-sm text-[#ECFEFF]/90">
                  {age.whoAgeBandLabel}
                  {age.isBirthdayToday && (
                    <>
                      <span className="mx-2 opacity-60" aria-hidden="true">·</span>
                      <span className="font-semibold text-white">Birthday today</span>
                    </>
                  )}
                </p>
              </div>

              <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={handleSave}
                  className="tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white backdrop-blur-xs hover:bg-white/25 whitespace-nowrap cursor-pointer"
                >
                  {savedState === 'saved' ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>Save Age Check</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onSendToZScore}
                  className="tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white px-5 py-2 text-sm font-semibold text-[#0E7490] shadow-xs hover:bg-[#ECFEFF] whitespace-nowrap cursor-pointer"
                >
                  <span>Use in Z-Score</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            {savedState === 'error' && (
              <p className="mt-3 text-xs text-[#FEE2E2]">
                Could not save to local storage on this device.
              </p>
            )}
          </section>

          {/* Separate Dedicated Sections for Years, Months, and Days */}
          <section aria-label="Separate breakdown by years, months, and days">
            <h2 className="mb-3 px-1 text-base font-semibold text-[#082F3C]">
              Separate Breakdown
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* YEARS Section */}
              <div
                style={{ animationDelay: '30ms' }}
                className="animate-card-rise cyan-card cyan-card-interactive rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[#0891B2]">Years</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[#082F3C] tabular-nums">
                    {age.years}
                  </span>
                  <span className="text-base text-[#4B7888]">
                    {pluralize(age.years, 'year')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t border-[#E6F5F9] pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Decimal years</span>
                    <span className="font-mono font-medium text-[#082F3C] tabular-nums">
                      {age.totalYears.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Next birthday</span>
                    <span className="font-mono text-xs font-medium text-[#082F3C] tabular-nums">
                      {formatReadableDate(age.nextBirthdayDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* MONTHS Section */}
              <div
                style={{ animationDelay: '75ms' }}
                className="animate-card-rise cyan-card cyan-card-interactive rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[#0891B2]">Months</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[#082F3C] tabular-nums">
                    {age.months}
                  </span>
                  <span className="text-base text-[#4B7888]">
                    {pluralize(age.months, 'month')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t border-[#E6F5F9] pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Total months</span>
                    <span className="font-mono font-medium text-[#082F3C] tabular-nums">
                      {age.totalMonths} mo
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Exact WHO mo</span>
                    <span className="font-mono font-medium text-[#082F3C] tabular-nums">
                      {age.totalMonthsExact.toFixed(2)} mo
                    </span>
                  </div>
                </div>
              </div>

              {/* DAYS Section */}
              <div
                style={{ animationDelay: '120ms' }}
                className="animate-card-rise cyan-card cyan-card-interactive rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[#0891B2]">Days</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[#082F3C] tabular-nums">
                    {age.days}
                  </span>
                  <span className="text-base text-[#4B7888]">
                    {pluralize(age.days, 'day')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t border-[#E6F5F9] pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Total days</span>
                    <span className="font-mono font-medium text-[#082F3C] tabular-nums">
                      {age.totalDays.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4B7888]">Total weeks</span>
                    <span className="font-mono font-medium text-[#082F3C] tabular-nums">
                      {age.totalWeeks} wk {age.remainingWeekDays} d
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Compact Details Strip */}
          <section className="cyan-card rounded-3xl px-5 py-4 sm:px-6">
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <div className="text-xs text-[#4B7888]">Day of birth</div>
                <div className="mt-0.5 font-medium text-[#082F3C]">
                  {age.birthWeekday} · {formatReadableDate(birthDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B7888]">Reference weekday</div>
                <div className="mt-0.5 font-medium text-[#082F3C]">
                  {age.targetWeekday} · {formatReadableDate(targetDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#4B7888]">Until next birthday</div>
                <div className="mt-0.5 font-mono font-medium text-[#0891B2] tabular-nums">
                  {age.daysUntilNextBirthday} {pluralize(age.daysUntilNextBirthday, 'day')}
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <section className="cyan-card rounded-3xl p-12 text-center">
          <p className="text-base font-semibold text-[#082F3C]">Select a birthdate to calculate</p>
          <p className="mt-1 text-sm text-[#4B7888]">
            Exact age in years, months, and days will appear instantly with separate totals.
          </p>
        </section>
      )}
    </div>
  );
};
