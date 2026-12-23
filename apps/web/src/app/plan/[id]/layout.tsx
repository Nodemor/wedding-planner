import { WorkspaceShell } from '@/components/workspace/shell';
import { requireRole } from '@/lib/server/api';
import { getWedding } from '@/lib/server/wedding';

export default async function PlanLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireRole('customer'), params]);
  const wedding = await getWedding(id);
  const base = `/plan/${wedding.id}`;
  return (
    <WorkspaceShell
      me={me}
      title="Your plan"
      nav={[
        { href: base, label: 'Bookings', icon: 'bookings', exact: true },
        { href: `${base}/checklist`, label: 'Checklist', icon: 'checklist' },
        { href: `${base}/day`, label: 'The day', icon: 'day' },
        { href: `${base}/messages`, label: 'Messages', icon: 'messages' },
      ]}
    >
      {children}
    </WorkspaceShell>
  );
}
