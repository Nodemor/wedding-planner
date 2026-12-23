import type { Metadata } from 'next';
import Link from 'next/link';
import type { Wedding } from '@wedding/shared';
import { FilterTabs, rowLink, Table } from '@/components/admin/table';
import { Empty, Status, WEDDING_STATUS } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Weddings' };

export default async function AdminWeddings({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [me, { show }, all] = await Promise.all([requireRole('admin', 'agent'), searchParams, api<Wedding[]>('/weddings')]);
  const today = todayInColombo();
  const isOpen = (w: Wedding) => w.status === 'planning' || w.status === 'booked';
  const groups: Record<string, (w: Wedding) => boolean> = {
    upcoming: (w) => isOpen(w) && !!w.assignedAgentId && w.weddingDate >= today,
    unassigned: (w) => isOpen(w) && !w.assignedAgentId,
    requests: (w) => isOpen(w) && !!w.openRequestCount,
    past: (w) => !isOpen(w) || w.weddingDate < today,
  };
  const pick = show && groups[show] ? show : undefined;
  const shown = pick ? all.filter(groups[pick]!) : all;
  const label = { upcoming: me.role === 'agent' ? 'Yours' : 'Has an agent', unassigned: 'Needs an agent', requests: 'Custom requests', past: 'Past and closed' } as Record<string, string>;
  return (
    <>
      <PageHead title="Weddings">{me.role === 'agent' ? 'Take a wedding to send its requests to the vendors.' : undefined}</PageHead>
      <FilterTabs base="/admin/weddings" param="show" value={pick} options={[{ label: 'All', count: all.length }, ...Object.entries(groups).map(([value, fn]) => ({ value, label: label[value]!, count: all.filter(fn).length }))]} />
      {shown.length ? (
        <Table caption="Weddings" head={[{ label: 'Couple' }, { label: 'Date' }, { label: 'Agent' }, { label: 'Confirmed', right: true }, { label: 'Status' }]}>
          {shown.map((w) => (
            <tr key={w.id}>
              <td>
                <Link href={`/admin/weddings/${w.id}`} className={rowLink}>
                  {w.title ?? w.customer?.fullName ?? 'Wedding'}
                </Link>
                <span className="block text-ink-soft">{w.area}</span>
              </td>
              <td className="whitespace-nowrap">{formatLongDate(w.weddingDate)}</td>
              <td>{w.agent?.fullName ?? <span className="font-medium text-kumkum">Nobody yet</span>}</td>
              <td className="text-right tabular-nums">
                {w.confirmedCount ?? 0} of {w.bookingCount ?? 0}
              </td>
              <td>
                <Status entry={WEDDING_STATUS[w.status]} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No weddings here" />
      )}
    </>
  );
}
