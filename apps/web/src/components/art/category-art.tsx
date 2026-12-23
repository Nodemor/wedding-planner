import { useId } from 'react';
import type { VendorCategory } from '@wedding/shared';
import { cn } from '@/lib/utils';
import { petal } from './ornaments';

// One drawing per category, all from the same few colours and the same line. They stand in for a
// vendor's photos until they upload some, and lead the category gallery on the home page.

const C = { line: '#f8cd80', gold: '#e4932e', deep: '#8f4a1c', white: '#fff4ea', rose: '#e7a3a0', leaf: '#6d8a5c', shade: '#43283a' };
const line = { stroke: C.line, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

const ring = (n: number, fn: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => fn(i));

/** Araliya, the five-petalled temple flower. */
function Araliya({ x, y, s = 1, r = 0 }: { x: number; y: number; s?: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {ring(5, (i) => (
        <path key={i} d="M0 0C-9 -7 -9 -22 1 -26C11 -21 9 -7 0 0Z" fill={C.white} stroke={C.deep} strokeWidth="0.8" transform={`rotate(${i * 72})`} />
      ))}
      <circle r="5" fill={C.gold} opacity="0.85" />
    </g>
  );
}

function Venue() {
  return (
    <>
      <path d="M60 330h280l18 22H42z" fill={C.deep} />
      <path d="M42 352h316v12H42z" fill={C.gold} />
      {[88, 296].map((x) => (
        <g key={x}>
          <rect x={x} y="150" width="16" height="180" fill={C.gold} />
          {ring(8, (i) => (
            <circle key={i} cx={x + 8} cy={162 + i * 22} r="7" fill={i % 2 ? C.white : C.rose} />
          ))}
        </g>
      ))}
      <path d="M68 150C90 96 140 84 200 60c60 24 110 36 132 90z" fill={C.deep} />
      <path d="M68 150C90 96 140 84 200 60c60 24 110 36 132 90z" {...line} />
      {ring(11, (i) => (
        <path key={i} d={`M${68 + i * 24} 150a12 14 0 0 0 24 0`} fill={i % 2 ? C.gold : C.line} />
      ))}
      <path d="M112 168c30 44 146 44 176 0" {...line} strokeDasharray="1 7" strokeWidth="5" stroke={C.white} />
      <path d="M200 60V38m-9 6 9-12 9 12" {...line} />
      <path d="M160 330v-62c0-22 80-22 80 0v62" {...line} fill={C.shade} />
      {ring(5, (i) => (
        <path key={i} d={petal(200, 330, 8, 52, -60 + i * 30, 12)} fill={C.rose} stroke={C.deep} />
      ))}
    </>
  );
}

function Photography() {
  return (
    <>
      <path d="M142 128l16-30h84l16 30z" fill={C.deep} />
      <rect x="66" y="126" width="268" height="186" rx="18" fill={C.deep} />
      <rect x="66" y="156" width="268" height="126" fill={C.shade} />
      <rect x="66" y="126" width="268" height="186" rx="18" {...line} />
      <circle cx="200" cy="220" r="84" fill={C.gold} />
      {ring(20, (i) => (
        <path key={i} d={petal(200, 220, 56, 84, i * 18, 6)} fill={C.line} />
      ))}
      <circle cx="200" cy="220" r="56" fill={C.shade} />
      {ring(8, (i) => (
        <path key={i} d={petal(200, 220, 14, 50, i * 45, 17)} fill="none" stroke={C.line} strokeWidth="1.4" />
      ))}
      <circle cx="200" cy="220" r="14" fill={C.gold} />
      <path d="M170 196a40 40 0 0 1 22-14" {...line} stroke={C.white} strokeWidth="4" />
      <circle cx="302" cy="142" r="7" fill={C.line} />
      <Araliya x={96} y={134} s={1.15} r={-20} />
      <Araliya x={128} y={120} s={0.8} r={30} />
    </>
  );
}

function Decor() {
  return (
    <>
      {[0, 1].map((k) => (
        <path key={k} d={k ? 'M200 330c60-20 112-6 132 30-54 12-104 4-132-30z' : 'M200 330c-60-20-112-6-132 30 54 12 104 4 132-30z'} fill={C.leaf} />
      ))}
      <path d="M200 330V372" {...line} stroke={C.leaf} strokeWidth="6" />
      {[-72, 72, -48, 48, -24, 24, 0].map((a, i) => (
        <path key={a} d={petal(200, 330, 6, 200 - Math.abs(a) * 0.5, a, 17)} fill={i < 2 ? C.deep : i < 4 ? '#c9707a' : i < 6 ? C.rose : C.white} stroke={C.line} strokeWidth="1.4" />
      ))}
      {[-34, 34, 0].map((a) => (
        <path key={a} d={petal(200, 332, 4, 104, a, 20)} fill={a ? C.white : C.line} stroke={C.deep} strokeWidth="1" />
      ))}
      {ring(7, (i) => (
        <circle key={i} cx={56 + i * 48} cy={74 + (i % 2) * 14} r="3" fill={C.line} />
      ))}
      <path d="M32 60c56 40 112 40 168 14 56 26 112 26 168-14" {...line} />
    </>
  );
}

function Car() {
  return (
    <>
      <path d="M20 316h360" {...line} />
      <path d="M112 236l28-66c4-8 10-12 20-12h84c10 0 16 4 22 12l34 66z" {...line} fill={C.shade} />
      <path d="M206 158v78" {...line} />
      <path d="M52 296c-8-30 6-58 40-60h210c44 2 58 24 56 60z" fill={C.white} />
      <path d="M52 296c-8-30 6-58 40-60h210c44 2 58 24 56 60z" {...line} />
      <path d="M58 262h296" {...line} stroke={C.gold} />
      {[116, 290].map((x) => (
        <g key={x}>
          <path d={`M${x - 46} 296a46 46 0 0 1 92 0`} fill={C.gold} />
          <circle cx={x} cy="298" r="32" fill={C.shade} stroke={C.line} strokeWidth="3" />
          {ring(10, (i) => (
            <path key={i} d={petal(x, 298, 6, 22, i * 36, 12)} fill={C.line} />
          ))}
        </g>
      ))}
      <path d="M302 236l50 26M302 236l-60 22" {...line} stroke={C.rose} strokeWidth="5" />
      <Araliya x={302} y={234} s={0.95} />
      <Araliya x={284} y={240} s={0.6} r={40} />
      <circle cx="350" cy="256" r="9" fill={C.line} />
      <path d="M52 256l-26-10m26 22l-32 2m36 12l-26 14" {...line} strokeWidth="1.5" />
    </>
  );
}

function Cake() {
  const tier = (y: number, w: number, h: number, fill: string) => {
    const x = 200 - w / 2;
    const n = Math.round(w / 24);
    return (
      <g key={y}>
        <rect x={x} y={y} width={w} height={h} rx="5" fill={fill} stroke={C.line} strokeWidth="2" />
        {ring(n, (i) => (
          <path key={i} d={`M${x + (i * w) / n} ${y + 3}a${w / n / 2} 16 0 0 0 ${w / n} 0`} fill={C.line} opacity="0.95" />
        ))}
      </g>
    );
  };
  return (
    <>
      <path d="M92 346h216l-20 14H112zM176 360h48v14h-48zM150 374h100" fill={C.gold} stroke={C.gold} strokeWidth="4" strokeLinejoin="round" />
      {tier(268, 196, 78, C.white)}
      {tier(200, 144, 68, C.rose)}
      {tier(142, 96, 58, C.white)}
      <path d="M200 142c-24-14-28-40-12-44 8-2 12 6 12 10 0-4 4-12 12-10 16 4 12 30-12 44z" fill={C.deep} stroke={C.line} strokeWidth="2" />
      <Araliya x={262} y={268} s={0.95} r={12} />
      <Araliya x={284} y={284} s={0.7} r={50} />
      <Araliya x={138} y={204} s={0.8} r={-24} />
      {ring(6, (i) => (
        <circle key={i} cx={128 + i * 24} cy="322" r="3.5" fill={C.gold} />
      ))}
    </>
  );
}

/** A kendara: the twelve-house birth chart a Nekath is read from. */
function Nekath() {
  return (
    <>
      <circle cx="200" cy="210" r="150" {...line} fill={C.shade} />
      {ring(36, (i) => (
        <path key={i} d={petal(200, 210, 136, 150, i * 10, 1.6)} fill={C.gold} />
      ))}
      <rect x="112" y="122" width="176" height="176" {...line} fill={C.deep} />
      <path d="M170.700 122v176M229.300 122v176M112 180.700h176M112 239.300h176M112 122l58.700 58.700M288 122l-58.700 58.700M112 298l58.700-58.700M288 298l-58.700-58.700" {...line} strokeWidth="1.6" />
      <rect x="170.700" y="180.700" width="58.600" height="58.600" fill={C.gold} />
      {ring(12, (i) => (
        <path key={i} d={petal(200, 210, 12, 27, i * 30, 9)} fill={C.white} />
      ))}
      <circle cx="200" cy="210" r="11" fill={C.line} />
      <path d="M200 142a14 14 0 1 0 10 24 12 12 0 0 1-10-24z" fill={C.white} />
      {[[140, 210], [260, 210], [200, 270], [152, 142], [250, 280]].map(([x, y]) => (
        <path key={`${x}`} d={`M${x} ${y! - 8}l2.400 5.600 5.600 2.400-5.600 2.400-2.400 5.600-2.400-5.600-5.600-2.400 5.600-2.400z`} fill={C.line} />
      ))}
    </>
  );
}

/** Geta beraya, the Kandyan drum. */
function Dance() {
  return (
    <>
      <path d="M96 120C150 40 250 40 304 120" {...line} strokeWidth="7" stroke={C.rose} />
      <path d="M84 176c60-44 172-44 232 0v76c-60 44-172 44-232 0z" fill={C.deep} />
      {ring(9, (i) => {
        const x = 98 + i * 25.500;
        return <path key={i} d={`M${x} 170L${x + 12.750} 260L${x + 25.500 > 316 ? 312 : x + 25.500} 170`} {...line} strokeWidth="1.8" />;
      })}
      <path d="M168 147c22-3 42-3 64 0v134c-22 3-42 3-64 0z" fill={C.gold} />
      {[172, 214, 256].map((y) => (
        <path key={y} d={`M200 ${y - 14}l12 14-12 14-12-14z`} fill={C.white} stroke={C.deep} />
      ))}
      <path d="M84 176c60-44 172-44 232 0v76c-60 44-172 44-232 0z" {...line} />
      {[84, 316].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="214" rx="17" ry="42" fill={C.white} stroke={C.line} strokeWidth="3" />
          <ellipse cx={x} cy="214" rx="7" ry="18" fill={C.shade} />
        </g>
      ))}
      <path d="M130 340c24-18 46-18 70 0s46 18 70 0" {...line} />
      {[130, 200, 270].map((x, i) => (
        <circle key={x} cx={x} cy={i === 1 ? 340 : 340} r="6" fill={C.gold} />
      ))}
    </>
  );
}

