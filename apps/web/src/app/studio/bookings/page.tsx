import type { Metadata } from 'next';
import Link from 'next/link';
import type { Booking, Message } from '@wedding/shared';
import { BookingCard } from '@/components/booking/booking-card';
import { Empty } from '@/components/ui/status';
import { MessageThread } from '@/components/wedding/message-thread';
import { PageHead } from '@/components/workspace/shell';
import { todayInColombo } from '@/lib/dates';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Bookings' };

export default async function StudioBookings({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  const [me, bookings, query] = await Promise.all([requireRole('vendor'), api<Booking[]>('/bookings?limit=100'), searchParams]);
  const today = todayInColombo();
  const open = bookings.find((b) => b.id === query.with);
  if (open) {
    const messages = await api<Message[]>(`/weddings/${open.weddingId}/messages?bookingId=${open.id}`);
    return (
      <>
        <PageHead title={open.weddingTitle ?? open.customer?.fullName ?? 'Booking'}>
          <Link href="/studio/bookings" className="underline underline-offset-4">
            All bookings
          </Link>
        </PageHead>
        <div className="space-y-5">
          <BookingCard booking={open} viewer="vendor" />
          <MessageThread weddingId={open.weddingId} bookingId={open.id} meId={me.id} initial={messages} empty="Say hello, or ask what the couple has in mind. Their agent reads this thread too." />
        </div>
      </>
    );
  }
  const byDate = [...bookings].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const groups: [string, Booking[]][] = [
    ['Waiting for your answer', byDate.filter((b) => b.status === 'pending_vendor')],
    ['Coming up', byDate.filter((b) => (b.status === 'accepted' || b.status === 'confirmed') && b.eventDate >= today)],
    ['Held, not sent to you yet', byDate.filter((b) => b.status === 'requested')],
    ['Past and closed', byDate.filter((b) => ['completed', 'declined', 'expired', 'cancelled'].includes(b.status) || ((b.status === 'accepted' || b.status === 'confirmed') && b.eventDate < today)).reverse()],
  ];
  return (
    <>
      <PageHead title="Bookings" />
      {bookings.length ? (
        <div className="space-y-10">
          {groups
            .filter(([, list]) => list.length)
            .map(([title, list]) => (
              <section key={title} aria-label={title}>
                <h2 className="text-heading mb-3">{title}</h2>
                <div className="space-y-3">
                  {list.map((b) => (
                    <BookingCard key={b.id} booking={b} viewer="vendor" messagesHref={`/studio/bookings?with=${b.id}`} />
                  ))}
                </div>
              </section>
            ))}
        </div>
      ) : (
        <Empty title="No bookings yet">Requests from couples will show here.</Empty>
      )}
    </>
  );
}
