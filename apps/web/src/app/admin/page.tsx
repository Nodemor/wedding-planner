import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminOverview } from '@wedding/shared';
import { MonthsChart } from '@/components/admin/months-chart';
import { BOOKING_STATUS, Status } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { formatLKR } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Overview' };

export default async function AdminPage() {
  await requireRole('admin');
  const o = await api<AdminOverview>('/admin/overview');
  const queue = [
    { n: o.weddingsUnassigned, label: 'Weddings without an agent', note: 'Their requests have not gone to vendors yet', href: '/admin/weddings?show=unassigned' },
    { n: o.bookingsNeedBackup, label: 'Bookings that need a backup', note: 'The vendor declined or did not answer', href: '/admin/bookings?status=backup' },
    { n: o.customRequestsOpen, label: 'Custom requests to arrange', note: 'Couples want someone who is not on the site', href: '/admin/weddings?show=requests' },
    { n: o.vendorsPending, label: 'Vendors to verify', note: 'Couples cannot see them until you do', href: '/admin/vendors?status=pending' },
    { n: o.paymentsToCheck, label: 'Payments to check', note: 'Bank transfers, and money that did not match a booking', href: '/admin/payments?show=check' },
    { n: o.bookingsAdvanceDue, label: 'Advances to collect', note: 'The date is locked but not confirmed', href: '/admin/bookings?status=accepted' },
    { n: o.bookingsAwaitingVendor, label: 'Requests with vendors', note: 'Answered within 24 hours or they expire', href: '/admin/bookings?status=pending_vendor' },
  ];
  return (
    <>
      <PageHead title="Overview">{formatLongDate(todayInColombo())}</PageHead>
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <section aria-labelledby="queue" className="rounded-xl bg-plum p-3 text-petal sm:p-5">
            <h2 id="queue" className="text-heading px-3 pt-2 pb-2">
              What needs you
            </h2>
            <ul>
              {queue.map((q) => (
                <li key={q.label} className="border-t border-petal/12 first:border-0">
                  <Link href={q.href} className="group flex items-center gap-4 rounded-md px-3 py-3 hover:bg-petal/8">
                    <span className={cn('w-11 text-center font-display text-3xl leading-none font-bold tabular-nums', q.n ? 'text-flame' : 'text-petal/35')}>{q.n}</span>
                    <span className="flex-1">
                      <span className="block font-medium">{q.label}</span>
                      <span className="block text-petal/70">{q.note}</span>
                    </span>
                    <ChevronRight className="size-4.5 opacity-50 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-xl bg-petal p-6 sm:p-7">
            <MonthsChart rows={o.weddingsByMonth} />
          </section>
        </div>
        <div className="space-y-6">
          <section aria-labelledby="money" className="rounded-xl bg-petal p-6 sm:p-7">
            <h2 id="money" className="text-heading">
              Money
            </h2>
            <dl className="mt-3 divide-y divide-line">
              {[
                ['Confirmed bookings', o.confirmedValue],
                ['Commission collected', o.commissionCollected],
                ['Commission to collect', o.commissionPending],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-3">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{formatLKR(value as number)}</dd>
                </div>
              ))}
            </dl>
            <Link href="/admin/payments" className="mt-2 inline-block font-medium underline decoration-marigold decoration-2 underline-offset-4">
              See every payment
            </Link>
          </section>
          <section aria-labelledby="statuses" className="rounded-xl bg-petal p-6 sm:p-7">
            <h2 id="statuses" className="text-heading">
              All bookings
            </h2>
            <ul className="mt-3 divide-y divide-line">
              {o.bookingsByStatus.map((s) => (
                <li key={s.status}>
                  <Link href={`/admin/bookings?status=${s.status}`} className="flex items-center justify-between py-2.5 hover:bg-veil/40">
                    <Status entry={BOOKING_STATUS[s.status]} />
                    <span className="text-lg font-semibold tabular-nums">{s.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-ink-soft">
              {o.weddingsOpen} open weddings, {o.vendorsVerified} verified vendors.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
