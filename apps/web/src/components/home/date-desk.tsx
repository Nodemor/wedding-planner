'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { VENDOR_CATEGORY_LABELS, type CategoryInfo } from '@wedding/shared';
import { CategoryIcon } from '@/components/category-icon';
import { MonthGrid } from '@/components/calendar/month-grid';
import { call } from '@/lib/client';
import { addMonths, compareYearMonth, formatLongDate, yearMonthOf, type IsoDate } from '@/lib/dates';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Pick a date, see how many vendors are free in each category, go straight to them. */
export function DateDesk({ today, categories }: { today: IsoDate; categories: CategoryInfo[] }) {
  const thisMonth = yearMonthOf(today);
  const [month, setMonth] = useState(() => addMonths(thisMonth, 1));
  const [date, setDate] = useState<IsoDate | null>(null);
  const [rows, setRows] = useState(categories);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');

  const pick = async (next: IsoDate) => {
    setDate(next);
    setState('loading');
    try {
      const fresh = await call<CategoryInfo[]>('GET', `/catalog/categories?date=${next}`);
      setRows(fresh.filter((c) => c.isOpen));
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <section id="date" aria-labelledby="date-title" className="mx-auto flex min-h-svh max-w-6xl -scroll-mt-22 items-center px-4 py-24 lg:px-8">
      <div data-desk-card className="grid w-full origin-bottom overflow-hidden rounded-xl bg-petal shadow-2xl shadow-plum-deep/40 md:grid-cols-[minmax(20rem,0.85fr)_1fr]">
        <div className="p-6 sm:p-8">
          <h2 id="date-title" className="text-title">
            When is the wedding?
          </h2>
          <MonthGrid
            className="mt-5"
            month={month}
            today={today}
            selected={date}
            onSelect={pick}
            onPrevMonth={() => setMonth(addMonths(month, -1))}
            onNextMonth={() => setMonth(addMonths(month, 1))}
            canPrev={compareYearMonth(month, thisMonth) > 0}
            canNext={compareYearMonth(month, addMonths(thisMonth, 24)) < 0}
          />
        </div>
        <div className="bg-plum p-6 text-petal sm:p-8">
          <p aria-live="polite" className="font-display text-xl leading-snug font-bold">
            {state === 'failed'
              ? 'The calendars could not be checked. Pick the date again.'
              : date
                ? `Free on ${formatLongDate(date)}`
                : 'Pick a date to see who is free'}
          </p>
          <ul className={cn('mt-4 divide-y divide-petal/15 border-y border-petal/15 transition-opacity', state === 'loading' && 'opacity-60')}>
            {rows.map((c) => {
              const free = date && state !== 'failed' ? c.freeCount : null;
              return (
                <li key={c.category}>
                  <Link
                    href={`/vendors?category=${c.category}${date ? `&date=${date}` : ''}`}
                    className="group flex items-center gap-3.5 py-2.5 hover:text-flame"
                  >
                    <CategoryIcon category={c.category} className="size-5 text-flame" />
                    <span className="flex-1">{VENDOR_CATEGORY_LABELS[c.category].replace('&', 'and')}</span>
                    <span className="relative h-6 overflow-hidden text-right tabular-nums">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={`${date}-${free}`}
                          initial={{ y: 18, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: -18, opacity: 0 }}
                          transition={{ duration: 0.25 }}
                          className={cn('block', free === 0 ? 'text-petal/60' : 'text-petal/90')}
                        >
                          {!c.vendorCount
                            ? 'Joining soon'
                            : free === null || free === undefined
                              ? plural(c.vendorCount, 'vendor', 'vendors')
                              : free === 0
                                ? 'None free'
                                : `${free} of ${c.vendorCount} free`}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                    <ChevronRight className="size-4 opacity-50 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-petal/80">Counts come straight from the vendors’ own calendars.</p>
        </div>
      </div>
    </section>
  );
}
