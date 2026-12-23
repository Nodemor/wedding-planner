import type { Metadata } from 'next';
import { ACTIVE_BOOKING_STATUSES, type AdminUser, type Task, type TimelineItem } from '@wedding/shared';
import { AssignAgent, ClaimWedding } from '@/components/admin/assign-agent';
import { FilterTabs } from '@/components/admin/table';
import { BookingCard } from '@/components/booking/booking-card';
import { Empty, Status, WEDDING_STATUS } from '@/components/ui/status';
import { Checklist } from '@/components/wedding/checklist';
import { Conversations } from '@/components/wedding/conversations';
import { CustomRequests } from '@/components/wedding/custom-requests';
import { DayTimeline } from '@/components/wedding/day-timeline';
import { EditWedding } from '@/components/wedding/wedding-form';
import { PageHead } from '@/components/workspace/shell';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { formatLKR } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';
import { getCustomRequests, getWedding, getWeddingBookings } from '@/lib/server/wedding';

export const metadata: Metadata = { title: 'Wedding' };

export default async function AdminWedding({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; with?: string }> }) {
  const [me, { id }, query] = await Promise.all([requireRole('admin', 'agent'), params, searchParams]);
  const [wedding, bookings, requests, agents] = await Promise.all([getWedding(id), getWeddingBookings(id), getCustomRequests(id), me.role === 'admin' ? api<AdminUser[]>('/admin/agents') : []]);
  const mine = me.role === 'admin' || wedding.assignedAgentId === me.id;
  const today = todayInColombo();
  const base = `/admin/weddings/${id}`;
  const tab = query.with ? 'messages' : query.tab;
  const active = bookings.filter((b) => ACTIVE_BOOKING_STATUSES.includes(b.status));
  const replaced = new Set(bookings.map((b) => b.replacesBookingId));
  const needs = bookings.filter((b) => (b.status === 'declined' || b.status === 'expired') && !replaced.has(b.id));
  const closed = bookings.filter((b) => !active.includes(b) && !needs.includes(b));

  return (
    <>
      <PageHead title={wedding.title ?? wedding.customer?.fullName ?? 'Wedding'} action={me.role === 'admin' ? <AssignAgent wedding={wedding} agents={agents} /> : mine ? undefined : <ClaimWedding wedding={wedding} />}>
        {formatLongDate(wedding.weddingDate)}, {wedding.area}
      </PageHead>
      <div className="mb-8 flex flex-wrap items-center gap-x-10 gap-y-4 rounded-lg bg-petal px-5 py-4 sm:px-6">
        <Status entry={WEDDING_STATUS[wedding.status]} />
        <dl className="flex flex-wrap gap-x-10 gap-y-3 max-sm:w-full sm:flex-1">
          {[
            ['Couple', wedding.customer?.fullName],
            ['Phone', wedding.customer?.phone],
            ['Guests', wedding.guestCount?.toLocaleString('en-LK')],
            ['Budget', wedding.budget ? formatLKR(wedding.budget) : null],
            ['Booked', formatLKR(active.reduce((s, b) => s + b.price, 0) + requests.reduce((s, r) => s + (r.status === 'arranged' ? (r.price ?? 0) : 0), 0))],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-ink-soft">{label}</dt>
              <dd className="font-medium">{value ?? 'Not given'}</dd>
            </div>
          ))}
        </dl>
        {mine ? <EditWedding wedding={wedding} today={today} /> : null}
        {wedding.notes ? <p className="w-full border-t border-line pt-3">{wedding.notes}</p> : null}
      </div>
      {!mine ? (
        <Empty title="Nobody looks after this wedding yet">Take it to see the bookings, messages and checklist. The held requests go to the vendors at the same moment.</Empty>
      ) : (
        <>
          <FilterTabs base={base} param="tab" value={tab} options={[{ label: 'Bookings', count: active.length + needs.length }, { value: 'custom', label: 'Custom requests', count: requests.filter((r) => r.status === 'open').length || undefined }, { value: 'checklist', label: 'Checklist' }, { value: 'day', label: 'The day' }, { value: 'messages', label: 'Messages' }]} />
          {tab === 'custom' ? (
            <CustomRequests weddingId={id} requests={requests} viewer="staff" />
          ) : tab === 'checklist' ? (
            <Checklist weddingId={id} tasks={await api<Task[]>(`/weddings/${id}/tasks`)} today={today} />
          ) : tab === 'day' ? (
            <DayTimeline weddingId={id} weddingDate={wedding.weddingDate} items={await api<TimelineItem[]>(`/weddings/${id}/timeline`)} />
          ) : tab === 'messages' ? (
            <Conversations weddingId={id} bookings={active} withId={query.with} meId={me.id} base={`${base}?tab=messages`} mainLabel="The couple" empty="No messages with the couple yet." />
          ) : bookings.length ? (
            <div className="space-y-3">
              {[...needs, ...active, ...closed].map((b) => (
                <BookingCard key={b.id} booking={b} viewer={me.role === 'admin' ? 'admin' : 'agent'} detailHref={`/admin/bookings/${b.id}`} messagesHref={`${base}?with=${b.id}`} />
              ))}
            </div>
          ) : (
            <Empty title="No bookings yet">The couple has not requested anyone.</Empty>
          )}
        </>
      )}
    </>
  );
}
