import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Booking, PaymentOptions } from '@wedding/shared';
import { PayForm } from '@/components/payments/pay-form';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/status';
import { PageHead, WorkspaceShell } from '@/components/workspace/shell';
import { formatLongDate } from '@/lib/dates';
import { formatLKR } from '@/lib/format';
import { api, apiOrNull, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Pay' };

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireRole('customer'), params]);
  const [booking, options] = await Promise.all([apiOrNull<Booking>(`/bookings/${encodeURIComponent(id)}`), api<PaymentOptions>('/payments/options')]);
  if (!booking) notFound();
  const paid = booking.paidAmount ?? 0;
  const advance = booking.status === 'accepted';
  const due = advance ? booking.advanceAmount - paid : booking.status === 'confirmed' || booking.status === 'completed' ? booking.price - paid : 0;
  const back = `/plan/${booking.weddingId}`;
  const name = booking.vendor?.businessName ?? 'your booking';
  return (
    <WorkspaceShell me={me} title="Payment" nav={[{ href: back, label: 'My wedding', icon: 'weddings' }]}>
      <PageHead title={advance ? `Pay the advance for ${name}` : `Pay the balance for ${name}`}>
        {booking.listing?.title} on {formatLongDate(booking.eventDate)}
      </PageHead>
      {due <= 0 || booking.openTransfer ? (
        <Empty
          title={booking.openTransfer ? 'Your transfer is being checked' : 'There is nothing to pay right now'}
          action={
            <Button asChild>
              <Link href={back}>Back to my wedding</Link>
            </Button>
          }
        >
          {booking.openTransfer ? `Your agent is looking for ${formatLKR(booking.openTransfer.amount)} in the bank account. We tell you as soon as they find it.` : 'We tell you when the vendor has accepted and the advance is due.'}
        </Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <PayForm bookingId={booking.id} amount={due} options={options} phone={me.phone} backHref={back} />
          <aside className="h-fit rounded-xl bg-plum p-6 text-petal lg:order-last">
            <p className="text-petal/75">{advance ? 'Advance' : 'Balance'}</p>
            <p className="font-display text-4xl font-bold tabular-nums">{formatLKR(due)}</p>
            <dl className="mt-5 space-y-2 border-t border-petal/15 pt-4 tabular-nums">
              {[
                ['Full price', booking.price],
                ['Paid so far', paid],
                ['Left after this', booking.price - paid - due],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-petal/75">{label}</dt>
                  <dd>{formatLKR(value as number)}</dd>
                </div>
              ))}
            </dl>
            {booking.cancellationPolicy ? (
              <div className="mt-5 border-t border-petal/15 pt-4">
                <p className="font-medium">If you cancel</p>
                <p className="text-petal/80">{booking.cancellationPolicy}</p>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </WorkspaceShell>
  );
}
