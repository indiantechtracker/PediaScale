/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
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
import { PWAInstallButton } from './components/PWAInstallButton';
import { ZScoreView, type ZScoreFormState } from './components/ZScoreView';
import { AgeCalculatorView } from './components/AgeCalculatorView';
import { GrowthCurvesView } from './components/GrowthCurvesView';
import { HistoryView } from './components/HistoryView';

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
  const [activeTab, setActiveTab] = useState<TabKey>('zscore');
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [records, setRecords] = useState<LocalRecord[]>(() => loadRecords());
  const [form, setForm] = useState<ZScoreFormState>(() => createInitialForm());
  const [curveIndicator, setCurveIndicator] = useState<GrowthIndicatorKey>('wfa');
  const isOnline = useOnlineStatus();

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  const switchTab = (next: TabKey) => {
    setActiveTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    <div className="cyan-canvas-bg min-h-screen text-[#082F3C] flex flex-col">
      {/* Strict 3-Zone Single-Row Top Bar with Cyan frosted polish */}
      <header className="sticky top-0 z-30 border-b border-[#CBE8F0] bg-white/88 backdrop-blur-md pt-safe no-print">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => switchTab('zscore')}
            className="tactile-press text-lg font-bold tracking-tight text-[#0E7490] whitespace-nowrap shrink-0 cursor-pointer"
          >
            PediaScale
          </button>

          {/* Zone 2: 4 clean single-line text nav links (desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => switchTab(item.key)}
                  className={`relative py-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#0891B2]' : 'text-[#2C5968] hover:text-[#082F3C]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-[#0891B2] to-[#06B6D4] transition-all duration-200 ${
                      active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                    }`}
                  />
                </button>
              );
            })}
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

      {/* Main Content Stage with smooth view transition keyed by activeTab */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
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
      </main>

      {/* Quiet Footer (Desktop) */}
      <footer className="hidden lg:block border-t border-[#CBE8F0] bg-white/70 no-print">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-8 py-4 text-xs text-[#4B7888]">
          <span>PediaScale · Local offline calculation &amp; device-only storage</span>
          <span>WHO Child Growth Standards (2006) &amp; Growth Reference (2007)</span>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, compact height ≤ 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[#CBE8F0] bg-white/92 backdrop-blur-md pb-safe lg:hidden no-print"
      >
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
              className={`tactile-press flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
                active ? 'text-[#0891B2]' : 'text-[#4B7888]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-200 ${
                  active ? 'bg-[#CFFAFE] text-[#0E7490]' : 'bg-transparent'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.3 : 1.85} />
              </span>
              <span className="whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Calm offline notification shown strictly when browser has no network */}
      {!isOnline && (
        <div
          role="status"
          className="animate-card-rise fixed bottom-20 left-4 z-50 inline-flex items-center gap-2 rounded-xl border border-[#67E8F9] bg-white px-3.5 py-2 text-xs font-medium text-[#0E7490] shadow-md shadow-[#0891B2]/15 lg:bottom-5 no-print"
        >
          <WifiOff className="h-3.5 w-3.5 text-[#0891B2]" />
          <span>Offline · Running locally from device storage</span>
        </div>
      )}
    </div>
  );
}
