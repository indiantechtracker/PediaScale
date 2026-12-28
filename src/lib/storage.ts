import type { Sex } from './ageCalculator';
import type { GrowthIndicatorKey } from '../data/whoTables';

export type RecordType = 'zscore' | 'age';

export interface SavedIndicatorSnapshot {
  indicator: GrowthIndicatorKey;
  shortLabel: string;
  label: string;
  zScore: number;
  percentile: number;
  classification: string;
  tone: 'optimal' | 'caution' | 'critical' | 'neutral';
  measuredValue: number;
  unit: string;
  median: number;
}

export interface LocalRecord {
  id: string;
  type: RecordType;
  savedAt: string; // ISO timestamp
  childName: string;
  notes?: string;
  sex: Sex;
  ageMode: 'dates' | 'manual';
  birthDate?: string;
  measurementDate: string;
  ageMonths: number;
  ageSummary: string; // e.g. "2 yrs, 4 mo, 15 d"
  exactYears?: number;
  exactMonths?: number;
  exactDays?: number;
  totalDays?: number;
  // Measurements (stored canonically in metric)
  weightKg?: number;
  heightCm?: number;
  measuredPosition?: 'recumbent' | 'standing';
  bmi?: number;
  // Computed snapshots
  indicators?: SavedIndicatorSnapshot[];
}

const STORAGE_KEY = 'pediascale.records.v1';
const PREFS_KEY = 'pediascale.prefs.v1';

export interface UserPrefs {
  weightUnit: 'kg' | 'lb';
  lengthUnit: 'cm' | 'in';
}

export const DEFAULT_PREFS: UserPrefs = {
  weightUnit: 'kg',
  lengthUnit: 'cm',
};

export function loadPrefs(): UserPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      weightUnit: parsed.weightUnit === 'lb' ? 'lb' : 'kg',
      lengthUnit: parsed.lengthUnit === 'in' ? 'in' : 'cm',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: UserPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function loadRecords(): LocalRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        (item.type === 'zscore' || item.type === 'age') &&
        typeof item.savedAt === 'string'
    );
  } catch {
    return [];
  }
}

export function saveRecords(records: LocalRecord[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

export function estimateStorageBytes(): number {
  try {
    const r = window.localStorage.getItem(STORAGE_KEY) || '';
    const p = window.localStorage.getItem(PREFS_KEY) || '';
    return new Blob([r, p]).size;
  } catch {
    return 0;
  }
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function recordsToCSV(records: LocalRecord[]): string {
  const headers = [
    'Saved At',
    'Type',
    'Child Name',
    'Sex',
    'Birth Date',
    'Reference Date',
    'Exact Age',
    'Age (Months)',
    'Total Days',
    'Weight (kg)',
    'Height/Length (cm)',
    'BMI (kg/m2)',
    'WFA Z-Score',
    'LHFA Z-Score',
    'WFH Z-Score',
    'BFA Z-Score',
    'Notes',
  ];

  const rows = records.map((rec) => {
    const findZ = (key: GrowthIndicatorKey): string => {
      const snap = rec.indicators?.find((i) => i.indicator === key);
      return snap ? snap.zScore.toFixed(2) : '';
    };
    return [
      rec.savedAt,
      rec.type,
      rec.childName,
      rec.sex,
      rec.birthDate ?? '',
      rec.measurementDate,
      rec.ageSummary,
      rec.ageMonths.toFixed(2),
      rec.totalDays ?? '',
      rec.weightKg !== undefined ? rec.weightKg.toFixed(2) : '',
      rec.heightCm !== undefined ? rec.heightCm.toFixed(1) : '',
      rec.bmi !== undefined ? rec.bmi.toFixed(2) : '',
      findZ('wfa'),
      findZ('lhfa'),
      findZ('wflh'),
      findZ('bfa'),
      rec.notes ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedBackup(rawJson: string): { records: LocalRecord[]; error?: string } {
  try {
    const data = JSON.parse(rawJson);
    const list = Array.isArray(data) ? data : data?.records;
    if (!Array.isArray(list)) {
      return { records: [], error: 'File does not contain a valid PediaScale backup array.' };
    }
    const valid = list.filter(
      (item): item is LocalRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        (item.type === 'zscore' || item.type === 'age') &&
        typeof item.measurementDate === 'string'
    );
    if (valid.length === 0) {
      return { records: [], error: 'No valid records were found in the backup file.' };
    }
    return { records: valid };
  } catch {
    return { records: [], error: 'Could not read JSON file. Please select a valid backup.' };
  }
}

export function generateRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// Unit conversion helpers
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export function toKg(val: number, unit: 'kg' | 'lb'): number {
  return unit === 'lb' ? val * KG_PER_LB : val;
}

export function fromKg(kg: number, unit: 'kg' | 'lb'): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg;
}

export function toCm(val: number, unit: 'cm' | 'in'): number {
  return unit === 'in' ? val * CM_PER_IN : val;
}

export function fromCm(cm: number, unit: 'cm' | 'in'): number {
  return unit === 'in' ? cm / CM_PER_IN : cm;
}
