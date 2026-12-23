import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { VENDOR_CATEGORY_LABELS, VERIFICATION_STATUSES, type Vendor } from '@wedding/shared';
import { FilterTabs, rowLink, Table } from '@/components/admin/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Empty, Status, VENDOR_STATUS } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { spoken } from '@/lib/format';
import { api } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Vendors' };

export default async function AdminVendors({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const [{ status, q }, vendors] = await Promise.all([searchParams, api<Vendor[]>('/admin/vendors')]);
  const needle = q?.trim().toLowerCase();
  const shown = vendors.filter((v) => (!status || v.verificationStatus === status) && (!needle || `${v.businessName} ${v.area} ${VENDOR_CATEGORY_LABELS[v.category]}`.toLowerCase().includes(needle)));
  return (
    <>
      <PageHead
        title="Vendors"
        action={
          <Form action="/admin/vendors" className="flex gap-2">
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <Input name="q" type="search" aria-label="Search vendors" placeholder="Name, area or category" defaultValue={q} className="w-60" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </Form>
        }
      />
      <FilterTabs
        base="/admin/vendors"
        param="status"
        value={status}
        options={[{ label: 'All', count: vendors.length }, ...VERIFICATION_STATUSES.map((s) => ({ value: s, label: VENDOR_STATUS[s].label, count: vendors.filter((v) => v.verificationStatus === s).length }))]}
      />
      {shown.length ? (
        <Table caption="Vendors" head={[{ label: 'Business' }, { label: 'Category' }, { label: 'Area' }, { label: 'Commission', right: true }, { label: 'Status' }]}>
          {shown.map((v) => (
            <tr key={v.id}>
              <td>
                <Link href={`/admin/vendors/${v.id}`} className={rowLink}>
                  {v.businessName}
                </Link>
                {v.featuredUntil && new Date(v.featuredUntil) > new Date() ? <span className="ml-2 rounded-full bg-flame/60 px-2 py-0.5 text-sm">Featured</span> : null}
              </td>
              <td>{spoken(VENDOR_CATEGORY_LABELS[v.category])}</td>
              <td>{v.area}</td>
              <td className="text-right tabular-nums">{v.commissionPercent}%</td>
              <td>
                <Status entry={VENDOR_STATUS[v.verificationStatus]} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No vendors here" />
      )}
    </>
  );
}
