'use client';

import { animate, createScope, stagger } from 'animejs';
import { useEffect, useRef } from 'react';
import { MOTION_OK } from '@/lib/gsap';

const WICKS = [-78, -52, -26, 0, 26, 52, 78];

/**
 * The brass lamp lit at the start of every Sinhala ceremony. One wick for each kind of vendor;
 * a confirmed booking lights it.
 */
export function OilLamp({ lit, className }: { lit: boolean[]; className?: string }) {
  const root = useRef<SVGSVGElement>(null);
  const key = lit.map(Number).join('');
  useEffect(() => {
    if (!root.current || !window.matchMedia(MOTION_OK).matches || !key.includes('1')) return;
    const scope = createScope({ root }).add(() => {
      animate('[data-flame]', { scale: [0, 1], opacity: [0, 1], duration: 700, delay: stagger(140), ease: 'outBack' });
      animate('[data-flicker]', {
        scaleY: [1, 1.13, 0.94, 1.07, 1],
        skewX: [0, 4, -3, 2, 0],
        duration: 1900,
        delay: stagger(230),
        loop: true,
        ease: 'inOutSine',
      });
    });
    return () => scope.revert();
  }, [key]);

  const count = lit.filter(Boolean).length;
  return (
    <svg ref={root} viewBox="0 0 260 400" role="img" aria-label={`${count} of ${lit.length} lamps lit`} className={className}>
      <defs>
        <linearGradient id="lamp-brass" x1="0" x2="1">
          <stop offset="0" stopColor="#8f5a1c" />
          <stop offset=".35" stopColor="#f2c36b" />
          <stop offset=".6" stopColor="#c98a34" />
          <stop offset="1" stopColor="#7a4813" />
        </linearGradient>
        <radialGradient id="lamp-glow">
          <stop offset="0" stopColor="#f8cd80" stopOpacity=".75" />
          <stop offset="1" stopColor="#e4932e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lamp-flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e4932e" />
          <stop offset=".55" stopColor="#f8cd80" />
          <stop offset="1" stopColor="#fffcf0" />
        </linearGradient>
      </defs>
      <ellipse cx="130" cy="112" rx="128" ry="96" fill="url(#lamp-glow)" opacity={count / lit.length} />
      <g fill="url(#lamp-brass)">
        {/* The rooster that stands on top */}
        <path d="M130 100c-9-3-15-10-15-20 0-9 5-14 9-20 1-7 5-11 10-11 4 0 7 3 7 7l6 3-6 3c0 7 3 10 5 15 8-3 11-10 11-19 7 10 6 24-3 32-5 6-11 9-18 10v14h-6z" />
        <path d="M122 114h16l4 24h-24z" />
        <path d="M34 138h192c-4 25-44 38-96 38s-92-13-96-38z" />
        <rect x="28" y="132" width="204" height="9" rx="4.500" />
        <path d="M116 174h28l-5 26h-18z" />
        <ellipse cx="130" cy="207" rx="25" ry="11" />
        <path d="M120 215h20l4 36h-28z" />
        <ellipse cx="130" cy="257" rx="31" ry="12" />
        <path d="M119 266h22l5 50h-32z" />
        <ellipse cx="130" cy="322" rx="38" ry="12" />
        <path d="M100 330h60c8 20 32 28 52 38H48c20-10 44-18 52-38z" />
        <rect x="40" y="366" width="180" height="13" rx="4" />
      </g>
      <path d="M58 152q72 24 144 0M66 372h128" fill="none" stroke="#7a4813" strokeWidth="1.500" opacity=".6" />
      {WICKS.map((dx, i) => (
        <g key={dx} transform={`translate(${130 + dx} ${dx === 0 ? 132 : 132})`}>
          <rect x="-2" y="-6" width="4" height="8" rx="1.500" fill="#4a2c18" />
          {lit[i] ? (
            <g data-flame style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
              <path data-flicker d="M0-3C-8-9-7-19 0-32 7-19 8-9 0-3z" fill="url(#lamp-flame)" style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }} />
            </g>
          ) : null}
        </g>
      ))}
    </svg>
  );
}
