import type { Metadata } from 'next';
import Link from 'next/link';
import type { Payment } from '@wedding/shared';
import { PAYMENT_KIND } from '@/components/admin/payment-kind';
import { SettleCommission } from '@/components/admin/row-actions';
import { FilterTabs, rowLink, Table } from '@/components/admin/table';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatLKR, formatWhen } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Payments' };

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireRole('admin');
  const [{ show }, all] = await Promise.all([searchParams, api<Payment[]>('/admin/payments')]);
  const due = all.filter((p) => p.kind === 'commission' && p.status === 'pending');
  const rows = show === 'due' ? due : show === 'commission' ? all.filter((p) => p.kind === 'commission') : show === 'couples' ? all.filter((p) => p.kind !== 'commission') : all;
  return (
    <>
      <PageHead title="Payments">
        {due.length ? `${formatLKR(due.reduce((s, p) => s + p.amount, 0))} in commission still to collect from vendors.` : 'All commission is collected.'}
      </PageHead>
      <FilterTabs base="/admin/payments" param="show" value={show} options={[{ label: 'All' }, { value: 'due', label: 'Commission to collect', count: due.length }, { value: 'commission', label: 'All commission' }, { value: 'couples', label: 'From couples' }]} />
      {rows.length ? (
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
