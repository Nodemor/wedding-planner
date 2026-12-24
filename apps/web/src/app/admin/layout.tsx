import type { AdminOverview } from '@wedding/shared';
import { WorkspaceShell, type NavItem } from '@/components/workspace/shell';
import { api, requireRole } from '@/lib/server/api';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('admin', 'agent');
  let nav: NavItem[] = [
    { href: '/admin/weddings', label: 'Weddings', icon: 'weddings' },
    { href: '/admin/bookings', label: 'Bookings', icon: 'bookings' },
    { href: '/admin/vendors', label: 'Vendors', icon: 'vendors' },
  ];
  if (me.role === 'admin') {
    const o = await api<AdminOverview>('/admin/overview');
    nav = [
      { href: '/admin', label: 'Overview', icon: 'overview', exact: true },
      { href: '/admin/weddings', label: 'Weddings', icon: 'weddings', count: o.weddingsUnassigned },
      { href: '/admin/bookings', label: 'Bookings', icon: 'bookings', count: o.bookingsNeedBackup },
      { href: '/admin/vendors', label: 'Vendors', icon: 'vendors', count: o.vendorsPending },
      { href: '/admin/payments', label: 'Payments', icon: 'payments', count: o.paymentsToCheck },
      { href: '/admin/packages', label: 'Packages', icon: 'packages' },
      { href: '/admin/categories', label: 'Categories', icon: 'settings' },
      { href: '/admin/reviews', label: 'Reviews', icon: 'reviews' },
      { href: '/admin/people', label: 'People', icon: 'people' },
      { href: '/admin/connections', label: 'Connections', icon: 'connections' },
      { href: '/admin/activity', label: 'Activity', icon: 'activity' },
    ];
  }
  return (
    <WorkspaceShell me={me} title={me.role === 'admin' ? 'Admin' : 'Agent desk'} nav={nav}>
      {children}
    </WorkspaceShell>
  );
}
