import type { Metadata } from 'next';
import Link from 'next/link';
import { ACTIVE_BOOKING_STATUSES, LAUNCH_VENDOR_CATEGORIES, VENDOR_CATEGORY_LABELS, type Wedding } from '@wedding/shared';
import { OilLamp } from '@/components/art/oil-lamp';
import { BookingCard } from '@/components/booking/booking-card';
import { CategoryIcon } from '@/components/category-icon';
import { Button } from '@/components/ui/button';
import { BOOKING_STATUS, CUSTOM_REQUEST_STATUS, Empty, Status, WEDDING_STATUS } from '@/components/ui/status';
import { CustomRequests } from '@/components/wedding/custom-requests';
import { EditWedding } from '@/components/wedding/wedding-form';
import { formatLongDate, formatShortDate, toUtc, todayInColombo } from '@/lib/dates';
import { formatLKR, plural, spoken } from '@/lib/format';
import { api } from '@/lib/server/api';
import { getCustomRequests, getWedding, getWeddingBookings } from '@/lib/server/wedding';

export const metadata: Metadata = { title: 'Your plan' };

export default async function PlanOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [wedding, bookings, requests, all] = await Promise.all([getWedding(id), getWeddingBookings(id), getCustomRequests(id), api<Wedding[]>('/weddings')]);
  const today = todayInColombo();
  const days = Math.round((toUtc(wedding.weddingDate).getTime() - toUtc(today).getTime()) / 86_400_000);
  const live = bookings.filter((b) => ACTIVE_BOOKING_STATUSES.includes(b.status));
  const replaced = new Set(bookings.map((b) => b.replacesBookingId));
  const waiting = bookings.filter((b) => (b.status === 'declined' || b.status === 'expired') && !replaced.has(b.id));
  const past = bookings.filter((b) => !live.includes(b) && !waiting.includes(b));
  const arranged = requests.filter((r) => r.status === 'arranged');
  const committed = live.reduce((sum, b) => sum + b.price, 0) + arranged.reduce((sum, r) => sum + (r.price ?? 0), 0);
  const paid = live.reduce((sum, b) => sum + (b.paidAmount ?? 0), 0);
  const done = (c: string) => live.some((b) => b.vendor?.category === c && (b.status === 'confirmed' || b.status === 'completed')) || arranged.some((r) => r.category === c);
  const lit = LAUNCH_VENDOR_CATEGORIES.map(done);
  const others = all.filter((w) => w.id !== id && w.status !== 'cancelled');

  return (
    <>
      <section className="grid overflow-hidden rounded-xl bg-plum text-petal md:grid-cols-[1fr_17rem]">
        <div className="p-6 sm:p-9">
          <h1 className="text-title">{wedding.title ?? 'Our wedding'}</h1>
          <p className="mt-2 text-lg text-petal/85">
            {formatLongDate(wedding.weddingDate)}, {wedding.area}
          </p>
          <p className="mt-6 font-display text-3xl font-bold text-flame">
            {days > 1 ? `${days} days to go` : days === 1 ? 'Tomorrow' : days === 0 ? 'Today' : WEDDING_STATUS[wedding.status].label}
          </p>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dt className="text-petal/75">Booked so far</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {formatLKR(committed)}
                {wedding.budget ? <span className="font-normal text-petal/75"> of {formatLKR(wedding.budget)}</span> : null}
              </dd>
            </div>
            <div>
              <dt className="text-petal/75">Paid</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatLKR(paid)}</dd>
            </div>
            {wedding.guestCount ? (
              <div>
                <dt className="text-petal/75">Guests</dt>
                <dd className="text-lg font-semibold tabular-nums">{wedding.guestCount}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-petal/75">Your agent</dt>
              <dd className="text-lg font-semibold">{wedding.agent?.fullName ?? 'Joining soon'}</dd>
            </div>
          </dl>
          <div className="mt-7 flex flex-wrap gap-3 [&_dialog]:text-ink">
            <Button asChild variant="flame">
              <Link href={`/vendors?date=${wedding.weddingDate}`}>Find vendors for this date</Link>
            </Button>
            <span className="[&>button]:border-petal/40 [&>button]:text-petal [&>button]:hover:bg-petal/10">
              <EditWedding wedding={wedding} today={today} />
            </span>
          </div>
        </div>
        <div className="flex items-end justify-center bg-plum-deep/50 px-6 pt-6">
          <OilLamp lit={lit} className="h-72 w-auto md:h-80" />
        </div>
      </section>

      <section aria-labelledby="needs" className="mt-10">
        <h2 id="needs" className="text-heading">
          {lit.every(Boolean) ? 'All seven lamps are lit' : `${lit.filter(Boolean).length} of 7 lamps lit`}
        </h2>
        <p className="text-ink-soft">Each kind of vendor is one lamp. It lights when a booking is confirmed, or when your agent arranges someone from outside.</p>
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
          {LAUNCH_VENDOR_CATEGORIES.map((c) => {
            const mine = live.filter((b) => b.vendor?.category === c);
            const best = mine.find((b) => b.status === 'confirmed' || b.status === 'completed') ?? mine[0];
            return (
              <li key={c} className="flex min-h-13 items-center gap-3 border-b border-line py-2">
                <CategoryIcon category={c} className="size-5 text-brass" />
                <span className="flex-1">{spoken(VENDOR_CATEGORY_LABELS[c])}</span>
                {!best && done(c) ? (
                  <Status entry={CUSTOM_REQUEST_STATUS.arranged} />
                ) : best ? (
                  <Status entry={BOOKING_STATUS[best.status]} />
                ) : (
                  <Link href={`/vendors?category=${c}&date=${wedding.weddingDate}`} className="font-medium underline decoration-marigold decoration-2 underline-offset-4">
                    See who is free
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="bookings" className="mt-12">
        <h2 id="bookings" className="text-heading mb-4">
          Bookings
        </h2>
        {live.length + waiting.length === 0 ? (
          <Empty
            title="No bookings yet"
            action={
              <Button asChild>
                <Link href={`/vendors?date=${wedding.weddingDate}`}>See who is free on {formatShortDate(wedding.weddingDate)}</Link>
              </Button>
            }
          >
            Halls and photographers go first, so most couples start there.
          </Empty>
        ) : (
          <div className="space-y-3">
            {[...waiting, ...live].map((b) => (
              <BookingCard key={b.id} booking={b} viewer="couple" messagesHref={`/plan/${id}/messages?with=${b.id}`} />
            ))}
          </div>
        )}
        {past.length ? (
          <details className="mt-6">
            <summary className="py-2 font-medium">{plural(past.length, 'closed booking', 'closed bookings')}</summary>
            <div className="mt-2 space-y-3">
              {past.map((b) => (
                <BookingCard key={b.id} booking={b} viewer="couple" />
              ))}
            </div>
          </details>
        ) : null}
      </section>

      <CustomRequests weddingId={id} requests={requests} viewer="couple" />

      <p className="mt-12 flex flex-wrap gap-x-6 gap-y-2 text-ink-soft">
        {others.map((w) => (
          <Link key={w.id} href={`/plan/${w.id}`} className="underline underline-offset-4">
            Open {w.title ?? 'the plan'} for {formatShortDate(w.weddingDate)}
          </Link>
        ))}
        <Link href="/plan/new" className="underline underline-offset-4">
          Open another plan
        </Link>
      </p>
    </>
  );
}
