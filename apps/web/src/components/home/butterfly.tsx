import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * Four butterflies that live in the south of Sri Lanka. The birdwing is the national butterfly.
 * Each is two wings hinged on the body, so the flight code can fold them in 3D.
 */
export const SPECIES = ['birdwing', 'mormon', 'nymph', 'jezebel'] as const;
export type Species = (typeof SPECIES)[number];

const FORE = 'M0 45C6 26 24 7 47 3c8-1 11 5 9 14-4 17-19 31-38 35C9 54 2 52 0 49Z';
const HIND = 'M0 49c12 3 30 2 41 8 9 6 8 19-1 27-8 7-18 6-25-4C8 70 3 61 0 53Z';
const FORE_VEINS = 'M0 47 50 6M0 47 55 14M0 47 50 27M0 48 40 40M0 48 27 48';
const HIND_VEINS = 'M0 50 42 61M0 50 44 72M0 51 36 84M0 52 24 87';

const LOOK: Record<Species, { fore: string; hind: string; vein: string; edge: string }> = {
  birdwing: { fore: '#1c1216', hind: '#f2b32c', vein: '#6d5a52', edge: '#1c1216' },
  mormon: { fore: '#16131f', hind: '#7fb0e6', vein: '#4a5c86', edge: '#16131f' },
  nymph: { fore: '#fbf6f2', hind: '#fbf6f2', vein: '#3b2c36', edge: '#3b2c36' },
  jezebel: { fore: '#fff5e4', hind: '#f0793a', vein: '#2c1b27', edge: '#2c1b27' },
};

function Wing({ species }: { species: Species }) {
  const c = LOOK[species];
  const id = useId();
  const dark = species === 'birdwing' || species === 'mormon';
  return (
    <svg viewBox="0 0 60 92" className="block h-full w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0.5" x2="1" y2="0.2">
          <stop offset="0" stopColor={dark ? '#3a2a30' : c.fore} />
          <stop offset="1" stopColor={c.fore} />
        </linearGradient>
        <clipPath id={`${id}h`}>
          <path d={HIND} />
        </clipPath>
      </defs>
      <path d={HIND} fill={c.hind} />
      <g clipPath={`url(#${id}h)`}>
        <path d={HIND} fill="none" stroke={c.edge} strokeWidth={species === 'nymph' ? 3 : 9} strokeDasharray={species === 'birdwing' ? '7 2.5' : undefined} />
        {species === 'mormon' ? <path d="M0 47h34L0 66Z" fill={c.edge} /> : null}
        <path d={HIND_VEINS} stroke={c.vein} strokeWidth="1.1" fill="none" />
        {species === 'mormon' || species === 'nymph' ? (
          <g fill={c.edge}>
            {[[35, 63], [35, 72], [29, 79], [20, 78]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" />
            ))}
          </g>
        ) : null}
      </g>
      <path d={FORE} fill={`url(#${id})`} />
      <path d={FORE_VEINS} stroke={c.vein} strokeWidth="1.1" fill="none" opacity={dark ? 0.75 : 1} />
      {species === 'mormon' ? <path d="M14 47C28 40 40 32 49 19c-1 14-14 25-31 30Z" fill="#7fb0e6" opacity="0.75" /> : null}
      {species === 'nymph' ? (
        <g fill={c.edge}>
          {[[49, 11], [48, 20], [41, 29], [32, 37], [30, 21]].map(([x, y]) => (
            <circle key={y} cx={x} cy={y} r="2" />
          ))}
        </g>
      ) : null}
      <path d={FORE} fill="none" stroke={c.edge} strokeWidth={species === 'jezebel' ? 2.4 : 1.4} />
    </svg>
  );
}

/** Two wings and the body, centred on a point, head up. */
function Shape({ species }: { species: Species }) {
  return (
    <>
      <div data-wing="right" className="absolute -top-7 left-0 h-14 w-9 origin-left">
        <Wing species={species} />
      </div>
      <div data-wing="left" className="absolute -top-7 left-0 h-14 w-9 origin-left">
        <Wing species={species} />
      </div>
      <svg viewBox="0 0 16 56" className="absolute -top-7 -left-2 h-14 w-4 overflow-visible" aria-hidden="true">
        <path d="M8 20C7 12 4 8 1 5M8 20c1-8 4-12 7-15" fill="none" stroke="#23141e" strokeWidth="0.8" strokeLinecap="round" />
        <ellipse cx="8" cy="36" rx="2" ry="14" fill="#23141e" />
        <circle cx="8" cy="21" r="2.4" fill="#23141e" />
      </svg>
    </>
  );
}

/** One that sits still, for use in the interface. CSS folds its wings; `flapping` makes it flutter. */
export function RestingButterfly({ species, flapping = false, className }: { species: Species; flapping?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" data-flapping={flapping || undefined} className={cn('resting-butterfly relative block size-0', className)}>
      <span className="absolute block size-0 transform-3d">
        <Shape species={species} />
      </span>
    </span>
  );
}

/** Drawn with its head up. The flight code moves the outer, middle and wing elements. */
export function Butterfly({ species }: { species: Species }) {
  return (
    <div data-butterfly className="absolute top-0 left-0 size-0 opacity-0 will-change-transform">
      <div data-tilt className="absolute size-0 transform-3d">
        <Shape species={species} />
      </div>
    </div>
  );
}
