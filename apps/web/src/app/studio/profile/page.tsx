import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { BusinessForm } from '@/components/vendor-editor/business-form';
import { BusinessSwitch } from '@/components/workspace/business-switch';
import { PageHead } from '@/components/workspace/shell';
import { currentBusiness } from '@/lib/server/studio';

export const metadata: Metadata = { title: 'Business profile' };

export default async function StudioProfile({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { vendor, all } = await currentBusiness((await searchParams).v);
  return (
    <>
      <PageHead
        title="Business profile"
        action={
          vendor.verificationStatus === 'verified' ? (
            <Button asChild variant="outline">
              <Link href={`/vendors/${vendor.slug}`}>See your page</Link>
            </Button>
          ) : null
        }
      />
      <BusinessSwitch all={all} current={vendor.id} base="/studio/profile" />
      <BusinessForm key={vendor.id} vendor={vendor} />
    </>
  );
}
