'use client';

import Lenis from 'lenis';
import { useEffect } from 'react';
import { gsap, MOTION_OK, ScrollTrigger } from '@/lib/gsap';

/** Eased wheel scrolling on the public pages, in step with ScrollTrigger. Touch stays native. */
export function SmoothScroll() {
  useEffect(() => {
    if (!window.matchMedia(MOTION_OK).matches) return;
    const lenis = new Lenis({ lerp: 0.12, anchors: { offset: -88 } });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
  return null;
}
