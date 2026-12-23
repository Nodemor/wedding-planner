'use client';

import Link from 'next/link';
import type { Profile } from '@wedding/shared';
import { Popover } from '@/components/ui/popover';
import { signOut } from '@/lib/server/auth-actions';
import { WORKSPACE } from '@/lib/site';

const item = 'block w-full rounded-md px-3 py-2 text-left hover:bg-ink/5';

export function AccountMenu({ me }: { me: Profile }) {
  const name = me.fullName ?? me.email ?? 'Account';
  return (
    <Popover
      label="Your account"
      className="w-60 p-2"
      trigger={
        <span className="flex size-8 items-center justify-center rounded-full bg-marigold font-display text-lg leading-none font-bold text-plum-deep">
          {name.slice(0, 1).toUpperCase()}
        </span>
      }
    >
      <p className="border-b border-line px-3 pt-1 pb-2.5">
        <span className="block truncate font-medium">{name}</span>
        <span className="block truncate text-sm text-ink-soft">{me.email}</span>
      </p>
      <div className="pt-1.5">
        <Link href={WORKSPACE[me.role].href} className={item}>
          {WORKSPACE[me.role].label}
        </Link>
        <Link href="/account" className={item}>
          Account settings
        </Link>
        <form action={signOut}>
          <button type="submit" className={item}>
            Sign out
          </button>
        </form>
      </div>
    </Popover>
  );
}
