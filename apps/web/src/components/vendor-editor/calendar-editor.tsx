'use client';

import { useState } from 'react';
import type { CalendarStatus, Listing } from '@wedding/shared';
import { CalendarLegend, MonthGrid } from '@/components/calendar/month-grid';
import { useListingCalendar } from '@/components/calendar/use-calendar';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { call, formText, useAction } from '@/lib/client';
import { addMonths, compareYearMonth, datesBetween, formatShortDate, yearMonthOf, type IsoDate } from '@/lib/dates';
import { plural } from '@/lib/format';

/** Tap a day to close or open it. Dates with a booking or a request belong to the booking flow. */
export function CalendarEditor({ listings, today }: { listings: Pick<Listing, 'id' | 'title'>[]; today: IsoDate }) {
  const [listingId, setListingId] = useState(listings[0]!.id);
  const thisMonth = yearMonthOf(today);
  const [month, setMonth] = useState(thisMonth);
  const { days, busy, failed, reload } = useListingCalendar(listingId, month);
  const [local, setLocal] = useState<Record<string, CalendarStatus>>({});
  const { run, pending, error } = useAction();
  const key = (d: IsoDate) => `${listingId}:${d}`;
  const statusOf = (d: IsoDate) => local[key(d)] ?? days?.[d];

  const tap = async (date: IsoDate) => {
    const now = statusOf(date);
    if (now === 'booked') return toast.error(`${formatShortDate(date)} has a booking on it.`);
    if (now === 'held') return toast.error(`${formatShortDate(date)} is held by a request. Answer it in Bookings.`);
    if (!now) return;
    const next = now === 'blocked' ? 'available' : 'blocked';
    setLocal((l) => ({ ...l, [key(date)]: next }));
    try {
      await call('PUT', `/listings/${listingId}/availability`, { dates: [{ date, status: next }] });
    } catch (err) {
      setLocal((l) => ({ ...l, [key(date)]: now }));
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="rounded-lg bg-petal p-5 sm:p-6">
        {listings.length > 1 ? (
          <Field label="Calendar for" className="mb-5">
            <Select value={listingId} onChange={(e) => setListingId(e.target.value)}>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <MonthGrid
          month={month}
          today={today}
          onSelect={tap}
          statusOf={statusOf}
          busy={busy}
          onPrevMonth={() => setMonth(addMonths(month, -1))}
          onNextMonth={() => setMonth(addMonths(month, 1))}
          canPrev={compareYearMonth(month, thisMonth) > 0}
          canNext={compareYearMonth(month, addMonths(thisMonth, 24)) < 0}
        />
        <CalendarLegend className="mt-4" />
        {failed ? (
          <Button variant="link" className="mt-3" onClick={reload}>
            The calendar could not load. Try again
          </Button>
        ) : null}
      </div>
      <form
        className="max-w-md space-y-4 self-start"
        onSubmit={(e) => {
          e.preventDefault();
          const f = formText(e.currentTarget);
          const status = f.status as 'blocked' | 'available';
          const dates = datesBetween(f.from!, f.to! < f.from! ? f.from! : f.to!);
          run(() => call('PUT', `/listings/${listingId}/availability`, { dates: dates.map((date) => ({ date, status })) }), {
            done: `${plural(dates.length, 'day', 'days')} ${status === 'blocked' ? 'closed' : 'opened'}`,
            onDone: () => {
              setLocal({});
              void reload();
            },
          });
        }}
      >
        <h2 className="text-heading">Close or open several days</h2>
        <p className="text-ink-soft">For holidays, repairs, or a booking you took by phone.</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="From">
            <Input name="from" type="date" min={today} required />
          </Field>
          <Field label="To">
            <Input name="to" type="date" min={today} required />
          </Field>
        </div>
        <Field label="Set these days to">
          <Select name="status">
            <option value="blocked">Closed</option>
            <option value="available">Free</option>
          </Select>
        </Field>
        {error ? (
          <p role="alert" className="text-kumkum">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'Updating' : 'Update calendar'}
        </Button>
      </form>
    </div>
  );
}
