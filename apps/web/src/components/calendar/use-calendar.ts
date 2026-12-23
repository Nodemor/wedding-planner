'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CalendarDay, CalendarStatus } from '@wedding/shared';
import { call } from '@/lib/client';
import { firstOfMonth, lastOfMonth, type IsoDate, type YearMonth } from '@/lib/dates';

/** One listing's real calendar for the month on screen. Months already seen are kept. */
export function useListingCalendar(listingId: string, month: YearMonth) {
  const cache = useRef(new Map<string, Record<IsoDate, CalendarStatus>>());
  const key = `${listingId}:${firstOfMonth(month)}`;
  const [, bump] = useState(0);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const days = await call<CalendarDay[]>('GET', `/listings/${listingId}/availability?from=${firstOfMonth(month)}&to=${lastOfMonth(month)}`);
      cache.current.set(key, Object.fromEntries(days.map((d) => [d.date, d.status])));
      bump((n) => n + 1);
    } catch {
      setFailed(true);
    }
    // `key` stands for the listing and the month.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!cache.current.has(key)) void load();
  }, [key, load]);

  const days = cache.current.get(key);
  return { days, busy: !days && !failed, failed, reload: load };
}
