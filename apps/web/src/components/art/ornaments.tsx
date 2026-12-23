import { cn } from '@/lib/utils';

// Ornaments from Sinhala decorative art, drawn as plain SVG. Paths marked data-draw are drawn
// in by <DrawOnScroll>; without it, or with reduced motion, they are simply there.

/** Betel leaf mark, used in the wordmark. Betel leaves are offered to elders at every Sinhala wedding. */
export function BetelMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-6', className)} fill="none">
      <path
        d="M12 22.2C7.6 18.6 3.4 14.6 3.4 9.7 3.4 6.2 5.9 3.9 8.7 3.9c1.6 0 2.7.8 3.3 1.9.6-1.1 1.7-1.9 3.3-1.9 2.8 0 5.3 2.3 5.3 5.8 0 4.9-4.2 8.9-8.6 12.5Z"
        fill="currentColor"
      />
      <path
        d="M12 6.4v13.8M12 10.2l-3.2-2M12 10.2l3.2-2M12 13.6l-4-2.3M12 13.6l4-2.3M12 17l-3.2-1.9M12 17l3.2-1.9"
        stroke="var(--betel-vein, #fffcfd)"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.6"
      />
    </svg>
  );
}

const VINE = [
  'M4 24C38 6 70 42 104 24s66-36 100-18 66 36 100 18 52-20 76-14',
  'M46 15c-7-9 5-17 11-9 4 6-3 10-6 6',
  'M150 12c-7-9 5-17 11-9 4 6-3 10-6 6',
  'M254 15c-7-9 5-17 11-9 4 6-3 10-6 6',
  'M96 31c7 9 19 3 14-6-3-6-10-2-7 3',
  'M200 30c7 9 19 3 14-6-3-6-10-2-7 3',
  'M304 31c7 9 19 3 14-6-3-6-10-2-7 3',
  'M20 18q7-12 17-6q-6 10-17 6Z',
  'M124 26q8 11 17 4q-7-9-17-4Z',
  'M228 18q7-12 17-6q-6 10-17 6Z',
  'M332 26q8 11 17 4q-7-9-17-4Z',
];

/** Liyawela, the vine scroll carved on temple doors and painted on ola-leaf covers. */
export function Liyawela({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 384 48" fill="none" aria-hidden="true" className={cn('h-auto w-full', className)}>
      {VINE.map((d, i) => (
        <path key={d} data-draw d={d} stroke="currentColor" strokeWidth={i === 0 ? 1.6 : 1.3} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** Half-circle petal path pointing up at angle `a` (degrees, 0 = up) on a ring around (cx, cy). */
function petal(cx: number, cy: number, inner: number, outer: number, a: number, half: number): string {
  const at = (r: number, deg: number) => {
    const t = ((deg - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`;
  };
  const mid = inner + (outer - inner) * 0.55;
  return `M${at(inner, a)}Q${at(mid, a - half)} ${at(outer, a)}Q${at(mid, a + half)} ${at(inner, a)}Z`;
}

/** Sandakada pahana, the half-moon threshold stone at the foot of temple steps. Marks the way in. */
export function Moonstone({ className }: { className?: string }) {
  const bands = [300, 262, 214, 170, 118, 66];
  const flames = Array.from({ length: 31 }, (_, i) => petal(320, 312, 264, 297, -90 + i * 6, 2.6));
  const vine = Array.from({ length: 13 }, (_, i) => {
    const t = (Math.PI * (i + 0.5)) / 13;
    const x = 320 - 192 * Math.cos(t);
    const y = 312 - 192 * Math.sin(t);
    return `M${x.toFixed(1)} ${y.toFixed(1)}m-11 0a11 11 0 1 1 11 11a7 7 0 1 1 5-12`;
  });
  const leaves = Array.from({ length: 19 }, (_, i) => petal(320, 312, 122, 166, -90 + i * 10, 4.4));
  const lotus = Array.from({ length: 11 }, (_, i) => petal(320, 312, 22, 112, -90 + i * 18, 8.5));
  return (
    <svg viewBox="0 0 640 316" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true" className={cn('h-auto w-full', className)}>
      {bands.map((r) => (
        <path key={r} data-draw d={`M${320 - r} 312A${r} ${r} 0 0 1 ${320 + r} 312`} strokeWidth="1.6" />
      ))}
      <path data-draw d="M8 312H632" strokeWidth="1.6" />
      {[...flames, ...vine, ...leaves, ...lotus].map((d) => (
        <path key={d} data-draw d={d} strokeWidth="1.1" />
      ))}
    </svg>
  );
}

export { petal };
