// Calendar dates as plain YYYY-MM-DD strings, matching the API and the `date` columns in Postgres.
// All maths runs in UTC so a date never shifts with the viewer's time zone.

export type IsoDate = string;

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in Sri Lanka, whatever time zone the server or browser is in. */
export function todayInColombo(now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  return toIso(toUtc(value)) === value;
}

export function toUtc(date: IsoDate): Date {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return toIso(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(date: IsoDate): number {
  return (toUtc(date).getUTCDay() + 6) % 7;
}

export interface YearMonth {
  year: number;
  /** 0 = January. */
  month: number;
}

export function yearMonthOf(date: IsoDate): YearMonth {
  const d = toUtc(date);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
  const total = year * 12 + month + count;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

export function firstOfMonth({ year, month }: YearMonth): IsoDate {
  return toIso(new Date(Date.UTC(year, month, 1)));
}

export function lastOfMonth({ year, month }: YearMonth): IsoDate {
  return toIso(new Date(Date.UTC(year, month + 1, 0)));
}

/** Every date in the month, padded with nulls so weeks start on Monday and the grid is whole weeks. */
export function monthGrid(ym: YearMonth): (IsoDate | null)[] {
  const first = firstOfMonth(ym);
  const last = lastOfMonth(ym);
  const cells: (IsoDate | null)[] = Array.from({ length: weekdayIndex(first) }, () => null);
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Inclusive list of dates from `from` to `to`. */
export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const shortFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const longFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const monthFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** "Sun 14 Feb" */
export function formatShortDate(date: IsoDate): string {
  return shortFormat.format(toUtc(date)).replace(',', '');
}

/** "Sunday 14 February 2027" */
export function formatLongDate(date: IsoDate): string {
  return longFormat.format(toUtc(date)).replace(',', '');
}

/** "February 2027" */
export function formatMonth(ym: YearMonth): string {
  return monthFormat.format(toUtc(firstOfMonth(ym)));
}

export const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
