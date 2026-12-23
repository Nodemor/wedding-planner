'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useRef } from 'react';
import type { CalendarStatus } from '@wedding/shared';
import {
  addDays,
  formatLongDate,
  formatMonth,
  monthGrid,
  WEEKDAY_INITIALS,
  WEEKDAY_NAMES,
  type IsoDate,
  type YearMonth,
} from '@/lib/dates';
import { cn } from '@/lib/utils';

export const STATUS_TEXT: Record<CalendarStatus, string> = {
  available: 'Free',
  held: 'On hold for another couple',
  blocked: 'Not taking bookings',
  booked: 'Booked',
};

interface MonthGridProps {
  month: YearMonth;
  today: IsoDate;
  selected?: IsoDate | null;
  onSelect?: (date: IsoDate) => void;
  /** Status per date; leave out for a plain date picker. Return undefined while loading. */
  statusOf?: (date: IsoDate) => CalendarStatus | undefined;
  /** Only free dates can be picked. */
  onlyFree?: boolean;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  busy?: boolean;
  className?: string;
}

export function MonthGrid({
  month,
  today,
  selected,
  onSelect,
  statusOf,
  onlyFree = false,
  onPrevMonth,
  onNextMonth,
  canPrev = true,
  canNext = true,
  busy = false,
  className,
}: MonthGridProps) {
  const titleId = useId();
  const gridRef = useRef<HTMLDivElement>(null);
  const cells = monthGrid(month);
  const days = cells.filter((d): d is IsoDate => d !== null);

  const isDisabled = (date: IsoDate) => {
    if (date < today) return true;
    if (!onlyFree || !statusOf) return false;
    return statusOf(date) !== 'available';
  };

  // Roving focus: one date is in the tab order; arrow keys move between dates.
  const focusTarget =
    (selected && days.includes(selected) ? selected : undefined) ??
    (days.includes(today) ? today : undefined) ??
    days.find((d) => d >= today) ??
    days[0];

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const from = (event.target as HTMLElement).dataset.date;
    if (!from) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = addDays(from, step);
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus();
  };

  return (
    <div className={cn('select-none', className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 id={titleId} className="font-display text-xl font-bold text-ink" aria-live="polite">
          {formatMonth(month)}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onPrevMonth}
            disabled={!canPrev || !onPrevMonth}
            className="inline-flex size-9 items-center justify-center rounded-full text-ink hover:bg-ink/5 disabled:opacity-30"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
            <span className="sr-only">Previous month</span>
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            disabled={!canNext || !onNextMonth}
            className="inline-flex size-9 items-center justify-center rounded-full text-ink hover:bg-ink/5 disabled:opacity-30"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
            <span className="sr-only">Next month</span>
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 text-center text-xs text-ink-soft" aria-hidden="true">
        {WEEKDAY_INITIALS.map((initial, i) => (
          <span key={WEEKDAY_NAMES[i]} className="py-1" title={WEEKDAY_NAMES[i]}>
            {initial}
          </span>
        ))}
      </div>

      <div
        ref={gridRef}
        role="group"
        aria-labelledby={titleId}
        aria-busy={busy}
        onKeyDown={onKeyDown}
        className={cn('grid grid-cols-7 gap-y-1 transition-opacity', busy && 'opacity-50')}
      >
        {cells.map((date, i) => {
          if (!date) return <span key={`pad-${i}`} aria-hidden="true" />;
          const status = statusOf?.(date);
          const past = date < today;
          const disabled = isDisabled(date) || !onSelect;
          const isSelected = date === selected;
          const label = [formatLongDate(date), past ? 'Past date' : status ? STATUS_TEXT[status] : null]
            .filter(Boolean)
            .join(', ');

          return (
            <button
              key={date}
              type="button"
              data-date={date}
              tabIndex={date === focusTarget ? 0 : -1}
              aria-label={label}
              aria-pressed={onSelect ? isSelected : undefined}
              aria-disabled={disabled || undefined}
              onClick={() => !disabled && onSelect?.(date)}
              className={cn(
                'relative mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full text-[0.95rem] tabular-nums transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-1',
                past && 'text-ink/25',
                !past && status === 'available' && 'text-ink',
                !past && status === 'held' && 'text-ink-soft underline decoration-brass decoration-dotted decoration-2 underline-offset-4',
                !past && status === 'booked' && 'text-ink/35 line-through decoration-ink/40',
                !past && status === 'blocked' && 'bg-ink/[0.04] text-ink/35',
                !past && !status && 'text-ink',
                !disabled && !isSelected && 'cursor-pointer hover:bg-flame/50',
                disabled && 'cursor-default',
                date === today && !isSelected && 'ring-1 ring-marigold ring-inset',
                isSelected && 'bg-kumkum font-semibold text-petal no-underline',
              )}
            >
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CalendarLegend({ className }: { className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-soft', className)}>
      <li className="flex items-center gap-1.5">
        <span className="text-ink">14</span> Free
      </li>
      <li className="flex items-center gap-1.5">
        <span className="underline decoration-brass decoration-dotted decoration-2 underline-offset-4">14</span> On hold
      </li>
      <li className="flex items-center gap-1.5">
        <span className="text-ink/35 line-through">14</span> Booked
      </li>
      <li className="flex items-center gap-1.5">
        <span className="rounded-full bg-ink/[0.06] px-1 text-ink/35">14</span> Closed
      </li>
    </ul>
  );
}
