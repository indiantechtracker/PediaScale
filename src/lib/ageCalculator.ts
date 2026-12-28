export type Sex = 'boy' | 'girl';

export interface ExactAgeResult {
  birthDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  isValid: boolean;
  error?: string;
  // Calendar difference (exact years, remaining months, remaining days)
  years: number;
  months: number;
  days: number;
  // Totals for separate clinical & everyday display
  totalYears: number; // decimal completed + fraction
  totalMonths: number; // completed months (integer)
  totalMonthsExact: number; // decimal months using WHO 30.4375 days/month
  totalWeeks: number; // completed weeks
  remainingWeekDays: number; // days after completed weeks
  totalDays: number; // exact calendar days
  // Additional useful metadata
  birthWeekday: string;
  targetWeekday: string;
  nextBirthdayDate: string;
  daysUntilNextBirthday: number;
  isBirthdayToday: boolean;
  whoAgeBand: '0-24m' | '24-60m' | '5-10y' | '10-19y' | 'over19y';
  whoAgeBandLabel: string;
}

export const DAYS_PER_MONTH_WHO = 30.4375; // WHO official conversion: 365.25 / 12
export const DAYS_PER_YEAR_WHO = 365.25;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Parses a YYYY-MM-DD date string strictly into local UTC midnight components
 * so daylight saving transitions never cause off-by-one day errors.
 */
export function parseISODateUTC(dateStr: string): { year: number; month: number; day: number; ms: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d, ms: dt.getTime() };
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateStr: string): string {
  const parsed = parseISODateUTC(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(parsed.ms);
  return dt.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function daysInUTCMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function getWhoAgeBand(totalMonthsExact: number): {
  band: ExactAgeResult['whoAgeBand'];
  label: string;
} {
  if (totalMonthsExact < 24) {
    return {
      band: '0-24m',
      label: 'WHO 2006 (0–24 mo) · Measure recumbent length',
    };
  }
  if (totalMonthsExact <= 60) {
    return {
      band: '24-60m',
      label: 'WHO 2006 (24–60 mo) · Measure standing height',
    };
  }
  if (totalMonthsExact <= 120) {
    return {
      band: '5-10y',
      label: 'WHO 2007 Reference (5–10 yrs) · WFA, HFA & BMI-for-age',
    };
  }
  if (totalMonthsExact <= 228) {
    return {
      band: '10-19y',
      label: 'WHO 2007 Reference (10–19 yrs) · HFA & BMI-for-age',
    };
  }
  return {
    band: 'over19y',
    label: 'Above WHO child/adolescent reference (> 19 yrs)',
  };
}

/**
 * Calculates exact calendar age (years, months, days) plus total years, total months,
 * total weeks, and total days using DST-safe UTC arithmetic.
 */
export function calculateExactAge(birthDateStr: string, targetDateStr: string): ExactAgeResult {
  const empty: ExactAgeResult = {
    birthDate: birthDateStr,
    targetDate: targetDateStr,
    isValid: false,
    years: 0,
    months: 0,
    days: 0,
    totalYears: 0,
    totalMonths: 0,
    totalMonthsExact: 0,
    totalWeeks: 0,
    remainingWeekDays: 0,
    totalDays: 0,
    birthWeekday: '',
    targetWeekday: '',
    nextBirthdayDate: '',
    daysUntilNextBirthday: 0,
    isBirthdayToday: false,
    whoAgeBand: '0-24m',
    whoAgeBandLabel: '',
  };

  const b = parseISODateUTC(birthDateStr);
  const t = parseISODateUTC(targetDateStr);

  if (!b || !t) {
    return { ...empty, error: 'Please select valid birth and measurement dates.' };
  }

  if (t.ms < b.ms) {
    return { ...empty, error: 'Reference date cannot be earlier than the birth date.' };
  }

  const totalDays = Math.round((t.ms - b.ms) / 86_400_000);

  let years = t.year - b.year;
  let months = t.month - b.month;
  let days = t.day - b.day;

  if (days < 0) {
    // Borrow days from the month immediately preceding the target month
    const prevMonthYear = t.month === 1 ? t.year - 1 : t.year;
    const prevMonth = t.month === 1 ? 12 : t.month - 1;
    const daysInPrev = daysInUTCMonth(prevMonthYear, prevMonth);
    // If birth day exceeds previous month's length (e.g., born Jan 31, target Mar 1)
    // borrowing full daysInPrev accurately bridges Feb 28/29.
    days += daysInPrev;
    months -= 1;
    if (days < 0) {
      // Edge case when born on 31st and target is early March in non-leap year
      const earlierYear = prevMonth === 1 ? prevMonthYear - 1 : prevMonthYear;
      const earlierMonth = prevMonth === 1 ? 12 : prevMonth - 1;
      days += daysInUTCMonth(earlierYear, earlierMonth);
      months -= 1;
    }
  }

  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalMonths = years * 12 + months;
  const totalMonthsExact = totalDays / DAYS_PER_MONTH_WHO;
  const totalYears = totalDays / DAYS_PER_YEAR_WHO;
  const totalWeeks = Math.floor(totalDays / 7);
  const remainingWeekDays = totalDays % 7;

  const birthDt = new Date(b.ms);
  const targetDt = new Date(t.ms);

  // Next birthday relative to targetDate (handles Feb 29 birthdays cleanly on Feb 28 in non-leap years)
  const makeBirthdayInYear = (yr: number): number => {
    const dim = daysInUTCMonth(yr, b.month);
    const day = Math.min(b.day, dim);
    return Date.UTC(yr, b.month - 1, day);
  };

  const thisYearBdayMs = makeBirthdayInYear(t.year);
  const isBirthdayToday = thisYearBdayMs === t.ms && totalDays > 0;
  let nextBdayMs = thisYearBdayMs;
  if (thisYearBdayMs <= t.ms) {
    nextBdayMs = makeBirthdayInYear(t.year + 1);
  }
  const daysUntilNextBirthday = Math.round((nextBdayMs - t.ms) / 86_400_000);
  const nextBdayDt = new Date(nextBdayMs);
  const nextBirthdayDate = `${nextBdayDt.getUTCFullYear()}-${String(
    nextBdayDt.getUTCMonth() + 1
  ).padStart(2, '0')}-${String(nextBdayDt.getUTCDate()).padStart(2, '0')}`;

  const bandInfo = getWhoAgeBand(totalMonthsExact);

  return {
    birthDate: birthDateStr,
    targetDate: targetDateStr,
    isValid: true,
    years,
    months,
    days,
    totalYears,
    totalMonths,
    totalMonthsExact,
    totalWeeks,
    remainingWeekDays,
    totalDays,
    birthWeekday: WEEKDAYS[birthDt.getUTCDay()],
    targetWeekday: WEEKDAYS[targetDt.getUTCDay()],
    nextBirthdayDate,
    daysUntilNextBirthday,
    isBirthdayToday,
    whoAgeBand: bandInfo.band,
    whoAgeBandLabel: bandInfo.label,
  };
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export function formatExactAgeLong(age: ExactAgeResult): string {
  if (!age.isValid) return '—';
  const parts = [
    `${age.years} ${pluralize(age.years, 'year')}`,
    `${age.months} ${pluralize(age.months, 'month')}`,
    `${age.days} ${pluralize(age.days, 'day')}`,
  ];
  return parts.join(', ');
}
