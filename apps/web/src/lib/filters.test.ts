import { AREAS, LAUNCH_VENDOR_CATEGORIES } from '@wedding/shared';
import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { parseVendorFilters, type SearchParams } from './filters';

const DAY = '2027-02-14';
const today = '2026-12-16';
const parse = (params: SearchParams) => parseVendorFilters(params, today, AREAS, LAUNCH_VENDOR_CATEGORIES);

describe('parseVendorFilters', () => {
  it('keeps valid filters', () => {
    expect(parse({ category: 'wedding_car', area: 'Mirissa', maxPrice: '40000', date: DAY, q: ' vintage ' })).toEqual({
      category: 'wedding_car', area: 'Mirissa', maxPrice: 40000, date: DAY, q: 'vintage',
    });
  });

  it('drops anything invalid instead of failing', () => {
    expect(parse({ category: 'jugglers', area: 'Colombo', maxPrice: '-5', date: '2027-02-30' })).toEqual({});
  });

  it('drops past dates and uses the first of repeated params', () => {
    expect(parse({ date: addDays(today, -1) })).toEqual({});
    expect(parse({ category: ['astrologer', 'cake_food'] })).toEqual({ category: 'astrologer' });
  });

  it('drops categories that are not open', () => {
    expect(parse({ category: 'bridal_wear' })).toEqual({});
  });
});
