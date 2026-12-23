'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Notification } from '@wedding/shared';
import { Popover } from '@/components/ui/popover';
import { call } from '@/lib/client';
import { formatWhen } from '@/lib/format';
import { cn } from '@/lib/utils';

export function NotificationBell({ unread: initial }: { unread: number }) {
  const [unread, setUnread] = useState(initial);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setUnread(initial), [initial]);

  const load = async () => {
    try {
      setFailed(false);
      setItems(await call<Notification[]>('GET', '/me/notifications'));
      if (unread > 0) {
        await call('POST', '/me/notifications/read');
        setUnread(0);
      }
    } catch {
      setFailed(true);
    }
  };

  return (
    <Popover
      label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      onOpen={load}
      className="-right-14 w-[min(22rem,calc(100vw-2rem))] sm:right-0"
      trigger={
        <>
          <Bell className="size-5" aria-hidden="true" />
          {unread ? (
            <span className="absolute top-0.5 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-kumkum px-1 text-[0.7rem] leading-none font-semibold text-petal">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </>
      }
    >
      <p className="border-b border-line px-4 py-3 font-display text-lg font-bold">Notifications</p>
      <ul className="max-h-96 overflow-y-auto py-1.5">
        {failed ? <li className="px-4 py-6 text-ink-soft">Notifications could not load. Close this and try again.</li> : null}
        {!items && !failed ? <li className="px-4 py-6 text-ink-soft">Loading</li> : null}
        {items?.length === 0 ? <li className="px-4 py-6 text-ink-soft">Nothing yet. Booking updates and messages will show here.</li> : null}
        {items?.map((n) => (
          <li key={n.id}>
            <Link href={n.href ?? '#'} className={cn('block px-4 py-2.5 hover:bg-ink/5', !n.readAt && 'bg-flame/20')}>
              <span className="block font-medium">{n.title}</span>
              {n.body ? <span className="block text-sm text-ink-soft">{n.body}</span> : null}
              <span className="block text-sm text-ink-soft">{formatWhen(n.createdAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Popover>
  );
}
