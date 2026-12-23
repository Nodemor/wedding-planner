import type { PortfolioEdit } from '@wedding/shared';
import { WorkspaceShell } from '@/components/workspace/shell';
import { api, requireRole } from '@/lib/server/api';
import { getBusinesses } from '@/lib/server/studio';

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const [me, businesses] = await Promise.all([requireRole('vendor'), getBusinesses()]);
  const [requests, edits] = await Promise.all([
    businesses.length ? api<unknown[]>('/bookings?status=pending_vendor&limit=100') : [],
    Promise.all(businesses.map((b) => api<PortfolioEdit[]>(`/vendors/${b.id}/edits`))),
  ]);
  const waiting = edits.flat().filter((e) => e.status === 'pending').length;
  return (
    <WorkspaceShell
      me={me}
      title="Your business"
      nav={
        businesses.length
          ? [
              { href: '/studio', label: 'Today', icon: 'overview', exact: true },
              { href: '/studio/bookings', label: 'Bookings', icon: 'bookings', count: requests.length },
              { href: '/studio/calendar', label: 'Calendar', icon: 'calendar' },
              { href: '/studio/listings', label: 'What you offer', icon: 'packages' },
              { href: '/studio/profile', label: 'Business profile', icon: 'business' },
              { href: '/studio/changes', label: 'Suggested changes', icon: 'edits', count: waiting },
            ]
          : []
      }
    >
      {children}
    </WorkspaceShell>
  );
}
