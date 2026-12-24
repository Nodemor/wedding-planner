import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Booking, PaymentOrder } from '@wedding/shared';
import { PaymentResult } from '@/components/payments/payment-result';
import { WorkspaceShell } from '@/components/workspace/shell';
import { apiOrNull, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Payment' };

/** Where the gateway sends people back to. Coming back proves nothing: the page waits for the gateway's own message. */
export default async function PaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ left?: string }> }) {
  const [me, { id }, { left }] = await Promise.all([requireRole('customer'), params, searchParams]);
  const order = await apiOrNull<PaymentOrder>(`/payments/orders/${encodeURIComponent(id)}`);
  if (!order) notFound();
  const booking = await apiOrNull<Booking>(`/bookings/${order.bookingId}`);
  const back = booking ? `/plan/${booking.weddingId}` : '/plan';
  return (
    <WorkspaceShell me={me} title="Payment" nav={[{ href: back, label: 'My wedding', icon: 'weddings' }]}>
      <PaymentResult order={order} leftEarly={left === '1'} backHref={back} />
    </WorkspaceShell>
  );
}
