'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { gsap, MOTION_OK, ScrollTrigger, SplitText, useGSAP } from '@/lib/gsap';

const SETS = {
  lg: { count: 61, sun: [0.93, 0.58] },
  sm: { count: 40, sun: [0.5, 0.6] },
} as const;
const frameUrl = (set: keyof typeof SETS, i: number) => `/media/hero/${set}/f${String(i + 1).padStart(3, '0')}.webp`;

/** Loads a few frames spread across the walk first, then fills the gaps, so scrubbing works early. */
function loadOrder(count: number): number[] {
  const seen = new Set<number>([0]);
  for (const step of [12, 6, 3, 1]) for (let i = 0; i < count; i += step) seen.add(i);
  return [...seen];
}

/**
 * The opening: scrolling walks the camera up to the poruwa at sunset, then the sun opens
 * into the same evening with its lamps lit. `children` scroll in over that second picture.
 */
export function Hero({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dusk = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        const el = canvas.current!;
        const ctx = el.getContext('2d')!;
        const set = window.innerWidth < 768 && window.innerHeight > window.innerWidth ? 'sm' : 'lg';
        const { count, sun } = SETS[set];
        const frames: HTMLImageElement[] = [];
        const state = { frame: 0 };
        let alive = true;

        const nearest = (want: number) => {
          for (let d = 0; d < count; d++) {
            if (frames[want - d]) return frames[want - d];
            if (frames[want + d]) return frames[want + d];
          }
          return undefined;
        };
        const draw = () => {
          const img = nearest(Math.round(state.frame));
          if (!img) return;
          const scale = Math.max(el.width / img.naturalWidth, el.height / img.naturalHeight);
          const w = img.naturalWidth * scale;
          const h = img.naturalHeight * scale;
          ctx.drawImage(img, (el.width - w) / 2, (el.height - h) / 2, w, h);
        };
        const resize = () => {
          const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
          const { clientWidth: cw, clientHeight: ch } = el;
          el.width = cw * ratio;
          el.height = ch * ratio;
          // Where the sun sits on screen once the frame has been cropped to fill it.
          const [iw, ih] = set === 'lg' ? [1600, 902] : [720, 720];
          const scale = Math.max(cw / iw, ch / ih);
          const x = (cw - iw * scale) / 2 + sun[0] * iw * scale;
          const y = (ch - ih * scale) / 2 + sun[1] * ih * scale;
          dusk.current?.style.setProperty('--sun', `${Math.min(x, cw * 0.96)}px ${y}px`);
          draw();
        };

        const load = async () => {
          const order = loadOrder(count);
          const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
          const queue = saveData ? order.slice(0, 11) : order;
          const worker = async () => {
            for (let i = queue.shift(); i !== undefined && alive; i = queue.shift()) {
              const img = new window.Image();
              img.src = frameUrl(set, i);
              try {
                await img.decode();
              } catch {
                continue;
              }
              frames[i] = img;
              if (Math.abs(i - state.frame) < 12) draw();
            }
          };
          await Promise.all(Array.from({ length: 5 }, worker));
        };

        resize();
        void load();
        const watch = new ResizeObserver(resize);
        watch.observe(el);

        gsap
          .timeline({ scrollTrigger: { trigger: track.current, start: 'top top', end: 'bottom bottom', scrub: 0.5 }, defaults: { ease: 'none' } })
          .to(state, { frame: count - 1, duration: 0.72, onUpdate: draw }, 0)
          .to('[data-hero-copy]', { yPercent: -35, autoAlpha: 0, duration: 0.16, ease: 'power1.in' }, 0.07)
          .fromTo('[data-hero-second]', { y: 50, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.1 }, 0.32)
          .to('[data-hero-second]', { y: -50, autoAlpha: 0, duration: 0.1 }, 0.56)
          .to('[data-scrim]', { autoAlpha: 0, duration: 0.1 }, 0.56)
          .fromTo(
            dusk.current,
            { '--open': '0%', visibility: 'hidden' },
            { '--open': '150%', visibility: 'visible', duration: 0.34, ease: 'power2.in' },
            0.64,
          )
          .fromTo('[data-dusk-photo]', { scale: 1.25 }, { scale: 1, duration: 0.36, ease: 'power1.out' }, 0.64);

        // The one entrance on this page: the headline rises into the dusk, line by line.
        const split = SplitText.create('[data-hero-title]', {
          type: 'lines',
          mask: 'lines',
          autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.1, ease: 'power4.out', stagger: 0.09, delay: 0.1 }),
        });
        gsap.from('[data-hero-after]', { autoAlpha: 0, y: 18, duration: 0.8, delay: 0.7, ease: 'power2.out' });

        const refresh = () => ScrollTrigger.refresh();
        window.addEventListener('load', refresh);
        return () => {
          alive = false;
          watch.disconnect();
          split.revert();
          window.removeEventListener('load', refresh);
        };
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="relative">
      <div className="sticky top-0 h-svh overflow-hidden bg-plum-deep motion-reduce:relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <picture>
          <source media="(max-width: 767px) and (orientation: portrait)" srcSet={frameUrl('sm', 0)} />
          <img
            src={frameUrl('lg', 0)}
            alt="A poruwa hung with white orchids and jasmine garlands on a beach near Matara at sunset"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <div
          data-scrim
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-plum-deep/85 via-plum-deep/35 to-transparent to-75% lg:bg-[radial-gradient(75%_95%_at_12%_100%,rgb(35_20_30/.92)_0%,rgb(35_20_30/.6)_45%,transparent_100%)]"
        />

        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-5 pb-10 lg:px-8 lg:pb-14">
          <div data-hero-copy>
            <h1 data-hero-title className="text-display max-w-[15ch] text-petal">
              From Nekath to homecoming, your whole wedding in one plan.
            </h1>
            <div data-hero-after className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-5">
              <p className="max-w-md text-lg text-petal/90">
                Venues, photographers, cars, cakes and dancers in Matara, booked by the date they are free.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" variant="flame">
                  <a href="#date">Check your date</a>
                </Button>
                <Button asChild size="lg" variant="glass">
                  <Link href="/vendors">See all vendors</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
        <p
          data-hero-second
          aria-hidden="true"
          className="text-title invisible absolute bottom-14 left-0 mx-5 max-w-[17ch] text-petal lg:left-[max(2rem,calc(50vw-38rem))] lg:mx-0"
        >
          Start with the date. Vendors show the days they are really free.
        </p>

        <div
          ref={dusk}
          aria-hidden="true"
          className="invisible absolute inset-0 overflow-hidden [clip-path:circle(var(--open,0%)_at_var(--sun,50%_60%))]"
        >
          <div data-dusk-photo className="absolute inset-0">
            <Image src="/media/dusk.webp" alt="" fill sizes="100vw" loading="eager" className="object-cover object-[45%_50%]" />
          </div>
        </div>
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-36 bg-linear-to-b from-plum-deep/65 to-transparent" />
      </div>
      <div ref={track} aria-hidden="true" className="-mt-[100svh] h-[330svh] motion-reduce:hidden" />
      <div id="hero-end" />
      <div className="relative motion-reduce:bg-[url(/media/dusk.webp)] motion-reduce:bg-cover motion-reduce:bg-center">{children}</div>
    </div>
  );
}
