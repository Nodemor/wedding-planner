import Link from 'next/link';
import type { Vendor } from '@wedding/shared';
import { cn } from '@/lib/utils';

export function BusinessSwitch({ all, current, base }: { all: Vendor[]; current: string; base: string }) {
  if (all.length < 2) return null;
  return (
    <nav aria-label="Your businesses" className="mb-6 flex flex-wrap gap-2">
      {all.map((v) => (
        <Link key={v.id} href={`${base}?v=${v.id}`} aria-current={v.id === current ? 'page' : undefined} className={cn('rounded-full border px-4 py-1.5', v.id === current ? 'border-plum bg-plum text-petal' : 'border-mauve')}>
          {v.businessName}
        </Link>
      ))}
    </nav>
  );
}
