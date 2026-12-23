'use client';

import { Search } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';
import { AREAS, VENDOR_CATEGORY_LABELS, type VendorCategory } from '@wedding/shared';
import { CategoryIcon } from '@/components/category-icon';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import type { VendorFilters } from '@/lib/filters';
import { spoken } from '@/lib/format';
import { cn } from '@/lib/utils';

const query = (filters: VendorFilters) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined) params.set(k, String(v));
  return params.size ? `?${params}` : '';
};

export function FilterForm({ filters, today, categories }: { filters: VendorFilters; today: string; categories: VendorCategory[] }) {
  const submit = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => e.currentTarget.form?.requestSubmit();
  const chip = 'flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 font-medium whitespace-nowrap transition-colors';
  const on = 'border-plum bg-plum text-petal';
  const off = 'border-mauve hover:border-ink/50';
  return (
    <div>
      <nav aria-label="Category" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-3 [scrollbar-width:thin] lg:mx-0 lg:flex-wrap lg:px-0">
        <Link href={`/vendors${query({ ...filters, category: undefined })}`} aria-current={!filters.category ? 'true' : undefined} className={cn(chip, filters.category ? off : on)}>
          All
        </Link>
        {categories.map((c) => (
          <Link key={c} href={`/vendors${query({ ...filters, category: c })}`} aria-current={filters.category === c ? 'true' : undefined} className={cn(chip, filters.category === c ? on : off)}>
            <CategoryIcon category={c} className="size-4.5" />
            {spoken(VENDOR_CATEGORY_LABELS[c])}
          </Link>
        ))}
      </nav>
      {/* The key resets the fields when a link changes the filters. */}
      <Form key={JSON.stringify(filters)} action="/vendors" className="mt-3 grid grid-cols-2 items-end gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
        {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
        <Field label="Name or style" className="col-span-2 lg:col-span-1">
          <Input name="q" type="search" defaultValue={filters.q} placeholder="Kandyan, vintage, beach" maxLength={80} />
        </Field>
        <Field label="Wedding date">
          <Input name="date" type="date" min={today} defaultValue={filters.date} onChange={submit} />
        </Field>
        <Field label="Area">
          <Select name="area" defaultValue={filters.area ?? ''} onChange={submit}>
            <option value="">All of Matara</option>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {a === 'Matara' ? 'Matara town' : a}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Price from, up to">
          <Select name="maxPrice" defaultValue={filters.maxPrice ?? ''} onChange={submit}>
            <option value="">Any price</option>
            {[5000, 25000, 50000, 100000, 200000].map((p) => (
              <option key={p} value={p}>
                LKR {p.toLocaleString('en-LK')}
              </option>
            ))}
            {filters.maxPrice && ![5000, 25000, 50000, 100000, 200000].includes(filters.maxPrice) ? (
              <option value={filters.maxPrice}>LKR {filters.maxPrice.toLocaleString('en-LK')}</option>
            ) : null}
          </Select>
        </Field>
        <Button type="submit" className="max-lg:col-span-1">
          <Search aria-hidden="true" />
          Search
        </Button>
      </Form>
    </div>
  );
}
