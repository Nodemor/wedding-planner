'use client';

import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpenCheck, Building2, CalendarDays, CalendarHeart, ClipboardList, Gauge, HeartHandshake, Inbox, ListChecks, MessageCircle, Package, Plug, ScrollText, Settings2, ShieldCheck, Star, Users, Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import type { Profile } from '@wedding/shared';
import { BetelMark, Liyawela } from '@/components/art/ornaments';
import { AccountMenu } from '@/components/site/account-menu';
import { NotificationBell } from '@/components/site/notification-bell';
import { APP_NAME } from '@/lib/site';
import { cn } from '@/lib/utils';

const ICONS = {
  bookings: BookOpenCheck, business: Building2, calendar: CalendarDays, day: CalendarHeart, edits: ClipboardList, overview: Gauge, weddings: HeartHandshake, inbox: Inbox,
  checklist: ListChecks, messages: MessageCircle, packages: Package, settings: Settings2, vendors: ShieldCheck, reviews: Star, people: Users, payments: Wallet, connections: Plug, activity: ScrollText,
} satisfies Record<string, LucideIcon>;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  count?: number;
  /** Only this exact path lights it up. */
  exact?: boolean;
}

/** The frame around every signed-in workspace: night-plum rail on the side, tabs on top on phones. */
export function WorkspaceShell({ me, nav, title, children }: { me: Profile & { unread: number }; nav: NavItem[]; title: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const rail = useRef<HTMLElement>(null);
  // On phones the tabs scroll sideways: keep the open one in view.
  useEffect(() => {
    const el = rail.current;
    const tab = el?.querySelector<HTMLElement>('[aria-current]');
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);
  const isOn = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(`${n.href}/`));
  return (
    <div className="flex min-h-dvh flex-1 flex-col lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <div className="bg-plum-deep text-petal lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex h-16 items-center justify-between gap-3 px-4 lg:h-20 lg:px-5">
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold whitespace-nowrap">
            <BetelMark className="size-6 text-flame [--betel-vein:#23141e]" />
            {APP_NAME}
          </Link>
          <div className="flex items-center gap-1 lg:hidden">
            <NotificationBell unread={me.unread} />
            <AccountMenu me={me} />
          </div>
        </div>
        {nav.length ? (
          <nav ref={rail} aria-label={title} className="relative flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] lg:flex-1 lg:flex-col lg:overflow-y-auto lg:pt-2">
            {nav.map((n) => {
              const Icon = ICONS[n.icon];
              const on = isOn(n);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? 'page' : undefined}
                  className={cn('relative flex shrink-0 items-center gap-3 rounded-md px-3 py-2 whitespace-nowrap', on ? 'text-plum-deep' : 'text-petal/80 hover:bg-petal/10 hover:text-petal')}
                >
                  {on ? <motion.span layoutId="nav" className="absolute inset-0 rounded-md bg-flame" transition={{ type: 'spring', stiffness: 520, damping: 42 }} /> : null}
                  <Icon className="relative size-4.5" aria-hidden="true" />
                  <span className="relative font-medium">{n.label}</span>
                  {n.count ? (
                    <span className={cn('relative ml-auto min-w-5 rounded-full px-1.5 text-center text-sm font-semibold tabular-nums', on ? 'bg-plum-deep/15' : 'bg-kumkum text-petal')}>
                      {n.count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        ) : null}
        <Liyawela className="mx-5 my-6 hidden w-auto text-brass lg:block" />
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="hidden h-16 items-center justify-end gap-1.5 px-8 lg:flex">
          <Link href="/vendors" className="mr-3 underline-offset-8 hover:underline">
            Find vendors
          </Link>
          <NotificationBell unread={me.unread} />
          <AccountMenu me={me} />
        </div>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-7 pb-20 sm:px-6 lg:px-8 lg:pt-3">
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageHead({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 className="text-title">{title}</h1>
        {children ? <div className="mt-1.5 max-w-2xl text-lg text-ink-soft">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
