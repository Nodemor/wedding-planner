import type { Metadata } from 'next';
import type { CategoryInfo, Listing, WeddingPackage } from '@wedding/shared';
import { PackageEditor } from '@/components/admin/package-editor';
import { rowLink, Table } from '@/components/admin/table';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatLKR } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Packages' };

export default async function AdminPackages() {
  await requireRole('admin');
  const [packages, listings, categories] = await Promise.all([api<WeddingPackage[]>('/packages'), api<Listing[]>('/listings?limit=100'), api<CategoryInfo[]>('/catalog/categories')]);
  const open = categories.filter((c) => c.isOpen).map((c) => c.category);
  return (
    <>
      <PageHead title="Packages" action={<PackageEditor listings={listings} categories={open} />}>
        Sets of vendors couples can book in one go.
      </PageHead>
      {packages.length ? (
        <Table caption="Packages" head={[{ label: 'Package' }, { label: 'Vendors' }, { label: 'Price', right: true }, { label: 'Shown to couples' }]}>
          {packages.map((p) => (
            <tr key={p.id}>
              <td>
                <PackageEditor pack={p} listings={listings} categories={open} className={rowLink} />
                <span className="block text-ink-soft">{p.area}</span>
              </td>
              <td className="max-w-sm">{p.items.map((i) => i.vendorName ?? 'Couple’s choice').join(', ')}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{p.price !== null ? formatLKR(p.price) : 'By agent'}</td>
              <td>{p.isPublished ? 'Yes' : 'Not yet'}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No packages yet">Put a few vendors who work well together into one price.</Empty>
      )}
    </>
  );
}
