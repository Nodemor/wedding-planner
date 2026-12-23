'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Profile } from '@wedding/shared';
import { BetelMark } from '@/components/art/ornaments';
import { AccountMenu } from '@/components/site/account-menu';
import { NotificationBell } from '@/components/site/notification-bell';
import { Button } from '@/components/ui/button';
import { APP_NAME, WORKSPACE } from '@/lib/site';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/vendors', label: 'Find vendors' },
  { href: '/packages', label: 'Packages' },
  { href: '/#how', label: 'How booking works' },
];

export function SiteHeader({ me }: { me: (Profile & { unread: number }) | null }) {
  const pathname = usePathname();
  const overHero = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // On the home page the header stays clear until the hero has finished.
    const mark = document.getElementById('hero-end');
    if (!overHero || !mark) return;
    const watch = new IntersectionObserver(([entry]) => setScrolled(!!entry?.isIntersecting), {
      // Everything from the top tenth of the screen upwards counts as passed.
      rootMargin: '1000000px 0px -90% 0px',
    });
    watch.observe(mark);
    return () => watch.disconnect();
  }, [overHero]);
  useEffect(() => setOpen(false), [pathname]);

  const clear = overHero && !scrolled && !open;
  return (
    <header
      className={cn(
        'top-0 z-50 w-full transition-colors duration-300',
        overHero ? 'fixed' : 'sticky',
        clear ? 'text-petal' : 'border-b border-line bg-dusk text-ink',
      )}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-3 px-4 sm:gap-6 sm:px-5 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-display text-[1.2rem] font-bold tracking-tight whitespace-nowrap sm:text-[1.35rem]">
          <BetelMark className={cn('size-7', clear ? 'text-flame [--betel-vein:#43283a]' : 'text-leaf')} />
          {APP_NAME}
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-7 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname.startsWith(l.href) ? 'page' : undefined}
              className="py-2 decoration-marigold decoration-2 underline-offset-8 hover:underline aria-[current=page]:underline"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          {me ? (
            <>
              <NotificationBell unread={me.unread} />
              <Button asChild size="sm" variant={clear ? 'flame' : 'default'} className="hidden sm:inline-flex">
                <Link href={WORKSPACE[me.role].href}>{WORKSPACE[me.role].label}</Link>
              </Button>
              <AccountMenu me={me} />
            </>
          ) : (
            <>
              <Link href="/signin" className="hidden px-3 py-2 underline-offset-8 hover:underline sm:block">
                Sign in
              </Link>
              <Button asChild size="sm" variant={clear ? 'flame' : 'default'}>
                <Link href="/signup">Start planning</Link>
              </Button>
            </>
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen(!open)}
            className="-mr-2 rounded-full p-2 md:hidden"
          >
            {open ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
            <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.nav
            id="site-menu"
            aria-label="Main"
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden border-t border-line bg-dusk md:hidden"
          >
            <ul className="flex flex-col px-5 py-3 font-display text-2xl font-bold">
              {[...LINKS, me ? WORKSPACE[me.role] : { href: '/signin', label: 'Sign in' }].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} onClick={() => setOpen(false)} className="block py-2.5">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
