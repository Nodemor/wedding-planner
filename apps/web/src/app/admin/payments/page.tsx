import type { Metadata } from 'next';
import Link from 'next/link';
import type { Payment, PaymentOrder } from '@wedding/shared';
import { PAYMENT_KIND } from '@/components/admin/payment-kind';
import { ClosePaymentReview, SettleCommission } from '@/components/admin/row-actions';
import { FilterTabs, rowLink, Table } from '@/components/admin/table';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatLKR, formatWhen } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Payments' };

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireRole('admin');
  const [{ show }, all, orders] = await Promise.all([searchParams, api<Payment[]>('/admin/payments'), api<PaymentOrder[]>('/admin/orders')]);
  const due = all.filter((p) => p.kind === 'commission' && p.status === 'pending');
  const rows = show === 'due' ? due : show === 'commission' ? all.filter((p) => p.kind === 'commission') : show === 'couples' ? all.filter((p) => p.kind !== 'commission') : all;
  return (
    <>
      <PageHead title="Payments">
        {due.length ? `${formatLKR(due.reduce((s, p) => s + p.amount, 0))} in commission still to collect from vendors.` : 'All commission is collected.'}
      </PageHead>
      <FilterTabs base="/admin/payments" param="show" value={show} options={[{ label: 'All' }, { value: 'check', label: 'To check', count: orders.length }, { value: 'due', label: 'Commission to collect', count: due.length }, { value: 'commission', label: 'All commission' }, { value: 'couples', label: 'From couples' }]} />
      {show === 'check' ? (
        orders.length ? (
          <Table caption="Payments to check" head={[{ label: 'Booking' }, { label: 'What happened' }, { label: 'When' }, { label: 'Amount', right: true }, { label: '' }]}>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/admin/bookings/${o.bookingId}`} className={rowLink}>
                    {o.vendorName ?? 'Booking'}
                  </Link>
                  <span className="block text-ink-soft">{o.customerName}</span>
                </td>
                <td className="max-w-sm">
                  {o.status === 'review' ? o.note : `Bank transfer, reference ${o.reference}`}
                  {o.providerPaymentId ? <span className="block text-ink-soft">Gateway payment {o.providerPaymentId}</span> : null}
                </td>
                <td className="whitespace-nowrap">{formatWhen(o.createdAt)}</td>
                <td className="text-right tabular-nums">{formatLKR(o.amount)}</td>
                <td className="text-right">
                  {o.status === 'review' ? (
                    <ClosePaymentReview order={o} />
                  ) : (
                    <Link href={`/admin/bookings/${o.bookingId}`} className={rowLink}>
                      Check it
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty title="Nothing to check">Bank transfers and payments that do not match a booking show up here.</Empty>
        )
      ) : rows.length ? (
        <Table caption="Payments" head={[{ label: 'Booking' }, { label: 'What for' }, { label: 'When' }, { label: 'Reference' }, { label: 'Amount', right: true }, { label: '' }]}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={`/admin/bookings/${p.bookingId}`} className={rowLink}>
                  {p.vendorName ?? 'Booking'}
                </Link>
                <span className="block text-ink-soft">{p.listingTitle}</span>
              </td>
              <td>{PAYMENT_KIND[p.kind]}</td>
              <td className="whitespace-nowrap">{p.status === 'pending' ? 'Not collected' : formatWhen(p.paidAt ?? p.createdAt)}</td>
              <td className="text-ink-soft">{[p.method?.replace('_', ' '), p.providerRef].filter(Boolean).join(', ')}</td>
              <td className="text-right tabular-nums">
                {p.kind === 'refund' ? '-' : ''}
                {formatLKR(p.amount)}
              </td>
              <td className="text-right">{p.kind === 'commission' && p.status === 'pending' ? <SettleCommission payment={p} /> : null}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="Nothing here" />
      )}
    </>
  );
}
