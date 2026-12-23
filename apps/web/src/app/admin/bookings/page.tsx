import type { Metadata } from 'next';
import Link from 'next/link';
import { BOOKING_STATUSES, type Booking } from '@wedding/shared';
import { FilterTabs, rowLink, Table } from '@/components/admin/table';
import { BOOKING_STATUS, Empty, Status } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatShortDate } from '@/lib/dates';
import { formatLKR, formatUntil } from '@/lib/format';
import { api } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Bookings' };

export default async function AdminBookings({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  // Declined and expired together, minus the ones already replaced.
  const backup = status === 'backup';
  const known = (BOOKING_STATUSES as readonly string[]).includes(status ?? '') ? status : undefined;
  let rows: Booking[];
  if (backup) {
    const all = await api<Booking[]>('/bookings?limit=100');
    const replaced = new Set(all.map((b) => b.replacesBookingId));
    rows = all.filter((b) => (b.status === 'declined' || b.status === 'expired') && !replaced.has(b.id));
  } else rows = await api<Booking[]>(`/bookings?limit=100${known ? `&status=${known}` : ''}`);

  return (
    <>
      <PageHead title="Bookings" />
      <FilterTabs base="/admin/bookings" param="status" value={backup ? 'backup' : known} options={[{ label: 'All' }, { value: 'backup', label: 'Needs a backup' }, ...BOOKING_STATUSES.map((s) => ({ value: s, label: BOOKING_STATUS[s].label }))]} />
      {rows.length ? (
        <Table caption="Bookings" head={[{ label: 'Vendor' }, { label: 'Wedding' }, { label: 'Date' }, { label: 'Price', right: true }, { label: 'Paid', right: true }, { label: 'Status' }]}>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>
                <Link href={`/admin/bookings/${b.id}`} className={rowLink}>
                  {b.vendor?.businessName}
                </Link>
                <span className="block text-ink-soft">{b.listing?.title}</span>
              </td>
              <td>
                <Link href={`/admin/weddings/${b.weddingId}`} className="hover:underline">
                  {b.weddingTitle ?? b.customer?.fullName}
                </Link>
              </td>
              <td className="whitespace-nowrap">{formatShortDate(b.eventDate)}</td>
              <td className="text-right tabular-nums">{formatLKR(b.price)}</td>
              <td className="text-right tabular-nums">{b.paidAmount ? formatLKR(b.paidAmount) : ''}</td>
              <td>
                <Status entry={BOOKING_STATUS[b.status]} />
                {b.status === 'pending_vendor' && b.respondBy ? <span className="mt-0.5 block text-sm text-ink-soft">Due {formatUntil(b.respondBy)}</span> : null}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No bookings here" />
      )}
    </>
  );
}
