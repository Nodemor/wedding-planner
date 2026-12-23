import { Check } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { Booking, CategoryInfo, VendorDetail } from '@wedding/shared';
import { BookingCard } from '@/components/booking/booking-card';
import { Button } from '@/components/ui/button';
import { Empty, Status, VENDOR_STATUS } from '@/components/ui/status';
import { BusinessForm } from '@/components/vendor-editor/business-form';
import { PageHead } from '@/components/workspace/shell';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { formatLKR } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';
import { getBusinesses } from '@/lib/server/studio';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Your business' };

export default async function StudioPage() {
  const [me, businesses] = await Promise.all([requireRole('vendor'), getBusinesses()]);
  if (!businesses.length) {
    const categories = (await api<CategoryInfo[]>('/catalog/categories')).filter((c) => c.isOpen).map((c) => c.category);
    return (
      <>
        <PageHead title="Tell us about your business">Couples see most of this on your page. Our team checks it before it goes live.</PageHead>
        <BusinessForm categories={categories} ownerPhone={me.phone} afterCreate="/studio/listings" />
      </>
    );
  }
  const [details, bookings] = await Promise.all([
    Promise.all(businesses.map((b) => api<VendorDetail>(`/vendors/${b.id}/detail`))),
    api<Booking[]>('/bookings?limit=100'),
  ]);
  const today = todayInColombo();
  const requests = bookings.filter((b) => b.status === 'pending_vendor').sort((a, b) => (a.respondBy ?? '').localeCompare(b.respondBy ?? ''));
  const upcoming = bookings.filter((b) => (b.status === 'accepted' || b.status === 'confirmed') && b.eventDate >= today).sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const value = upcoming.reduce((s, b) => s + b.price, 0);

  return (
    <>
      <PageHead title={businesses.length === 1 ? businesses[0]!.businessName : 'Your businesses'}>
        {upcoming.length ? `${upcoming.length} weddings ahead, worth ${formatLKR(value)}.` : 'No weddings booked yet.'}
      </PageHead>

      {details
        .filter((v) => v.verificationStatus !== 'verified')
        .map((v) => {
          const steps = [
            { done: !!v.description && !!v.tagline, label: 'Describe your business', href: '/studio/profile' },
            { done: !!v.cancellationPolicy, label: 'Write a cancellation policy', href: '/studio/profile' },
            { done: v.listings.length > 0, label: 'Add at least one thing couples can book', href: '/studio/listings' },
            { done: v.listings.some((l) => l.media.length > 0) || !!v.coverImageUrl, label: 'Add photos', href: '/studio/listings' },
          ];
          return (
            <section key={v.id} className="mb-8 rounded-xl bg-plum p-6 text-petal sm:p-8">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-heading">{v.businessName}</h2>
                <span className="rounded-full bg-petal">
                  <Status entry={VENDOR_STATUS[v.verificationStatus]} />
                </span>
              </div>
              <p className="mt-2 max-w-2xl text-petal/85">
                {v.verificationNotes ? `From our team: ${v.verificationNotes}` : 'Couples can’t see you yet. Finish these and our team will check your page.'}
              </p>
              <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">
                {steps.map((s) => (
                  <li key={s.label} className="border-t border-petal/15">
                    <Link href={`${s.href}?v=${v.id}`} className="flex items-center gap-3 py-2.5 hover:text-flame">
                      <span className={cn('flex size-6 items-center justify-center rounded-full border-2', s.done ? 'border-flame bg-flame text-plum-deep' : 'border-petal/40')}>
                        {s.done ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : null}
                      </span>
                      <span className={s.done ? 'text-petal/70' : 'font-medium'}>{s.label}</span>
                      <span className="sr-only">{s.done ? '(done)' : '(to do)'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

      <section aria-labelledby="answer">
        <h2 id="answer" className="text-heading mb-4">
          Waiting for your answer
        </h2>
        {requests.length ? (
          <div className="space-y-3">
            {requests.map((b) => (
              <BookingCard key={b.id} booking={b} viewer="vendor" messagesHref={`/studio/bookings?with=${b.id}`} />
            ))}
          </div>
        ) : (
          <Empty title="Nothing to answer">New requests show here with a 24 hour clock. Keep your calendar up to date so you only get days you can do.</Empty>
        )}
      </section>

      <section aria-labelledby="next" className="mt-12">
        <div className="mb-3 flex items-end justify-between gap-4">
          <h2 id="next" className="text-heading">
            Next weddings
          </h2>
          <Button asChild variant="link">
            <Link href="/studio/bookings">All bookings</Link>
          </Button>
        </div>
        {upcoming.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {upcoming.slice(0, 6).map((b) => (
              <li key={b.id} className="grid gap-x-6 py-3 sm:grid-cols-[14rem_1fr_auto]">
                <span className="font-medium">{formatLongDate(b.eventDate)}</span>
                <span className="text-ink-soft">
                  {b.weddingTitle ?? b.customer?.fullName}, {b.listing?.title}
                </span>
                <span className="tabular-nums">{b.status === 'confirmed' ? formatLKR(b.price) : 'Advance due'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">Accepted requests will line up here by date.</p>
        )}
      </section>
    </>
  );
}
