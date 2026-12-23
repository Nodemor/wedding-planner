import type { Metadata } from 'next';
import Link from 'next/link';
import { AREAS, VENDOR_CATEGORY_LABELS, type CategoryInfo, type VendorResult } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/status';
import { FilterForm } from '@/components/vendors/filter-form';
import { VendorCard } from '@/components/vendors/vendor-card';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { parseVendorFilters, type SearchParams } from '@/lib/filters';
import { formatLKR, plural, spoken } from '@/lib/format';
import { api } from '@/lib/server/api';

export const metadata: Metadata = {
  title: 'Vendors',
  description: 'Wedding venues, photographers, cars, cakes, astrologers and dancers in Matara, filtered by the date they are free.',
};

export default async function VendorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, categories] = await Promise.all([searchParams, api<CategoryInfo[]>('/catalog/categories')]);
  const open = categories.filter((c) => c.isOpen).map((c) => c.category);
  const launched = categories.some((c) => c.vendorCount);
  const today = todayInColombo();
  const filters = parseVendorFilters(params, today, AREAS, open);
  const query = new URLSearchParams(Object.entries(filters).map(([k, v]) => [k, String(v)]));
  const vendors = await api<VendorResult[]>(`/catalog/vendors?${query}`);

  const summary = [
    plural(vendors.length, 'vendor', 'vendors'),
    filters.date ? `with something free on ${formatLongDate(filters.date)}` : null,
    filters.maxPrice ? `from ${formatLKR(filters.maxPrice)} or less` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="mx-auto max-w-7xl px-5 pt-12 pb-24 lg:px-8 lg:pt-16">
      <h1 className="text-title">
        {filters.category ? spoken(VENDOR_CATEGORY_LABELS[filters.category]) : 'Wedding vendors'} in {filters.area ?? 'Matara'}
      </h1>
      <p className="mt-2 text-lg text-ink-soft" aria-live="polite">
        {summary}
      </p>
      <div className="mt-7">
        <FilterForm filters={filters} today={today} categories={open} />
      </div>
      {vendors.length ? (
        <ul className="mt-11 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {vendors.map((v) => (
            <li key={v.id}>
              <VendorCard vendor={v} date={filters.date} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-11">
          <Empty
            title={launched ? 'No vendors match all of these filters' : 'The first vendors are on their way'}
            action={
              <Button asChild variant="outline">
                <Link href="/vendors">Clear filters</Link>
              </Button>
            }
          >
            {launched ? 'Try a nearby date, another area or a higher price limit. Weekends fill up first.' : 'We check every business before it shows up here. Do you work at weddings? Sign up as a vendor.'}
          </Empty>
        </div>
      )}
      <p className="mt-14 max-w-2xl border-t border-line pt-6 text-lg">
        Want someone who is not listed here? Ask for them{' '}
        <Link href="/plan" className="font-medium underline decoration-marigold decoration-2 underline-offset-4">
          in your plan
        </Link>{' '}
        and your agent will arrange them for you.
      </p>
    </div>
  );
}
