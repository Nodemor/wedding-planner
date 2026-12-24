'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { VENDOR_CATEGORY_LABELS, type CategoryInfo, type VendorCategory } from '@wedding/shared';
import { CategoryArt } from '@/components/art/category-art';
import { gsap, MOTION_OK, useGSAP } from '@/lib/gsap';
import { plural } from '@/lib/format';
import { CATEGORY_TEMPLATES } from '@/lib/templates';
import { cn } from '@/lib/utils';

const PHOTOS: Partial<Record<VendorCategory, string>> = {
  venue_hotel: 'sunset-hotel',
  photography_video: 'photographer',
  planner_decor: 'arch-drape',
  wedding_car: 'morris-ribbons',
  cake_food: 'cake-berries',
  astrologer: 'pink-lotus',
  dance_music: 'drummers',
};

/**
 * One panel per category; the one under the pointer or focus opens up.
 * Adapted from ReactBits AccordionGallery (https://reactbits.dev), with photos or our own artwork,
 * real links on first tap, and a plain stacked list on phones.
 */
export function CategoryGallery({ categories }: { categories: CategoryInfo[] }) {
  const root = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);

  useGSAP(
    () => {
      gsap.matchMedia().add(`${MOTION_OK} and (min-width: 768px)`, () => {
        // The artwork drifts at its own pace inside each panel while the row passes.
        gsap.fromTo('[data-art]', { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true } });
      });
    },
    { scope: root },
  );

  return (
    <ul ref={root} className="flex flex-col gap-2 md:h-[31rem] md:flex-row">
      {categories.map((c, i) => {
        const open = i === active;
        return (
          <li
            key={c.category}
            className={cn('relative min-w-0 md:transition-[flex-grow] md:duration-600 md:ease-[cubic-bezier(0.2,0.8,0.2,1)]', open ? 'md:grow-[5]' : 'md:grow')}
            style={{ flexBasis: 0 }}
          >
            <Link
              href={`/vendors?category=${c.category}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              className="group relative flex h-24 items-stretch overflow-hidden rounded-lg bg-plum text-petal md:block md:h-full"
            >
              <span className="relative w-28 shrink-0 max-md:overflow-hidden md:absolute md:inset-0 md:w-auto">
                <span data-art className="absolute inset-0 md:-top-[8%] md:-bottom-[8%] md:left-1/2 md:w-[42rem] md:-translate-x-1/2">
                  {PHOTOS[c.category] ? (
                    <Image src={`/media/photos/${PHOTOS[c.category]}.webp`} alt="" fill sizes="(min-width: 768px) 640px, 112px" className="object-cover" />
                  ) : (
                    <CategoryArt category={c.category} className="overflow-visible" />
                  )}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn('absolute inset-0 hidden bg-linear-to-t from-plum-deep from-10% via-plum-deep/55 via-45% to-transparent to-80% transition-opacity duration-500 md:block', open ? 'opacity-85' : 'opacity-100')}
              />
              <span className="relative flex min-w-0 flex-1 flex-col justify-center px-4 md:absolute md:inset-x-0 md:bottom-0 md:block md:w-[25rem] md:max-w-[100cqw] md:p-6">
                <span
                  className={cn(
                    'block font-display text-xl leading-tight font-bold md:text-3xl md:transition-opacity md:duration-300',
                    !open && 'md:opacity-0',
                  )}
                >
                  {VENDOR_CATEGORY_LABELS[c.category].replace('&', 'and')}
                </span>
                <span className={cn('mt-1 block text-petal/85 max-md:truncate md:transition-opacity md:duration-300', !open && 'md:opacity-0')}>
                  <span className="hidden md:inline">{CATEGORY_TEMPLATES[c.category].examples}. </span>
                  {c.vendorCount ? plural(c.vendorCount, 'vendor', 'vendors') : 'Vendors joining soon'}
                  <span className="hidden md:inline"> in and around Matara</span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'absolute bottom-6 left-1/2 hidden -translate-x-1/2 rotate-180 font-display text-xl font-bold whitespace-nowrap [writing-mode:vertical-rl] md:block md:transition-opacity md:duration-300',
                  open && 'opacity-0',
                )}
              >
                {VENDOR_CATEGORY_LABELS[c.category].replace('&', 'and')}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
