import type { Metadata } from 'next';
import { ACTIVE_BOOKING_STATUSES } from '@wedding/shared';
import { Conversations } from '@/components/wedding/conversations';
import { PageHead } from '@/components/workspace/shell';
import { requireRole } from '@/lib/server/api';
import { getWedding, getWeddingBookings } from '@/lib/server/wedding';

export const metadata: Metadata = { title: 'Messages' };

export default async function MessagesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string }> }) {
  const [{ id }, query, me] = await Promise.all([params, searchParams, requireRole('customer')]);
  const [wedding, bookings] = await Promise.all([getWedding(id), getWeddingBookings(id)]);
  const agent = wedding.agent?.fullName;
  return (
    <>
      <PageHead title="Messages" />
      <Conversations
        weddingId={id}
        bookings={bookings.filter((b) => ACTIVE_BOOKING_STATUSES.includes(b.status))}
        withId={query.with}
        meId={me.id}
        base={`/plan/${id}/messages`}
        mainLabel={agent ? `${agent}, your agent` : 'Your agent'}
        empty={agent ? `${agent} looks after your wedding. Ask anything.` : 'An agent will join soon. Messages you leave now will be waiting for them.'}
      />
    </>
  );
}
