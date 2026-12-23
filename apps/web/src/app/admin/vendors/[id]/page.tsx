import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { VENDOR_CATEGORY_LABELS, type AdminUser, type PortfolioEdit, type VendorDetail } from '@wedding/shared';
import { FilterTabs } from '@/components/admin/table';
import { VendorTerms, VerifyVendor } from '@/components/admin/vendor-controls';
import { Button } from '@/components/ui/button';
import { BusinessForm } from '@/components/vendor-editor/business-form';
import { EditList } from '@/components/vendor-editor/edits';
import { ListingEditor } from '@/components/vendor-editor/listing-editor';
import { PageHead } from '@/components/workspace/shell';
import { spoken } from '@/lib/format';
import { api, apiOrNull, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Vendor' };

export default async function AdminVendor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [me, { id }, { tab }] = await Promise.all([requireRole('admin', 'agent'), params, searchParams]);
  const vendor = await apiOrNull<VendorDetail>(`/vendors/${encodeURIComponent(id)}/detail`);
  if (!vendor) notFound();
  const admin = me.role === 'admin';
  const [edits, agents] = await Promise.all([
    api<PortfolioEdit[]>(`/vendors/${vendor.id}/edits`),
    admin ? api<AdminUser[]>('/admin/agents') : [],
  ]);
  // Agents may only suggest changes, and only on portfolios the vendor asked the team to manage.
  const mayEdit = admin || vendor.portfolioManaged;
  const mode = admin ? 'direct' : 'propose';
  const waiting = edits.filter((e) => e.status === 'pending').length;

  return (
    <>
      <PageHead
        title={vendor.businessName}
        action={
          vendor.verificationStatus === 'verified' ? (
            <Button asChild variant="outline">
              <Link href={`/vendors/${vendor.slug}`}>See the public page</Link>
            </Button>
          ) : null
        }
      >
        {spoken(VENDOR_CATEGORY_LABELS[vendor.category])}, {vendor.area}
        {vendor.phone ? (
          <>
            {', '}
            <a href={`tel:${vendor.phone.replace(/\s/g, '')}`} className="underline underline-offset-4">
              {vendor.phone}
            </a>
          </>
        ) : null}
      </PageHead>
      <FilterTabs
        base={`/admin/vendors/${vendor.id}`}
        param="tab"
        value={tab}
        options={[{ label: admin ? 'Verification and terms' : 'Summary' }, { value: 'profile', label: 'Profile' }, { value: 'listings', label: 'What they offer', count: vendor.listings.length }, { value: 'changes', label: 'Suggested changes', count: waiting }]}
      />
      {tab === 'profile' ? (
        mayEdit ? <BusinessForm vendor={vendor} mode={mode} /> : <p>This vendor looks after their own page.</p>
      ) : tab === 'listings' ? (
        mayEdit ? <ListingEditor vendor={vendor} listings={vendor.listings} mode={mode} /> : <p>This vendor looks after their own page.</p>
      ) : tab === 'changes' ? (
        <EditList edits={edits} canReview={false} empty="Changes our team suggests wait here until the vendor approves them." />
      ) : admin ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <VerifyVendor
            vendor={vendor}
            ready={[
              { ok: !!vendor.description, label: 'a description' },
              { ok: !!vendor.cancellationPolicy, label: 'a cancellation policy' },
              { ok: vendor.listings.length > 0, label: 'something to book' },
              { ok: !!vendor.phone, label: 'a phone number' },
            ]}
          />
          <VendorTerms vendor={vendor} agents={agents} />
        </div>
      ) : (
        <div className="max-w-2xl space-y-3 rounded-lg bg-petal p-6">
          <p>{vendor.description ?? 'No description yet.'}</p>
          <p className="text-ink-soft">
            {vendor.advancePercent}% advance. {vendor.cancellationPolicy}
          </p>
        </div>
      )}
    </>
  );
}
