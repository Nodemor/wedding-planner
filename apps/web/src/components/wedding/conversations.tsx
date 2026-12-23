import Link from 'next/link';
import type { Booking, Message } from '@wedding/shared';
import { cn } from '@/lib/utils';
import { api } from '@/lib/server/api';
import { MessageThread } from './message-thread';

/** The wedding's own thread plus one for each vendor, chosen by ?with=. */
export async function Conversations({ weddingId, bookings, withId, meId, base, mainLabel, empty }: { weddingId: string; bookings: Booking[]; withId?: string; meId: string; base: string; mainLabel: string; empty: string }) {
  const current = bookings.find((b) => b.id === withId);
  const messages = await api<Message[]>(`/weddings/${weddingId}/messages${current ? `?bookingId=${current.id}` : ''}`);
  const tab = 'block shrink-0 rounded-md px-3.5 py-2.5 whitespace-nowrap';
  return (
    <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Conversations" className="flex gap-1 overflow-x-auto md:flex-col">
        <Link href={base} aria-current={current ? undefined : 'page'} className={cn(tab, current ? 'hover:bg-ink/5' : 'bg-plum font-medium text-petal')}>
          {mainLabel}
        </Link>
        {bookings.map((b) => (
          <Link key={b.id} href={`${base}${base.includes("?") ? "&" : "?"}with=${b.id}`} aria-current={current?.id === b.id ? 'page' : undefined} className={cn(tab, current?.id === b.id ? 'bg-plum font-medium text-petal' : 'hover:bg-ink/5')}>
            {b.vendor?.businessName}
            <span className="block text-sm opacity-75">{b.listing?.title}</span>
          </Link>
        ))}
      </nav>
      <MessageThread
        key={current?.id ?? 'main'}
        weddingId={weddingId}
        bookingId={current?.id}
        meId={meId}
        initial={messages}
        empty={current ? `Write to ${current.vendor?.businessName}. Your agent can read this thread too.` : empty}
      />
    </div>
  );
}
