'use client';

import { useState } from 'react';
import { formatMonth } from '@/lib/dates';
import { plural } from '@/lib/format';

const parse = (m: string) => {
  const [year = 0, month = 1] = m.split('-').map(Number);
  return { year, month: month - 1 };
};
const short = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

/** Weddings per month for the next year. One series, so no legend; the busiest month is labelled. */
export function MonthsChart({ rows }: { rows: { month: string; weddings: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(1, ...rows.map((r) => r.weddings));
  const step = Math.max(1, Math.ceil(top / 4));
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const busiest = rows.findIndex((r) => r.weddings === top);
  const total = rows.reduce((s, r) => s + r.weddings, 0);
  const tip = at === null ? null : rows[at]!;

  return (
    <figure>
      <figcaption>
        <h2 className="text-heading">Weddings by month</h2>
        <p className="text-ink-soft">{plural(total, 'wedding', 'weddings')} in the next twelve months</p>
      </figcaption>
      <div className="relative mt-6 pl-7" onPointerLeave={() => setAt(null)}>
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-48">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `calc(${(t / max) * 100}% - 0.6rem)`, height: '1.2rem' }}>
              <span className="w-5 text-right text-sm text-ink-soft tabular-nums">{t}</span>
              <span className={t === 0 ? 'h-px flex-1 bg-mauve' : 'h-px flex-1 bg-line/70'} />
            </div>
          ))}
        </div>
        <div className="relative grid h-48" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
          {rows.map((r, i) => (
            <button
              key={r.month}
              type="button"
              aria-label={`${formatMonth(parse(r.month))}: ${plural(r.weddings, 'wedding', 'weddings')}`}
              onPointerEnter={() => setAt(i)}
              onFocus={() => setAt(i)}
              onBlur={() => setAt(null)}
              className="relative flex cursor-default items-end justify-center rounded-sm"
            >
              <span className="w-[min(1.4rem,62%)] rounded-t-[4px] bg-plum transition-colors" style={{ height: `${(r.weddings / max) * 100}%`, background: at === i ? 'var(--marigold)' : undefined }} />
              {i === busiest && at === null && r.weddings > 0 ? (
                <span className="absolute text-sm font-medium" style={{ bottom: `calc(${(r.weddings / max) * 100}% + 2px)` }}>
                  {r.weddings}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {tip && at !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-plum-deep px-3 py-1.5 text-center text-sm whitespace-nowrap text-petal"
            style={{ left: `calc(1.75rem + (100% - 1.75rem) * ${(at + 0.5) / rows.length})`, bottom: `calc(100% - 12rem + ${(tip.weddings / max) * 12}rem + 6px)` }}
          >
            <span className="block font-semibold">{plural(tip.weddings, 'wedding', 'weddings')}</span>
            {formatMonth(parse(tip.month))}
          </div>
        ) : null}
        <div aria-hidden="true" className="mt-1.5 grid text-center text-sm text-ink-soft" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
          {rows.map((r, i) => (
            <span key={r.month} className={i % 2 ? 'max-sm:invisible' : undefined}>
              {short.format(new Date(`${r.month}-01T00:00:00Z`))}
            </span>
          ))}
        </div>
      </div>
      <details className="mt-3">
        <summary className="text-ink-soft">Show as a table</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead>
            <tr className="border-b border-line">
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Weddings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-b border-line/60">
                <td className="py-1">{formatMonth(parse(r.month))}</td>
                <td className="py-1 text-right tabular-nums">{r.weddings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
