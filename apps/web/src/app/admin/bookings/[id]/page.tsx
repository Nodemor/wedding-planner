import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Booking, Message, Payment } from '@wedding/shared';
import { PAYMENT_KIND } from '@/components/admin/payment-kind';
import { Table } from '@/components/admin/table';
import { BookingCard } from '@/components/booking/booking-card';
import { MessageThread } from '@/components/wedding/message-thread';
import { PageHead } from '@/components/workspace/shell';
import { formatLongDate } from '@/lib/dates';
import { formatLKR, formatWhen } from '@/lib/format';
import { api, apiOrNull, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Booking' };

export default async function AdminBooking({ params }: { params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireRole('admin', 'agent'), params]);
  const booking = await apiOrNull<Booking>(`/bookings/${encodeURIComponent(id)}`);
  if (!booking) notFound();
  const [payments, messages] = await Promise.all([api<Payment[]>(`/bookings/${id}/payments`), api<Message[]>(`/weddings/${booking.weddingId}/messages?bookingId=${id}`)]);
  return (
    <>
      <PageHead title={booking.vendor?.businessName ?? 'Booking'}>
        For{' '}
        <Link href={`/admin/weddings/${booking.weddingId}`} className="underline underline-offset-4">
          {booking.weddingTitle ?? booking.customer?.fullName}
        </Link>{' '}
        on {formatLongDate(booking.eventDate)}
      </PageHead>
      <BookingCard booking={booking} viewer={me.role === 'admin' ? 'admin' : 'agent'} />
      <div className="mt-10 grid gap-10 xl:grid-cols-2">
        <section aria-labelledby="payments">
          <h2 id="payments" className="text-heading mb-3">
            Payments
          </h2>
          {payments.length ? (
            <Table narrow caption="Payments" head={[{ label: 'What for' }, { label: 'Received' }, { label: 'Amount', right: true }]}>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>
                    {PAYMENT_KIND[p.kind]}
                    <span className="block text-sm text-ink-soft">{[p.method?.replace('_', ' '), p.providerRef].filter(Boolean).join(', ')}</span>
                  </td>
                  <td className="whitespace-nowrap">{p.status === 'pending' ? 'Not collected' : formatWhen(p.paidAt ?? p.createdAt)}</td>
                  <td className="text-right tabular-nums">{formatLKR(p.amount)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-ink-soft">Nothing received yet.</p>
          )}
          {booking.cancellationPolicy ? (
            <>
              <h3 className="mt-6 font-display text-lg font-bold">Cancellation policy when booked</h3>
              <p className="text-ink-soft">{booking.cancellationPolicy}</p>
            </>
          ) : null}
        </section>
        <section aria-labelledby="thread">
          <h2 id="thread" className="text-heading mb-3">
            Messages about this booking
          </h2>
          <MessageThread weddingId={booking.weddingId} bookingId={booking.id} meId={me.id} initial={messages} empty="The couple and the vendor both read this thread." />
        </section>
      </div>
    </>
  );
}
