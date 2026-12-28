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
      <section className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b glass-divider pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              Exact Age Calculator
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Pick a birthdate and today&apos;s date to see exact age in years, months, and days.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[#06B6D4]/12 hover:text-[var(--text-accent)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="age-dob" className="block text-sm font-medium text-[var(--text-primary)]">
              Birthdate
            </label>
            <input
              id="age-dob"
              type="date"
              max={targetDate || undefined}
              value={birthDate}
              onChange={(e) => onChangeBirthDate(e.target.value)}
              className="glass-input mt-1.5 min-h-[48px] w-full rounded-xl px-3.5 py-2 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="age-today" className="text-sm font-medium text-[var(--text-primary)]">
                Today&apos;s date
              </label>
              <button
                type="button"
                onClick={() => onChangeTargetDate(getTodayISO())}
                className="text-xs font-semibold text-[var(--text-accent)] hover:underline cursor-pointer"
              >
                Set to Today
              </button>
            </div>
            <input
              id="age-today"
              type="date"
              value={targetDate}
              onChange={(e) => onChangeTargetDate(e.target.value)}
              className="glass-input mt-1.5 min-h-[48px] w-full rounded-xl px-3.5 py-2 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="age-name" className="block text-sm font-medium text-[var(--text-primary)]">
              Label or name (optional)
            </label>
            <input
              id="age-name"
              type="text"
              maxLength={60}
              placeholder="e.g. Child name"
              value={childName}
              onChange={(e) => onChangeChildName(e.target.value)}
              className="glass-input mt-1.5 min-h-[48px] w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        {!age.isValid && birthDate && targetDate && (
          <p className="mt-4 text-sm font-medium text-[#B91C1C] dark:text-[#F87171]">{age.error}</p>
        )}
      </section>

      {/* Results Area */}
      {age.isValid ? (
        <>
          {/* Combined Exact Age Liquid Glass Hero Card */}
          <section className="animate-card-rise glass-hero rounded-3xl p-6 sm:p-8">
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
                  className="tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/25 whitespace-nowrap cursor-pointer"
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
                  className="tactile-press inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white px-5 py-2 text-sm font-semibold text-[#0E7490] shadow-xs hover:bg-[#ECFEFF] dark:bg-[#22D3EE] dark:text-[#04242E] dark:hover:bg-[#67E8F9] whitespace-nowrap cursor-pointer"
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
            <h2 className="mb-3 px-1 text-base font-semibold text-[var(--text-primary)]">
              Separate Breakdown
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* YEARS Section */}
              <div
                style={{ animationDelay: '30ms' }}
                className="animate-card-rise glass-card glass-card-hover rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[var(--text-accent)]">Years</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {age.years}
                  </span>
                  <span className="text-base text-[var(--text-muted)]">
                    {pluralize(age.years, 'year')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t glass-divider pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Decimal years</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      {age.totalYears.toFixed(3)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Next birthday</span>
                    <span className="font-mono text-xs font-medium text-[var(--text-primary)] tabular-nums">
                      {formatReadableDate(age.nextBirthdayDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* MONTHS Section */}
              <div
                style={{ animationDelay: '75ms' }}
                className="animate-card-rise glass-card glass-card-hover rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[var(--text-accent)]">Months</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {age.months}
                  </span>
                  <span className="text-base text-[var(--text-muted)]">
                    {pluralize(age.months, 'month')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t glass-divider pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Total months</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      {age.totalMonths} mo
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Exact WHO mo</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      {age.totalMonthsExact.toFixed(2)} mo
                    </span>
                  </div>
                </div>
              </div>

              {/* DAYS Section */}
              <div
                style={{ animationDelay: '120ms' }}
                className="animate-card-rise glass-card glass-card-hover rounded-3xl p-5 sm:p-6"
              >
                <p className="text-sm font-semibold text-[var(--text-accent)]">Days</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-mono text-5xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {age.days}
                  </span>
                  <span className="text-base text-[var(--text-muted)]">
                    {pluralize(age.days, 'day')}
                  </span>
                </div>
                <div className="mt-5 space-y-2 border-t glass-divider pt-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Total days</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      {age.totalDays.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Total weeks</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      {age.totalWeeks} wk {age.remainingWeekDays} d
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Compact Details Strip */}
          <section className="glass-card rounded-3xl px-5 py-4 sm:px-6">
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <div className="text-xs text-[var(--text-muted)]">Day of birth</div>
                <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {age.birthWeekday} · {formatReadableDate(birthDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">Reference weekday</div>
                <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {age.targetWeekday} · {formatReadableDate(targetDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">Until next birthday</div>
                <div className="mt-0.5 font-mono font-medium text-[var(--text-accent)] tabular-nums">
                  {age.daysUntilNextBirthday} {pluralize(age.daysUntilNextBirthday, 'day')}
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <section className="glass-card rounded-3xl p-12 text-center">
          <p className="text-base font-semibold text-[var(--text-primary)]">
            Select a birthdate to calculate
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Exact age in years, months, and days will appear instantly with separate totals.
          </p>
        </section>
      )}
    </div>
  );
};
