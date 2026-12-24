import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { PaymentOrder } from '@wedding/shared';
import { TestPayment } from '@/components/payments/test-payment';
import { formatLKR } from '@/lib/format';
import { apiOrNull, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Test payment' };

/** Stands in for the gateway's page while none is connected. The API refuses it in production. */
export default async function TestPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const [, { id }] = await Promise.all([requireRole('customer'), params]);
  const order = await apiOrNull<PaymentOrder>(`/payments/orders/${encodeURIComponent(id)}`);
  if (!order || order.provider !== 'test') notFound();
  if (order.status !== 'pending') redirect(`/plan/payment/${id}`);
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-veil p-5">
      <div className="w-full max-w-md rounded-xl bg-petal p-7 sm:p-9">
        <p className="w-fit rounded-full bg-flame/40 px-3 py-0.5 text-sm font-medium">Test page, no money moves</p>
        <h1 className="text-heading mt-4">Pay {formatLKR(order.amount)}</h1>
        <p className="mt-1 text-ink-soft">
          {order.kind === 'advance' ? 'Advance' : 'Balance'} for {order.vendorName}. PayHere’s card page appears here once an admin adds the merchant keys.
        </p>
        <TestPayment orderId={order.id} />
      </div>
    </main>
  );
}
