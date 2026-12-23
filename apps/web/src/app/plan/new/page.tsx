import type { Metadata } from 'next';
import { CreateWedding } from '@/components/wedding/wedding-form';
import { PageHead, WorkspaceShell } from '@/components/workspace/shell';
import { todayInColombo } from '@/lib/dates';
import { requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'New plan' };

export default async function NewPlanPage() {
  const me = await requireRole('customer');
  return (
    <WorkspaceShell me={me} title="Your plan" nav={[]}>
      <div className="max-w-2xl">
        <PageHead title="Open your wedding plan">Vendors are booked for this date, so put in the one your astrologer gave you if you have it. You can change it until you book.</PageHead>
        <CreateWedding today={todayInColombo()} />
      </div>
    </WorkspaceShell>
  );
}
