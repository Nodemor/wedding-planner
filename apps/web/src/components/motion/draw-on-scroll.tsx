'use client';

import { useRef } from 'react';
import { gsap, MOTION_OK, useGSAP } from '@/lib/gsap';

/** Draws every [data-draw] path inside it as it scrolls past. Plain, finished artwork without motion. */
export function DrawOnScroll({
  children,
  className,
  scrub = false,
  start = 'top 88%',
  end = 'bottom 55%',
}: {
  children: React.ReactNode;
  className?: string;
  scrub?: boolean;
  start?: string;
  end?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from(gsap.utils.toArray<SVGPathElement>('[data-draw]', ref.current), {
          drawSVG: '0%',
          duration: 1.3,
          ease: scrub ? 'none' : 'power2.inOut',
          stagger: { amount: 0.9 },
          scrollTrigger: { trigger: ref.current, start, end, ...(scrub ? { scrub: 0.6 } : { once: true }) },
        });
      });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
