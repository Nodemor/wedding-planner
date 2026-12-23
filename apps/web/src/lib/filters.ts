import type { VendorCategory } from '@wedding/shared';
import { isIsoDate } from './dates';

export interface VendorFilters {
  category?: VendorCategory;
  area?: string;
  maxPrice?: number;
  date?: string;
  q?: string;
}

export type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() || undefined;
}

/**
 * Reads /vendors query parameters into filters. Anything invalid is dropped rather than
 * rejected, so a stale or hand-edited link still shows results. Past dates and closed
 * categories are dropped too.
 */
export function parseVendorFilters(
  params: SearchParams,
  today: string,
  areas: readonly string[],
  openCategories: readonly VendorCategory[],
): VendorFilters {
  const filters: VendorFilters = {};

  const category = first(params.category);
  if (category && (openCategories as readonly string[]).includes(category)) filters.category = category as VendorCategory;

  const area = first(params.area);
  if (area && areas.includes(area)) filters.area = area;

  const maxPrice = Number(first(params.maxPrice));
  if (Number.isFinite(maxPrice) && maxPrice > 0) filters.maxPrice = Math.floor(maxPrice);

  const date = first(params.date);
  if (isIsoDate(date) && date >= today) filters.date = date;

  const q = first(params.q);
  if (q) filters.q = q.slice(0, 80);

  return filters;
}
