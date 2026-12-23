import type { Metadata } from 'next';
import type { PortfolioEdit } from '@wedding/shared';
import { EditList } from '@/components/vendor-editor/edits';
import { BusinessSwitch } from '@/components/workspace/business-switch';
import { PageHead } from '@/components/workspace/shell';
import { api } from '@/lib/server/api';
import { currentBusiness } from '@/lib/server/studio';

export const metadata: Metadata = { title: 'Suggested changes' };

export default async function StudioChanges({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { vendor, all } = await currentBusiness((await searchParams).v);
  const edits = await api<PortfolioEdit[]>(`/vendors/${vendor.id}/edits`);
  return (
    <>
      <PageHead title="Suggested changes">When our team works on your page, nothing changes until you approve it here.</PageHead>
      <BusinessSwitch all={all} current={vendor.id} base="/studio/changes" />
      <EditList edits={edits} canReview empty="Suggestions from our team will wait here for you." />
    </>
  );
}
