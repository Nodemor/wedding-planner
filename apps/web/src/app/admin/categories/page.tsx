import type { Metadata } from 'next';
import { VENDOR_CATEGORY_LABELS, type CategoryInfo } from '@wedding/shared';
import { CategorySwitch } from '@/components/admin/row-actions';
import { CategoryArt } from '@/components/art/category-art';
import { PageHead } from '@/components/workspace/shell';
import { plural, spoken } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';
import { CATEGORY_TEMPLATES } from '@/lib/templates';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Categories' };

export default async function AdminCategories() {
  await requireRole('admin');
  const categories = await api<CategoryInfo[]>('/catalog/categories');
  return (
    <>
      <PageHead title="Categories">Closed categories are hidden from couples, and new vendors can’t join them.</PageHead>
      <ul className="grid gap-3 md:grid-cols-2">
        {categories.map((c) => {
          const label = spoken(VENDOR_CATEGORY_LABELS[c.category]);
          return (
            <li key={c.category} className="flex items-center gap-4 rounded-lg bg-petal p-3 pr-5">
              <CategoryArt category={c.category} className={cn('size-20 rounded-md', !c.isOpen && 'opacity-50 grayscale')} />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg leading-tight font-bold">{label}</h2>
                <p className="text-ink-soft">{c.isOpen || c.vendorCount ? plural(c.vendorCount, 'vendor', 'vendors') : CATEGORY_TEMPLATES[c.category].examples}</p>
              </div>
              <CategorySwitch info={c} label={label} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
