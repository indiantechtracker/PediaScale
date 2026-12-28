/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  History,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import {
  calculateExactAge,
  getTodayISO,
} from './lib/ageCalculator';
import {
  fromCm,
  fromKg,
  loadPrefs,
  loadRecords,
  recordsToCSV,
  savePrefs,
  saveRecords,
  toCm,
  toKg,
  triggerFileDownload,
  type LocalRecord,
  type UserPrefs,
} from './lib/storage';
import { evaluateGrowthAssessment } from './lib/whoZScore';
import type { GrowthIndicatorKey } from './data/whoTables';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSystemTheme } from './hooks/useSystemTheme';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ZScoreView, type ZScoreFormState } from './components/ZScoreView';
import { AgeCalculatorView } from './components/AgeCalculatorView';
import { GrowthCurvesView } from './components/GrowthCurvesView';
import { HistoryView } from './components/HistoryView';
import { runLiquidStretchAnimation } from './components/SlidingSegment';

type TabKey = 'zscore' | 'age' | 'curves' | 'history';

function getMonthsAgoISO(monthsAgo: number): string {
  const now = new Date();
  const dt = new Date(Date.UTC(now.getFullYear(), now.getMonth() - monthsAgo, now.getDate()));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createInitialForm(): ZScoreFormState {
  return {
    childName: '',
    notes: '',
    sex: 'girl',
    ageMode: 'dates',
    birthDate: getMonthsAgoISO(18),
    measurementDate: getTodayISO(),
    manualMonths: '18',
    weight: '10.2',
    height: '80.7',
    measuredPosition: 'recumbent',
  };
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; mobileLabel: string }> = [
  { key: 'zscore', label: 'Z-Score', mobileLabel: 'Z-Score' },
  { key: 'age', label: 'Age Calculator', mobileLabel: 'Age' },
  { key: 'curves', label: 'Growth Curves', mobileLabel: 'Curves' },
  { key: 'history', label: 'Saved Records', mobileLabel: 'Records' },
];

export default function App() {
  useSystemTheme(); // Automatically mirrors device Light / AMOLED Dark mode

  const [activeTab, setActiveTab] = useState<TabKey>('zscore');
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [records, setRecords] = useState<LocalRecord[]>(() => loadRecords());
  const [form, setForm] = useState<ZScoreFormState>(() => createInitialForm());
  const [curveIndicator, setCurveIndicator] = useState<GrowthIndicatorKey>('wfa');
  const isOnline = useOnlineStatus();
  const scrollRef = useRef<HTMLElement | null>(null);
  const mobilePillRef = useRef<HTMLDivElement | null>(null);
  const prevTabIndexRef = useRef<number>(0);
  const desktopNavRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const desktopIndicatorRef = useRef<HTMLSpanElement | null>(null);

  const activeTabIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.key === activeTab)
  );

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    if (prevTabIndexRef.current !== activeTabIndex) {
      runLiquidStretchAnimation(
        mobilePillRef.current,
        prevTabIndexRef.current,
        activeTabIndex,
        true
      );
      prevTabIndexRef.current = activeTabIndex;
    }

    const activeBtn = desktopNavRefs.current[activeTabIndex];
    const bar = desktopIndicatorRef.current;
    if (activeBtn && bar) {
      const targetLeft = activeBtn.offsetLeft;
      const targetWidth = Math.max(1, activeBtn.offsetWidth);
      const currentLeft = parseFloat(bar.dataset.left || String(targetLeft));
      const currentWidth = Math.max(1, parseFloat(bar.dataset.width || String(targetWidth)));
      const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      bar.dataset.left = String(targetLeft);
      bar.dataset.width = String(targetWidth);
      bar.style.transformOrigin = 'left center';
      bar.style.width = `${targetWidth}px`;
      bar.style.transform = `translate3d(${targetLeft}px, 0, 0) scaleX(1)`;

      if (!prefersReduced && typeof bar.animate === 'function' && currentLeft !== targetLeft) {
        bar.getAnimations().forEach((a) => a.cancel());
        const goingRight = targetLeft > currentLeft;
        const midLeft = goingRight ? currentLeft + (targetLeft - currentLeft) * 0.25 : targetLeft;
        const midRight = goingRight ? targetLeft + targetWidth : currentLeft + currentWidth * 0.75;
        const startScale = currentWidth / targetWidth;
        const midScale = Math.max(1, (midRight - midLeft) / targetWidth);

        bar.animate(
          [
            { transform: `translate3d(${currentLeft}px, 0, 0) scaleX(${startScale})` },
            { offset: 0.38, transform: `translate3d(${midLeft}px, 0, 0) scaleX(${midScale})` },
            { transform: `translate3d(${targetLeft}px, 0, 0) scaleX(1)` },
          ],
          { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    }
  }, [activeTabIndex]);

  const switchTab = (next: TabKey) => {
    setActiveTab(next);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const persistRecords = (next: LocalRecord[]): boolean => {
    const ok = saveRecords(next);
    if (ok) setRecords(next);
    return ok;
  };

  const handleSaveRecord = (rec: LocalRecord): boolean => {
    return persistRecords([rec, ...records]);
  };

  const handleDeleteRecord = (id: string) => {
    persistRecords(records.filter((r) => r.id !== id));
  };

  const handleClearAll = () => {
    persistRecords([]);
  };

  const handleImportRecords = (incoming: LocalRecord[]) => {
    const byId = new Map<string, LocalRecord>();
    for (const r of records) byId.set(r.id, r);
    for (const r of incoming) byId.set(r.id, r);
    const merged = Array.from(byId.values()).sort((a, b) =>
      b.savedAt.localeCompare(a.savedAt)
    );
    persistRecords(merged);
  };

  const handleLoadRecord = (rec: LocalRecord) => {
    setForm({
      childName:
        rec.childName === 'Unnamed child' || rec.childName === 'Age check'
          ? ''
          : rec.childName,
      notes: rec.notes ?? '',
      sex: rec.sex,
      ageMode: rec.ageMode,
      birthDate: rec.birthDate ?? getMonthsAgoISO(18),
      measurementDate: rec.measurementDate,
      manualMonths: rec.ageMonths.toFixed(1),
      weight:
        rec.weightKg !== undefined
          ? fromKg(rec.weightKg, prefs.weightUnit).toFixed(prefs.weightUnit === 'kg' ? 2 : 1)
          : '',
      height:
        rec.heightCm !== undefined
          ? fromCm(rec.heightCm, prefs.lengthUnit).toFixed(1)
          : '',
      measuredPosition:
        rec.measuredPosition ?? (rec.ageMonths < 24 ? 'recumbent' : 'standing'),
    });
    switchTab(rec.type === 'age' ? 'age' : 'zscore');
  };

  const handleResetForm = () => {
    setForm({
      childName: '',
      notes: '',
      sex: form.sex,
      ageMode: 'dates',
      birthDate: '',
      measurementDate: getTodayISO(),
      manualMonths: '',
      weight: '',
      height: '',
      measuredPosition: 'recumbent',
    });
  };

  const currentPointMap = useMemo(() => {
    const age = calculateExactAge(form.birthDate, form.measurementDate);
    const ageMonths =
      form.ageMode === 'manual'
        ? parseFloat(form.manualMonths)
        : age.isValid
        ? age.totalMonthsExact
        : NaN;
    if (!Number.isFinite(ageMonths) || ageMonths < 0) return {};

    const wVal = parseFloat(form.weight);
    const hVal = parseFloat(form.height);
    const weightKg = Number.isFinite(wVal) && wVal > 0 ? toKg(wVal, prefs.weightUnit) : undefined;
    const heightCm = Number.isFinite(hVal) && hVal > 0 ? toCm(hVal, prefs.lengthUnit) : undefined;

    if (!weightKg && !heightCm) return {};

    const evalRes = evaluateGrowthAssessment({
      sex: form.sex,
      ageMonths,
      weightKg,
      heightCm,
      measuredPosition: form.measuredPosition,
    });

    const map: Partial<Record<GrowthIndicatorKey, { x: number; y: number; zScore: number }>> = {};
    for (const r of evalRes.results) {
      map[r.indicator] = {
        x: r.xValue,
        y: r.measuredValue,
        zScore: r.zScore,
      };
    }
    return map;
  }, [form, prefs]);

  const handleQuickExportCSV = () => {
    if (records.length === 0) {
      switchTab('history');
      return;
    }
    const csv = recordsToCSV(records);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `pediascale-records-${stamp}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden text-[var(--text-primary)]">
      {/* Static GPU-isolated liquid ambient background — zero scroll repaint cost */}
      <div className="liquid-ambient-bg" aria-hidden="true" />

      {/* Top Navigation Bar (normal flex row shrink-0, never clips/collides on Android WebView) */}
      <header className="liquid-bar liquid-header-border relative z-20 shrink-0 pt-safe no-print">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => switchTab('zscore')}
            className="tactile-press text-lg font-bold tracking-tight text-[var(--text-accent-strong)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            PediaScale
          </button>

          {/* Zone 2: Desktop single-line text nav links with stretching liquid underline */}
          <nav
            aria-label="Primary navigation"
            className="relative hidden lg:flex items-center gap-7"
          >
            {NAV_ITEMS.map((item, idx) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    desktopNavRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => switchTab(item.key)}
                  className={`relative py-4 text-sm font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[var(--text-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <span
              ref={desktopIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-t-full bg-gradient-to-r from-[#0891B2] via-[#06B6D4] to-[#22D3EE]"
            />
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton
              fallbackAction={handleQuickExportCSV}
              fallbackLabel={records.length > 0 ? 'Export CSV' : 'Records'}
            />
          </div>
        </div>
      </header>

      {/* Isolated Scroll Plane (silky momentum scroll, prevents bottom bar blanking on Android WebView!) */}
      <main
        ref={scrollRef}
        className="app-scroll-plane relative z-10 flex-1 overflow-y-auto overflow-x-hidden"
      >
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-8 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10">
          <div key={activeTab} className="animate-view-enter">
            {activeTab === 'zscore' && (
              <ZScoreView
                form={form}
                setForm={setForm}
                weightUnit={prefs.weightUnit}
                lengthUnit={prefs.lengthUnit}
                onChangeWeightUnit={(u) => setPrefs((p) => ({ ...p, weightUnit: u }))}
                onChangeLengthUnit={(u) => setPrefs((p) => ({ ...p, lengthUnit: u }))}
                onSaveRecord={handleSaveRecord}
                onOpenAgeCalculator={() => switchTab('age')}
                onInspectCurve={(indicator) => {
                  setCurveIndicator(indicator);
                  switchTab('curves');
                }}
                onReset={handleResetForm}
              />
            )}

            {activeTab === 'age' && (
              <AgeCalculatorView
                birthDate={form.birthDate}
                targetDate={form.measurementDate}
                childName={form.childName}
                sex={form.sex}
                onChangeBirthDate={(d) => setForm((p) => ({ ...p, birthDate: d, ageMode: 'dates' }))}
                onChangeTargetDate={(d) => setForm((p) => ({ ...p, measurementDate: d }))}
                onChangeChildName={(n) => setForm((p) => ({ ...p, childName: n }))}
                onSaveRecord={handleSaveRecord}
                onSendToZScore={() => {
                  setForm((p) => ({ ...p, ageMode: 'dates' }));
                  switchTab('zscore');
                }}
              />
            )}

            {activeTab === 'curves' && (
              <GrowthCurvesView
                selectedIndicator={curveIndicator}
                onSelectIndicator={setCurveIndicator}
                sex={form.sex}
                onSelectSex={(s) => setForm((p) => ({ ...p, sex: s }))}
                currentPointMap={currentPointMap}
                savedRecords={records}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                records={records}
                onLoadRecord={handleLoadRecord}
                onDeleteRecord={handleDeleteRecord}
                onClearAll={handleClearAll}
                onImportRecords={handleImportRecords}
              />
            )}
          </div>

          {/* Calm offline banner (flows inside scroll plane or anchored cleanly) */}
          {!isOnline && (
            <div
              role="status"
              className="glass-card mt-5 inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-medium text-[var(--text-accent-strong)] no-print"
            >
              <WifiOff className="h-3.5 w-3.5 text-[var(--text-accent)]" />
              <span>Offline · Running locally from device storage</span>
            </div>
          )}

          {/* Quiet Desktop Footer */}
          <footer className="mt-8 hidden border-t glass-divider pt-5 text-xs text-[var(--text-muted)] lg:flex items-center justify-between gap-4 no-print">
            <span>PediaScale · Local offline calculation &amp; device-only storage</span>
            <span>WHO Child Growth Standards (2006) &amp; Growth Reference (2007)</span>
          </footer>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar — normal flex row shrink-0 with liquid stretching droplet */}
      <nav
        aria-label="Mobile navigation"
        className="liquid-bar liquid-footer-border relative z-20 shrink-0 pb-safe lg:hidden no-print"
      >
        <div className="relative grid grid-cols-4 px-2 pt-1.5 select-none">
          {/* Gliding & stretching liquid glass droplet */}
          <div className="pointer-events-none absolute inset-x-2 top-1.5 bottom-0" aria-hidden="true">
            <div
              ref={mobilePillRef}
              style={{
                width: `${100 / NAV_ITEMS.length}%`,
                transform: `translate3d(${activeTabIndex * 100}%, 0, 0) scaleX(1) scaleY(1)`,
                transformOrigin: 'left center',
                willChange: 'transform',
              }}
              className="flex h-full items-start justify-center pt-0.5"
            >
              <div className="liquid-nav-droplet h-9 w-[calc(100%-10px)] max-w-[68px] rounded-full" />
            </div>
          </div>

          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            const Icon =
              item.key === 'zscore'
                ? Activity
                : item.key === 'age'
                ? CalendarDays
                : item.key === 'curves'
                ? TrendingUp
                : History;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`relative z-10 flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-200 active:scale-[0.94] cursor-pointer ${
                  active ? 'text-[var(--text-accent-strong)] dark:text-[#67E8F9]' : 'text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`flex h-8 w-12 items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,1.35,0.45,1)] ${
                    active ? '-translate-y-0.5 scale-110' : 'translate-y-0 scale-100'
                  }`}
                >
                  <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.35 : 1.8} />
                </span>
                <span className="whitespace-nowrap">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
