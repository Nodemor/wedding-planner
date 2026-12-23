import type { Metadata } from 'next';
import type { TimelineItem } from '@wedding/shared';
import { DayTimeline } from '@/components/wedding/day-timeline';
import { PageHead } from '@/components/workspace/shell';
import { api } from '@/lib/server/api';
import { getWedding } from '@/lib/server/wedding';

export const metadata: Metadata = { title: 'The day' };

export default async function DayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [wedding, items] = await Promise.all([getWedding(id), api<TimelineItem[]>(`/weddings/${id}/timeline`)]);
  return (
    <>
      <PageHead title="The day">Your Nekath times first, everything else around them. Your agent works from the same list.</PageHead>
      <DayTimeline weddingId={id} weddingDate={wedding.weddingDate} items={items} />
    </>
  );
}
