'use client';

import type { WeddingPackage } from '@wedding/shared';
import { VENDOR_CATEGORY_LABELS } from '@wedding/shared';
import { CategoryIcon } from '@/components/category-icon';
import { formatLKR } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * A package on night plum, with lamplight that follows the pointer.
 * The glow is adapted from ReactBits SpotlightCard (https://reactbits.dev).
 */
export function PackageCard({ pack, children, className }: { pack: WeddingPackage; children?: React.ReactNode; className?: string }) {
  return (
    <article
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`);
        e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`);
      }}
      className={cn('group relative flex flex-col overflow-hidden rounded-lg bg-plum p-6 text-petal sm:p-7', className)}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(22rem_circle_at_var(--x,80%)_var(--y,0%),rgb(228_147_46/.38),transparent_70%)] opacity-60 transition-opacity duration-500 group-hover:opacity-100"
      />
      <div className="relative flex flex-1 flex-col">
        <h3 className="text-heading">{pack.title}</h3>
        {pack.description ? <p className="mt-1.5 text-petal/85">{pack.description}</p> : null}
        <ul className="mt-5 space-y-2.5">
          {pack.items.map((item) => (
            <li key={item.id} className="flex gap-3">
              {item.category ? <CategoryIcon category={item.category} className="mt-0.5 size-5 shrink-0 text-flame" /> : null}
              <span>
                {item.listingTitle ?? `Your choice of ${VENDOR_CATEGORY_LABELS[item.category!].replace('&', 'and').toLowerCase()}`}
                {item.vendorName ? <span className="block text-sm text-petal/70">{item.vendorName}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-7">
          {pack.price !== null ? <p className="font-display text-2xl font-bold tabular-nums">{formatLKR(pack.price)}</p> : <p className="text-petal/80">Priced with your agent</p>}
          {children}
        </div>
      </div>
    </article>
  );
}
