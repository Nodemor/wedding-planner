import type { Metadata } from 'next';
import type { Task } from '@wedding/shared';
import { Checklist } from '@/components/wedding/checklist';
import { PageHead } from '@/components/workspace/shell';
import { todayInColombo } from '@/lib/dates';
import { api } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Checklist' };

export default async function ChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tasks = await api<Task[]>(`/weddings/${id}/tasks`);
  const left = tasks.filter((t) => t.status !== 'done').length;
  return (
    <>
      <PageHead title="Checklist">{tasks.length ? (left ? `${left} of ${tasks.length} still to do.` : 'Everything is done.') : 'Shared with your agent.'}</PageHead>
      <Checklist weddingId={id} tasks={tasks} today={todayInColombo()} />
    </>
  );
}
