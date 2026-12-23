import type { Metadata } from 'next';
import type { VendorDetail } from '@wedding/shared';
import { ListingEditor } from '@/components/vendor-editor/listing-editor';
import { BusinessSwitch } from '@/components/workspace/business-switch';
import { PageHead } from '@/components/workspace/shell';
import { api } from '@/lib/server/api';
import { currentBusiness } from '@/lib/server/studio';

export const metadata: Metadata = { title: 'What you offer' };

export default async function StudioListings({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { vendor, all } = await currentBusiness((await searchParams).v);
  const detail = await api<VendorDetail>(`/vendors/${vendor.id}/detail`);
  return (
    <>
      <PageHead title="What you offer">Each one has its own price, photos and calendar.</PageHead>
      <BusinessSwitch all={all} current={vendor.id} base="/studio/listings" />
      <ListingEditor vendor={detail} listings={detail.listings} />
    </>
  );
}
