import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileUp,
  Search,
  Trash2,
  CornerDownLeft,
} from 'lucide-react';
import {
  estimateStorageBytes,
  parseImportedBackup,
  recordsToCSV,
  triggerFileDownload,
  type LocalRecord,
} from '../lib/storage';
import { formatZScore } from '../lib/whoZScore';

interface HistoryViewProps {
  records: LocalRecord[];
  onLoadRecord: (rec: LocalRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onImportRecords: (incoming: LocalRecord[]) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onLoadRecord,
  onDeleteRecord,
  onClearAll,
  onImportRecords,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'zscore' | 'age'>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (typeFilter !== 'all' && rec.type !== typeFilter) return false;
      if (!q) return true;
      return (
        rec.childName.toLowerCase().includes(q) ||
        rec.measurementDate.includes(q) ||
        (rec.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, query, typeFilter]);

  const storageKb = useMemo(() => {
    const bytes = estimateStorageBytes();
    return (bytes / 1024).toFixed(1);
  }, [records]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleExportCSV = () => {
    if (records.length === 0) return;
    const csv = recordsToCSV(records);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `pediascale-records-${stamp}.csv`, 'text/csv;charset=utf-8');
    showNotice(`Exported ${records.length} records to CSV.`);
  };

  const handleExportBackup = () => {
    if (records.length === 0) return;
    const json = JSON.stringify(
      { app: 'PediaScale', version: 1, exportedAt: new Date().toISOString(), records },
      null,
      2
    );
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(json, `pediascale-backup-${stamp}.json`, 'application/json');
    showNotice('JSON backup downloaded to your device.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const { records: parsed, error } = parseImportedBackup(String(reader.result || ''));
      if (error) {
        showNotice(error);
      } else {
        onImportRecords(parsed);
        showNotice(`Imported ${parsed.length} records into local storage.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const getZCell = (rec: LocalRecord, key: string) => {
    const snap = rec.indicators?.find((i) => i.indicator === key);
    if (!snap) return <span className="text-[#B8D7E2]">—</span>;
    const color =
      snap.tone === 'critical'
        ? 'text-[#B91C1C]'
        : snap.tone === 'caution'
        ? 'text-[#B45309]'
        : 'text-[#0E7490]';
    return (
      <span className={`font-mono font-semibold tabular-nums ${color}`}>
        {formatZScore(snap.zScore)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <section className="cyan-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#E6F5F9] pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#082F3C] sm:text-2xl">
              Saved Records
            </h1>
            <p className="mt-1 text-sm text-[#4B7888]">
              {records.length} {records.length === 1 ? 'record' : 'records'}
              <span className="mx-1.5 text-[#9BD5E4]" aria-hidden="true">·</span>
              <span className="font-mono text-xs tabular-nums">{storageKb} KB</span> stored locally on this device
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3 py-1.5 text-xs font-medium text-[#082F3C] hover:bg-[#ECFEFF] cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5 text-[#0891B2]" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={handleExportBackup}
              disabled={records.length === 0}
              className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] px-3 py-1.5 text-xs font-medium text-[#082F3C] hover:bg-[#ECFEFF] disabled:opacity-45 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#0891B2]" />
              <span>Backup</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={records.length === 0}
              className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0891B2] to-[#06B6D4] px-4 py-1.5 text-xs font-semibold text-white shadow-xs disabled:opacity-45 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="animate-card-rise mt-3 rounded-xl bg-[#ECFEFF] border border-[#A5F3FC] px-3.5 py-2.5 text-xs font-medium text-[#0E7490]">
            {notice}
          </div>
        )}

        {/* Search & Filters */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B7888]" />
            <input
              type="search"
              placeholder="Search name, date, or note..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#CBE8F0] bg-[#F8FDFF] pl-10 pr-3 text-sm text-[#082F3C] focus:border-[#06B6D4] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="grid flex-1 grid-cols-3 gap-0.5 rounded-xl bg-[#E6F5F9] p-1 sm:flex-initial">
              {(['all', 'zscore', 'age'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`tactile-press min-h-[34px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    typeFilter === t ? 'bg-white text-[#0891B2] shadow-xs' : 'text-[#4B7888]'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'zscore' ? 'Z-Scores' : 'Age'}
                </button>
              ))}
            </div>

            {records.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}

            {confirmClear && (
              <div className="animate-card-rise flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5">
                <span className="text-xs font-medium text-[#991B1B]">Delete all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    showNotice('All local records deleted.');
                  }}
                  className="tactile-press min-h-[32px] rounded-lg bg-[#DC2626] px-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[32px] px-2 text-xs font-medium text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Records Display: Mobile Stacked Cards + Desktop Table */}
        {filtered.length > 0 ? (
          <>
            {/* Mobile Stacked Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {filtered.map((rec, i) => (
                <article
                  key={rec.id}
                  style={{ animationDelay: `${i * 35}ms` }}
                  className="animate-card-rise rounded-2xl border border-[#CBE8F0] bg-[#FBFEFF] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#082F3C]">{rec.childName}</div>
                      <div className="mt-0.5 text-xs text-[#4B7888]">
                        {rec.type === 'zscore'
                          ? `${rec.sex === 'girl' ? 'Girl' : 'Boy'} · ${rec.measurementDate}`
                          : `Age check · ${rec.measurementDate}`}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-medium text-[#0891B2] tabular-nums">
                      {rec.ageSummary}
                    </div>
                  </div>

                  {rec.type === 'zscore' && rec.indicators && rec.indicators.length > 0 && (
                    <div className="mt-3 grid grid-cols-4 gap-2 border-t border-[#E6F5F9] pt-3 text-center">
                      {(['wfa', 'lhfa', 'wflh', 'bfa'] as const).map((k) => {
                        const lbl = k === 'wflh' ? 'WFH' : k === 'bfa' ? 'BMI' : k.toUpperCase();
                        return (
                          <div key={k}>
                            <div className="text-[10px] font-medium text-[#4B7888]">{lbl}</div>
                            <div className="mt-0.5 text-xs">{getZCell(rec, k)}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {rec.notes && (
                    <p className="mt-2.5 text-xs text-[#4B7888]">{rec.notes}</p>
                  )}

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#E6F5F9] pt-2.5">
                    <button
                      type="button"
                      onClick={() => onLoadRecord(rec)}
                      className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#ECFEFF] px-3 text-xs font-semibold text-[#0E7490] cursor-pointer"
                    >
                      <CornerDownLeft className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Delete ${rec.childName}`}
                      className="tactile-press inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg text-[#4B7888] hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Hairline Table */}
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#CBE8F0] text-xs font-semibold text-[#2C5968]">
                    <th className="py-2.5 pr-4">Child / Label</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Exact Age</th>
                    <th className="py-2.5 px-3 text-right">Wt (kg)</th>
                    <th className="py-2.5 px-3 text-right">Ht (cm)</th>
                    <th className="py-2.5 px-3 text-right">WFA</th>
                    <th className="py-2.5 px-3 text-right">LHFA</th>
                    <th className="py-2.5 px-3 text-right">WFH</th>
                    <th className="py-2.5 px-3 text-right">BMI</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F5F9]">
                  {filtered.map((rec) => (
                    <tr key={rec.id} className="transition-colors hover:bg-[#F0FBFE]">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-[#082F3C]">{rec.childName}</div>
                        <div className="text-xs text-[#4B7888]">
                          {rec.type === 'zscore'
                            ? rec.sex === 'girl'
                              ? 'Girl · Z-Score'
                              : 'Boy · Z-Score'
                            : 'Age check'}
                          {rec.notes ? ` · ${rec.notes}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#2C5968] tabular-nums whitespace-nowrap">
                        {rec.measurementDate}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#082F3C] tabular-nums whitespace-nowrap">
                        {rec.ageSummary}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#2C5968] tabular-nums">
                        {rec.weightKg !== undefined ? rec.weightKg.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#2C5968] tabular-nums">
                        {rec.heightCm !== undefined ? rec.heightCm.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs">{getZCell(rec, 'wfa')}</td>
                      <td className="py-3 px-3 text-right text-xs">{getZCell(rec, 'lhfa')}</td>
                      <td className="py-3 px-3 text-right text-xs">{getZCell(rec, 'wflh')}</td>
                      <td className="py-3 px-3 text-right text-xs">{getZCell(rec, 'bfa')}</td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onLoadRecord(rec)}
                            title="Open in calculator"
                            aria-label={`Open ${rec.childName} in calculator`}
                            className="tactile-press inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0E7490] hover:bg-[#ECFEFF] cursor-pointer"
                          >
                            <CornerDownLeft className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            title="Delete record"
                            aria-label={`Delete ${rec.childName}`}
                            className="tactile-press inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#4B7888] hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-2xl bg-[#F0FBFE] px-6 py-12 text-center">
            <p className="text-base font-semibold text-[#082F3C]">
              {records.length === 0 ? 'No records saved on this device yet' : 'No matching records'}
            </p>
            <p className="mt-1 text-sm text-[#4B7888]">
              {records.length === 0
                ? 'Calculate a Z-score or age check and tap Save to keep a private local log. Nothing ever leaves your device.'
                : 'Try clearing the search query or changing the filter.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