function BridalWear() {
  return (
    <>
      {ring(3, (i) => (
        <path key={i} d={`M${120 + i * 12} ${120 + i * 26}c30 66 130 66 ${160 - i * 24} 0`} {...line} strokeWidth="6" stroke={i % 2 ? C.gold : C.line} />
      ))}
      <path d={petal(200, 230, 0, 76, 180, 34)} fill={C.gold} stroke={C.line} />
      {ring(9, (i) => (
        <path key={i} d={petal(200, 256, 8, 26, i * 40, 14)} fill={C.white} />
      ))}
      <circle cx="200" cy="256" r="8" fill={C.rose} />
      {[104, 296].map((x) => (
        <g key={x}>
          <circle cx={x} cy="112" r="16" fill={C.gold} />
          <path d={`M${x - 12} 132h24l-12 30z`} fill={C.line} />
        </g>
      ))}
    </>
  );
}
function Invitations() {
  return (
    <>
      <rect x="110" y="84" width="180" height="180" rx="4" fill={C.white} />
      <rect x="122" y="96" width="156" height="156" {...line} stroke={C.gold} />
      {ring(8, (i) => (
        <path key={i} d={petal(200, 156, 6, 38, i * 45, 15)} fill={i % 2 ? C.rose : C.gold} />
      ))}
      <path d="M66 190v150h268V190l-134 92z" {...line} fill={C.deep} />
      <path d="M66 340l108-76M334 340l-108-76" {...line} />
      <circle cx="200" cy="284" r="22" fill={C.gold} stroke={C.line} strokeWidth="2" />
      <Araliya x={200} y={286} s={0.5} />
    </>
  );
}
function OtherServices() {
  return (
    <>
      <path d="M120 330h160l-14 22H134zM184 330c4-60-34-66-34-104h100c0 38-38 44-34 104z" {...line} fill={C.gold} />
      <path d="M136 226h128l-10-18H146z" {...line} fill={C.deep} />
      {[-2, -1, 0, 1, 2].map((i) => (
        <path key={i} d={petal(200 + i * 26, 210, 0, 52 - Math.abs(i) * 5, 0, 22)} fill={C.line} stroke={C.gold} />
      ))}
    </>
  );
}

const ART: Record<VendorCategory, () => React.ReactNode> = {
  venue_hotel: Venue,
  photography_video: Photography,
  planner_decor: Decor,
  wedding_car: Car,
  cake_food: Cake,
  astrologer: Nekath,
  dance_music: Dance,
  bridal_wear: BridalWear,
  invitations: Invitations,
  other_services: OtherServices,
};

/** Skies from the hero: late sun, first dusk, last light, night. */
const SKIES = [
  ['#5c3247', '#b8674a'],
  ['#43283a', '#8d5b78'],
  ['#6d3b3f', '#c98146'],
  ['#2c1b27', '#6a4258'],
] as const;

function skyFor(seed: string) {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum = (sum * 31 + seed.charCodeAt(i)) >>> 0;
  return SKIES[sum % SKIES.length]!;
}

export function CategoryArt({ category, seed = category, className }: { category: VendorCategory; seed?: string; className?: string }) {
  const id = useId();
  const Art = ART[category];
  const [top, bottom] = skyFor(seed);
  return (
    <svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={cn('block h-full w-full', className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect x="-400" y="-400" width="1200" height="1240" fill={`url(#${id})`} />
      <Art />
    </svg>
  );
}
