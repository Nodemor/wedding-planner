import Link from 'next/link';
import { cn } from '@/lib/utils';

/** A plain data table. Scrolls sideways inside its own box on small screens. */
export function Table({ head, children, caption, narrow = false }: { head: { label: string; right?: boolean }[]; children: React.ReactNode; caption: string; narrow?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-petal">
      <table className={cn(!narrow && 'min-w-[42rem]', 'w-full text-left [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3')}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-ink-soft">
            {head.map((h) => (
              <th key={h.label} scope="col" className={cn('font-medium whitespace-nowrap', h.right && 'text-right')}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_tr:hover]:bg-veil/40">{children}</tbody>
      </table>
    </div>
  );
}

/** Links that filter a list through one query parameter. */
export function FilterTabs({ base, param, value, options }: { base: string; param: string; value?: string; options: { value?: string; label: string; count?: number }[] }) {
  return (
    <nav aria-label="Filter" className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
      {options.map((o) => (
        <Link
          key={o.label}
          href={o.value ? `${base}?${param}=${o.value}` : base}
          aria-current={o.value === value ? 'page' : undefined}
          className={cn('shrink-0 rounded-full border px-3.5 py-1.5 whitespace-nowrap', o.value === value ? 'border-plum bg-plum text-petal' : 'border-mauve hover:border-ink/50')}
        >
          {o.label}
          {o.count !== undefined ? <span className="ml-1.5 tabular-nums opacity-70">{o.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
export const rowLink = 'font-medium underline decoration-mauve underline-offset-4 hover:decoration-marigold hover:decoration-2';
