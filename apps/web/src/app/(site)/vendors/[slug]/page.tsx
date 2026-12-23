import { BadgeCheck, ChevronLeft, Star } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { VENDOR_CATEGORY_LABELS, type CatalogVendor, type Wedding } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { ListingExplorer } from '@/components/vendors/listing-explorer';
import { PhotoStrip } from '@/components/vendors/photo-strip';
import { isIsoDate, todayInColombo } from '@/lib/dates';
import type { SearchParams } from '@/lib/filters';
import { formatFact, formatWhen, plural, spoken } from '@/lib/format';
import { api, apiOrNull, getMe } from '@/lib/server/api';
import { CATEGORY_TEMPLATES } from '@/lib/templates';

type Params = Promise<{ slug: string }>;
const getVendor = (slug: string) => apiOrNull<CatalogVendor>(`/catalog/vendors/${encodeURIComponent(slug)}`);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const vendor = await getVendor((await params).slug);
  if (!vendor) return { title: 'Vendor not found' };
  return { title: `${vendor.businessName}, ${vendor.area}`, description: vendor.tagline ?? undefined };
}

export default async function VendorPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  const [{ slug }, query, me] = await Promise.all([params, searchParams, getMe()]);
  const vendor = await getVendor(slug);
  if (!vendor) notFound();
  const today = todayInColombo();
  const date = isIsoDate(query.date) && query.date >= today ? query.date : undefined;
  const weddings = me?.role === 'customer' ? (await api<Wedding[]>('/weddings')).filter((w) => w.weddingDate >= today && w.status !== 'cancelled' && w.status !== 'completed') : [];

  const template = CATEGORY_TEMPLATES[vendor.category];
  const facts = template.vendorFacts
    .map((field) => ({ label: field.label, value: formatFact(field, vendor.attributes[field.key]) }))
    .filter((f) => f.value !== null);
  const photos = vendor.listings.flatMap((l) => l.media.filter((m) => m.mediaType === 'image').map((m) => ({ ...m, listingTitle: l.title })));

  return (
    <div className="mx-auto max-w-7xl px-5 pt-8 pb-24 lg:px-8">
      <Link href={date ? `/vendors?category=${vendor.category}&date=${date}` : `/vendors?category=${vendor.category}`} className="inline-flex items-center gap-1 py-1 text-ink-soft hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {spoken(VENDOR_CATEGORY_LABELS[vendor.category])}
      </Link>

      <section className="mt-4 grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-14">
        <div className="lg:py-8">
          <h1 className="text-display">{vendor.businessName}</h1>
          {vendor.tagline ? <p className="mt-4 text-xl">{vendor.tagline}</p> : null}
          {vendor.description ? <p className="mt-3 max-w-prose text-ink-soft">{vendor.description}</p> : null}
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <li className="flex items-center gap-1.5">
              <BadgeCheck className="size-5 text-leaf" aria-hidden="true" />
              Checked by our team
            </li>
            <li>{vendor.area}</li>
            {vendor.ratingCount ? (
              <li className="flex items-center gap-1.5">
                <Star className="size-4.5 fill-marigold text-marigold" aria-hidden="true" />
                {vendor.ratingAvg.toFixed(1)} from {plural(vendor.ratingCount, 'review', 'reviews')}
              </li>
            ) : null}
          </ul>
        </div>
        <Cover src={vendor.coverImageUrl} alt={vendor.coverImageUrl ? vendor.businessName : ''} category={vendor.category} seed={vendor.id} sizes="(min-width: 1024px) 50vw, 100vw" priority className="aspect-[16/11] rounded-xl max-lg:order-first" />
      </section>

      {photos.length ? (
        <section aria-label="Photos" className="mt-12">
          <PhotoStrip photos={photos} category={vendor.category} />
        </section>
      ) : null}

      <section aria-labelledby="book-title" className="mt-16">
        <h2 id="book-title" className="text-title">
          Check a date
        </h2>
        <p className="mt-2 mb-7 text-lg text-ink-soft">
          {vendor.listings.length > 1
            ? `${plural(vendor.listings.length, template.itemNoun, template.itemNounPlural)}, each with its own price and calendar.`
            : 'Pick a free day to see the full price and request it.'}
        </p>
        {vendor.listings.length ? (
          <ListingExplorer
            vendor={vendor}
            today={today}
            viewer={!me ? { kind: 'guest' } : me.role === 'customer' ? { kind: 'couple', weddings } : { kind: 'staff' }}
            initialDate={date}
            initialListingId={typeof query.listing === 'string' ? query.listing : undefined}
          />
        ) : (
          <p>This vendor has nothing open for booking right now.</p>
        )}
      </section>

      <section className="mt-20 grid gap-14 lg:grid-cols-2">
        <div>
          <h2 className="text-heading">Good to know</h2>
          <dl className="mt-4 divide-y divide-line border-y border-line">
            {[...facts, { label: 'Advance to confirm', value: `${vendor.advancePercent}% of the price` }].map((f) => (
              <div key={f.label} className="flex justify-between gap-6 py-3">
                <dt className="text-ink-soft">{f.label}</dt>
                <dd className="text-right">{f.value}</dd>
              </div>
            ))}
          </dl>
          {vendor.cancellationPolicy ? (
            <>
              <h3 className="mt-7 font-display text-lg font-bold">If you cancel</h3>
              <p className="mt-1 max-w-prose text-ink-soft">{vendor.cancellationPolicy}</p>
            </>
          ) : null}
        </div>
        <div>
          <h2 className="text-heading">Reviews</h2>
          {vendor.reviews.length ? (
            <ul className="mt-4 space-y-6">
              {vendor.reviews.map((r) => (
                <li key={r.id}>
                  <p className="flex gap-0.5" role="img" aria-label={`${r.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={n <= r.rating ? 'size-4.5 fill-marigold text-marigold' : 'size-4.5 text-mauve'} aria-hidden="true" />
                    ))}
                  </p>
                  {r.comment ? <blockquote className="mt-1.5 text-lg">{r.comment}</blockquote> : null}
                  <p className="mt-1 text-ink-soft">
                    {r.reviewer}, {r.listingTitle}, {formatWhen(r.createdAt).split(',')[0]}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-ink-soft">No reviews yet. Only couples who booked {vendor.businessName} here can leave one, after their wedding.</p>
          )}
        </div>
      </section>
    </div>
  );
}
