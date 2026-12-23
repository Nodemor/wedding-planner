import Image from 'next/image';
import type { VendorCategory } from '@wedding/shared';
import { CategoryArt } from '@/components/art/category-art';
import { cn } from '@/lib/utils';

/** A vendor's photo, or their category's drawing until they add one. */
export function Cover({
  src,
  alt = '',
  category,
  seed,
  sizes,
  priority,
  className,
}: {
  src?: string | null;
  alt?: string;
  category: VendorCategory;
  seed: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('relative overflow-hidden bg-plum', className)}>
      {src?.startsWith('/media/') ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : src ? (
        // Photos hosted elsewhere skip the optimizer, which only fetches from known hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <CategoryArt category={category} seed={seed} className="absolute inset-0" />
      )}
    </div>
  );
}
