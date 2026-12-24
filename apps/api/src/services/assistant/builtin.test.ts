import { describe, expect, it } from 'vitest';
import { findBudget, findDate } from './builtin';

describe('reading what people type', () => {
  it('finds dates', () => {
    const now = '2026-12-24';
    expect(findDate('photographers on 14 February', now)).toBe('2027-02-14');
    expect(findDate('Feb 14th, 2028 please', now)).toBe('2028-02-14');
    expect(findDate('31st of December', now)).toBe('2026-12-31');
    expect(findDate('14/02/2027', now)).toBe('2027-02-14');
    expect(findDate('2027-2-4', now)).toBe('2027-02-04');
    expect(findDate('30 February 2027', now)).toBeNull();
    expect(findDate('may I ask 3 things', now)).toBeNull();
  });
  it('finds budgets', () => {
    expect(findBudget('under 150,000')).toBe(150_000);
    expect(findBudget('below Rs. 1.5 lakhs')).toBe(150_000);
    expect(findBudget('max 80k')).toBe(80_000);
    expect(findBudget('under 200 guests')).toBeNull();
    expect(findBudget('14 February')).toBeNull();
  });
});
