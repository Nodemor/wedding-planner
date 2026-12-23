import type { UserRole } from '@wedding/shared';

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? 'Wedding Platform';

/** Where each role works, and what the link there is called. */
export const WORKSPACE: Record<UserRole, { href: string; label: string }> = {
  customer: { href: '/plan', label: 'My wedding' },
  vendor: { href: '/studio', label: 'My business' },
  agent: { href: '/admin/weddings', label: 'Agent desk' },
  admin: { href: '/admin', label: 'Admin' },
};
