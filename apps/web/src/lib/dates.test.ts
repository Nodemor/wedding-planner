import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  formatLongDate,
  formatShortDate,
  isIsoDate,
  monthGrid,
  todayInColombo,
  weekdayIndex,
} from './dates';

describe('dates', () => {
  it('uses Sri Lankan time for today', () => {
    // 20:00 UTC is 01:30 the next day in Colombo (UTC+5:30).
    expect(todayInColombo(new Date('2026-12-16T20:00:00Z'))).toBe('2026-12-17');
    expect(todayInColombo(new Date('2026-12-16T18:00:00Z'))).toBe('2026-12-16');
  });

  it('validates real calendar dates only', () => {
    expect(isIsoDate('2027-02-14')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('14/02/2027')).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });

  it('adds days and months across year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addMonths({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
  });

  it('builds Monday-first month grids of whole weeks', () => {
    // 1 February 2027 is a Monday, and February 2027 has exactly four weeks.
    const feb = monthGrid({ year: 2027, month: 1 });
    expect(feb).toHaveLength(28);
    expect(feb[0]).toBe('2027-02-01');

    // 1 December 2026 is a Tuesday.
    const dec = monthGrid({ year: 2026, month: 11 });
    expect(dec[0]).toBeNull();
    expect(dec[1]).toBe('2026-12-01');
    expect(dec.length % 7).toBe(0);
    expect(weekdayIndex('2027-02-14')).toBe(6); // Sunday
  });

  it('formats dates without commas or dashes', () => {
    expect(formatShortDate('2027-02-14')).toBe('Sun 14 Feb');
    expect(formatLongDate('2027-02-14')).toBe('Sunday 14 February 2027');
  });
});
