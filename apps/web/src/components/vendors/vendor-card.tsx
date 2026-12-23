import { Star } from 'lucide-react';
import Link from 'next/link';
import { VENDOR_CATEGORY_LABELS, type VendorResult } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { formatLKR, plural, priceUnit, spoken } from '@/lib/format';
import { CATEGORY_TEMPLATES } from '@/lib/templates';

export function VendorCard({ vendor: v, date }: { vendor: VendorResult; date?: string }) {
  const template = CATEGORY_TEMPLATES[v.category];
  return (
    <article className="group relative">
      <Cover
        src={v.coverImageUrl}
        category={v.category}
        seed={v.id}
        sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
        className="aspect-[4/3] rounded-lg [&>*]:transition-transform [&>*]:duration-700 [&>*]:ease-out group-hover:[&>*]:scale-[1.04]"
      />
      {v.featured ? <p className="absolute top-3 left-3 rounded-full bg-flame px-3 py-0.5 text-sm font-medium text-plum-deep">Featured</p> : null}
      <div className="mt-3.5 flex items-start justify-between gap-4">
        <h2 className="text-heading">
          <Link href={`/vendors/${v.slug}${date ? `?date=${date}` : ''}`} className="after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:decoration-marigold group-hover:decoration-2 group-hover:underline-offset-4">
            {v.businessName}
          </Link>
        </h2>
        {v.ratingCount ? (
          <p className="mt-1 flex shrink-0 items-center gap-1 font-medium">
            <Star className="size-4 fill-marigold text-marigold" aria-hidden="true" />
            {v.ratingAvg.toFixed(1)}
            <span className="sr-only">out of 5,</span>
            <span className="font-normal text-ink-soft">({v.ratingCount})</span>
          </p>
        ) : null}
      </div>
      <p className="text-ink-soft">
        {spoken(VENDOR_CATEGORY_LABELS[v.category])}, {v.area}
      </p>
      {v.tagline ? <p className="mt-1.5">{v.tagline}</p> : null}
      <p className="mt-2 flex flex-wrap items-baseline gap-x-4">
        {v.fromPrice !== null ? (
          <span>
            From <span className="font-semibold">{formatLKR(v.fromPrice)}</span> <span className="text-ink-soft">{priceUnit(v)}</span>
          </span>
        ) : null}
        {v.freeListingCount !== null ? (
          <span className="font-medium text-leaf">{plural(v.freeListingCount, template.itemNoun, template.itemNounPlural)} free that day</span>
        ) : null}
      </p>
    </article>
  );
}
