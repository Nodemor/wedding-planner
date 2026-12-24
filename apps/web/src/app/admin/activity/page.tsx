import type { Metadata } from 'next';
import type { AuditEntry, Delivery } from '@wedding/shared';
import { FilterTabs, Table } from '@/components/admin/table';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatWhen } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Activity' };

const STATUS: Record<Delivery['status'], string> = { queued: 'Waiting', sending: 'Sending', sent: 'Sent', failed: 'Failed', skipped: 'Not sent' };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireRole('admin');
  const { show } = await searchParams;
  const messages = show === 'messages';
  const [log, deliveries] = await Promise.all([messages ? [] : api<AuditEntry[]>('/admin/activity'), messages ? api<Delivery[]>('/admin/deliveries') : []]);
  return (
    <>
      <PageHead title="Activity">{messages ? 'Emails and WhatsApp messages the site sent, newest first.' : 'Sign-ins and changes by your team, kept for 180 days.'}</PageHead>
      <FilterTabs base="/admin/activity" param="show" value={messages ? 'messages' : undefined} options={[{ label: 'Sign-ins and changes' }, { value: 'messages', label: 'Messages sent' }]} />
      {messages ? (
        deliveries.length ? (
          <Table caption="Messages sent" head={[{ label: 'Message' }, { label: 'To' }, { label: 'How' }, { label: 'When' }, { label: 'Result' }]}>
            {deliveries.map((d) => (
              <tr key={d.id}>
                <td>{d.title}</td>
                <td>{d.fullName}</td>
                <td>{d.channel === 'email' ? 'Email' : 'WhatsApp'}</td>
                <td className="whitespace-nowrap">{formatWhen(d.sentAt ?? d.createdAt)}</td>
                <td className={cn(d.status === 'failed' && 'text-kumkum')}>
                  {STATUS[d.status]}
                  {d.error ? <span className="block text-sm text-ink-soft">{d.error}</span> : null}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty title="No messages yet" />
        )
      ) : log.length ? (
        <Table caption="Sign-ins and changes" head={[{ label: 'What happened' }, { label: 'Who' }, { label: 'When' }, { label: 'From' }]}>
          {log.map((a) => (
            <tr key={a.id}>
              <td>
                {a.action}
                {a.detail ? <span className="block text-sm break-all text-ink-soft">{a.detail}</span> : null}
              </td>
              <td>{a.actorName ?? 'Unknown'}</td>
              <td className="whitespace-nowrap">{formatWhen(a.at)}</td>
              <td className="text-ink-soft">{a.ip}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="Nothing recorded yet" />
      )}
    </>
  );
}
