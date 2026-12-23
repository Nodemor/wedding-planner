'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Booking, CatalogVendor, ListingDetail, Wedding } from '@wedding/shared';
import { CalendarLegend, MonthGrid, STATUS_TEXT } from '@/components/calendar/month-grid';
import { useListingCalendar } from '@/components/calendar/use-calendar';
import { Cover } from '@/components/cover';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { call, useAction } from '@/lib/client';
import { addMonths, compareYearMonth, formatLongDate, formatShortDate, yearMonthOf, type IsoDate } from '@/lib/dates';
import { formatFact, formatLKR, formatPrice, priceUnit } from '@/lib/format';
import { CATEGORY_TEMPLATES } from '@/lib/templates';
import { cn } from '@/lib/utils';

type Viewer = { kind: 'guest' } | { kind: 'staff' } | { kind: 'couple'; weddings: Wedding[] };

export function ListingExplorer({
  vendor,
  today,
  viewer,
  initialDate,
  initialListingId,
}: {
  vendor: CatalogVendor;
  today: IsoDate;
  viewer: Viewer;
  initialDate?: IsoDate;
  initialListingId?: string;
}) {
  const weddings = viewer.kind === 'couple' ? viewer.weddings : [];
  const [listing, setListing] = useState<ListingDetail>(() => vendor.listings.find((l) => l.id === initialListingId) ?? vendor.listings[0]!);
  const [weddingId, setWeddingId] = useState((weddings.find((w) => w.weddingDate === initialDate) ?? weddings[0])?.id ?? '');
  const wedding = weddings.find((w) => w.id === weddingId);
  const [date, setDate] = useState<IsoDate | null>(initialDate ?? wedding?.weddingDate ?? null);
  const [month, setMonth] = useState(() => yearMonthOf(date ?? today));
  const [gigId, setGigId] = useState<string | null>(listing.gigs[0]?.id ?? null);
  const [quantity, setQuantity] = useState('');
  const [sent, setSent] = useState<Booking | null>(null);
  const { days, busy, failed, reload } = useListingCalendar(listing.id, month);
  const { run, pending } = useAction();

  const template = CATEGORY_TEMPLATES[vendor.category];
  const gig = listing.gigs.find((g) => g.id === gigId);
  const unitPrice = gig?.price ?? listing.basePrice;
  const count = listing.pricing === 'flat' ? 1 : Number(quantity) || (listing.pricing === 'per_guest' ? (wedding?.guestCount ?? 0) : 0);
  const total = unitPrice === null ? null : unitPrice * count;
  const thisMonth = yearMonthOf(today);
  const status = date ? days?.[date] : undefined;
  const wrongDay = !!wedding && !!date && wedding.weddingDate !== date;

  const choose = (l: ListingDetail) => {
    setListing(l);
    setGigId(l.gigs[0]?.id ?? null);
    setQuantity('');
    setSent(null);
  };

  const request = () =>
    run(
      async () => {
        let id = wedding?.id;
        if (!id) {
          const created = await call<Wedding>('POST', '/weddings', {
            weddingDate: date,
            area: vendor.area,
            ...(listing.pricing === 'per_guest' && count ? { guestCount: count } : {}),
          });
          id = created.id;
        }
        return call<Booking>('POST', '/bookings', {
          weddingId: id,
          listingId: listing.id,
          ...(gigId ? { gigId } : {}),
          ...(listing.pricing !== 'flat' && count ? { quantity: count } : {}),
        });
      },
      { done: 'Request sent', onDone: (b) => { setSent(b); void reload(); } },
    );

  const back = `/vendors/${vendor.slug}?listing=${listing.id}${date ? `&date=${date}` : ''}`;
  const facts = template.listingFacts
    .map((f) => ({ label: f.label, value: formatFact(f, f.key === 'capacity' ? (listing.capacity ?? undefined) : listing.attributes[f.key]) }))
    .filter((f) => f.value !== null);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_25rem] lg:items-start">
      <div>
        {vendor.listings.length > 1 ? (
          <div role="radiogroup" aria-label={`Choose a ${template.itemNoun}`} className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3">
            {vendor.listings.map((l) => {
              const on = l.id === listing.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(l)}
                  className={cn('rounded-lg border-2 p-1.5 text-left transition-colors', on ? 'border-plum bg-petal' : 'border-transparent hover:bg-petal/70')}
                >
                  <Cover src={l.media[0]?.url} category={vendor.category} seed={l.id} sizes="180px" className="aspect-[16/10] rounded-sm" />
                  <span className="block px-1.5 pt-2 font-medium">{l.title}</span>
                  <span className="block px-1.5 pb-1 text-sm text-ink-soft">{l.basePrice !== null ? formatPrice(l.basePrice, priceUnit(l)) : 'Priced by option'}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={listing.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="mt-8 first:mt-0">
            <h3 className="text-heading">{listing.title}</h3>
            {listing.description ? <p className="mt-1.5 max-w-prose text-lg text-ink-soft">{listing.description}</p> : null}
            {facts.length ? (
              <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
                {facts.map((f) => (
                  <div key={f.label}>
                    <dt className="text-sm text-ink-soft">{f.label}</dt>
                    <dd className="font-medium">{f.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {listing.gigs.length ? (
              <fieldset className="mt-8">
                <legend className="font-display text-xl font-bold">{listing.gigs.length > 1 ? 'Choose an option' : 'What you get'}</legend>
                <div className="mt-3 divide-y divide-line border-y border-line">
                  {listing.gigs.map((g) => (
                    <label key={g.id} className={cn('flex cursor-pointer gap-4 py-4', gigId === g.id ? 'text-ink' : 'text-ink-soft hover:text-ink')}>
                      <input type="radio" name="gig" checked={gigId === g.id} onChange={() => setGigId(g.id)} className="mt-1.5 size-4 accent-plum" />
                      <span className="flex-1">
                        <span className="flex flex-wrap justify-between gap-x-4 text-lg font-medium">
                          {g.title}
                          <span className="tabular-nums">{formatPrice(g.price, priceUnit(listing))}</span>
                        </span>
                        {g.description ? <span className="mt-0.5 block">{g.description}</span> : null}
                        {g.inclusions.length ? (
                          <span className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
                            {g.inclusions.map((inc) => (
                              <span key={inc} className="flex items-center gap-1.5">
                                <Check className="size-4 text-leaf" aria-hidden="true" />
                                {inc}
                              </span>
                            ))}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>

      <aside aria-label="Dates and booking" className="overflow-hidden rounded-xl bg-petal shadow-xl shadow-plum/10 lg:sticky lg:top-24">
        <div className="p-5 sm:p-6">
          <MonthGrid
            month={month}
            today={today}
            selected={date}
            onSelect={(d) => {
              setDate(d);
              setSent(null);
            }}
            statusOf={(d) => days?.[d]}
            onlyFree
            busy={busy}
            onPrevMonth={() => setMonth(addMonths(month, -1))}
            onNextMonth={() => setMonth(addMonths(month, 1))}
            canPrev={compareYearMonth(month, thisMonth) > 0}
            canNext={compareYearMonth(month, addMonths(thisMonth, 24)) < 0}
          />
          <CalendarLegend className="mt-3" />
          {failed ? (
            <p role="alert" className="mt-3 text-kumkum">
              This calendar could not load.{' '}
              <button type="button" onClick={reload} className="underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : null}
        </div>

        <div className="border-t border-line bg-veil/50 p-5 sm:p-6">
          {sent ? (
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
              <p className="font-display text-xl font-bold">Requested for {formatShortDate(sent.eventDate)}</p>
              <p className="mt-1 text-ink-soft">
                {sent.status === 'requested'
                  ? 'The date is held for you. An agent will pick up your wedding and send this to the vendor.'
                  : `${vendor.businessName} has 24 hours to answer. The date is held for you until then.`}
              </p>
              <Button asChild className="mt-4 w-full">
                <Link href="/plan">Open your plan</Link>
              </Button>
            </motion.div>
          ) : viewer.kind === 'staff' ? (
            <p className="text-ink-soft">Bookings are made from a couple’s account. Agents can swap vendors from the wedding’s page.</p>
          ) : (
            <div className="space-y-4">
              {weddings.length > 1 ? (
                <Field label="For which wedding?">
                  <Select
                    value={weddingId}
                    onChange={(e) => {
                      setWeddingId(e.target.value);
                      const next = weddings.find((w) => w.id === e.target.value);
                      if (next) {
                        setDate(next.weddingDate);
                        setMonth(yearMonthOf(next.weddingDate));
                      }
                    }}
                  >
                    {weddings.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title ?? 'Our wedding'}, {formatShortDate(w.weddingDate)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              {listing.pricing !== 'flat' ? (
                <Field
                  label={listing.pricing === 'per_guest' ? 'Guests' : `Quantity (${listing.priceUnit ?? 'units'})`}
                  hint={listing.pricing === 'per_guest' && listing.capacity ? `Holds up to ${listing.capacity}` : undefined}
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={listing.pricing === 'per_guest' ? (listing.capacity ?? undefined) : undefined}
                    value={quantity}
                    placeholder={listing.pricing === 'per_guest' && wedding?.guestCount ? String(wedding.guestCount) : undefined}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </Field>
              ) : null}

              <dl className="space-y-1">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-soft">Date</dt>
                  <dd className="text-right">{date ? formatLongDate(date) : 'Pick one above'}</dd>
                </div>
                {total !== null && total > 0 ? (
                  <>
                    <div className="flex justify-between gap-4">
                      <dt className="text-ink-soft">Total</dt>
                      <dd className="font-display text-xl font-bold tabular-nums">{formatLKR(total)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-ink-soft">Advance to confirm ({vendor.advancePercent}%)</dt>
                      <dd className="tabular-nums">{formatLKR((total * vendor.advancePercent) / 100)}</dd>
                    </div>
                  </>
                ) : null}
              </dl>

              {date && status && status !== 'available' ? (
                <p className="text-kumkum">
                  {formatShortDate(date)}: {STATUS_TEXT[status].toLowerCase()}. Pick another date{vendor.listings.length > 1 ? ` or ${template.itemNoun}` : ''}.
                </p>
              ) : null}
              {wrongDay ? (
                <p className="text-ink-soft">
                  Your plan is for {formatShortDate(wedding!.weddingDate)}. <button type="button" className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-4" onClick={() => { setDate(wedding!.weddingDate); setMonth(yearMonthOf(wedding!.weddingDate)); }}>Go back to that day</button>, or change the date in your plan first.
                </p>
              ) : null}

              {viewer.kind === 'guest' ? (
                <Button asChild className="w-full">
                  <Link href={`/signup?next=${encodeURIComponent(back)}`}>Create an account to request</Link>
                </Button>
              ) : (
                <Button className="w-full" disabled={pending || !date || status !== 'available' || wrongDay || count < 1} onClick={request}>
                  {pending ? 'Sending your request' : wedding || !date ? 'Request this date' : `Start a plan for ${formatShortDate(date)} and request`}
                </Button>
              )}
              <p className="text-sm text-ink-soft">You pay nothing now. The advance is due once the vendor accepts.</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
