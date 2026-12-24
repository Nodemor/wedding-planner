'use client';

import { Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { gsap, MOTION_OK, SplitText, useGSAP } from '@/lib/gsap';
import { Butterfly, SPECIES } from './butterfly';
import { Flight, type Perch, type Point } from './butterfly-flight';

/** The clip, and the part of it that phones held upright get. Sizes in the clip's own pixels. */
const CLIPS = {
  wide: { video: '/media/hero/garden.mp4', still: '/media/hero/garden.webp', width: 1280, height: 720, left: 0, focus: 0.75 },
  tall: { video: '/media/hero/garden-sm.mp4', still: '/media/hero/garden-sm.webp', width: 486, height: 720, left: 560, focus: 0.35 },
};
const TALL = '(max-width: 767px) and (orientation: portrait)';

/** Where seven flowers are in the clip, every half second, so a resting butterfly moves with its flower. */
const FLOWERS = [
  [578, 200, 578, 199, 578, 199, 578, 193, 578, 185, 578, 173, 578, 163, 578, 174, 578, 184, 578, 194, 578, 201, 578, 205, 578, 200],
  [675, 125, 675, 113, 675, 101, 675, 89, 675, 77, 675, 65, 675, 53, 675, 64, 675, 76, 675, 88, 675, 100, 675, 112, 675, 122],
  [790, 62, 793, 50, 805, 38, 806, 26, 806, 14, 814, 2, 826, -10, 815, 5, 805, 20, 805, 32, 800, 44, 788, 56, 789, 63],
  [850, 120, 858, 108, 870, 96, 882, 84, 894, 71, 906, 59, 918, 47, 906, 59, 894, 71, 882, 83, 870, 95, 858, 107, 852, 117],
  [640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535, 640, 535],
  [560, 600, 560, 600, 560, 602, 560, 602, 560, 607, 560, 610, 560, 619, 560, 609, 560, 607, 560, 601, 560, 601, 560, 599, 560, 600],
  [705, 610, 705, 612, 705, 622, 705, 624, 705, 635, 705, 647, 709, 659, 707, 648, 706, 637, 706, 625, 706, 619, 706, 607, 705, 609],
];

function flowerAt(flower: number[], seconds: number): Point {
  const t = Math.min(seconds * 2, 11.99);
  const i = Math.floor(t);
  const mix = (a: number, b: number) => a + (b - a) * (t - i);
  return { x: mix(flower[i * 2]!, flower[i * 2 + 2]!), y: mix(flower[i * 2 + 1]!, flower[i * 2 + 3]!) };
}

/** Butterflies rest along the top of the headline's first line, where they hide no words. */
function letterPerches(title: HTMLElement, stage: HTMLElement): Perch[] {
  const box = stage.getBoundingClientRect();
  const size = parseFloat(getComputedStyle(title).fontSize);
  const range = document.createRange();
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const spots: Point[] = [];
  let firstLine: number | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const match of node.textContent!.matchAll(/[FNhk]/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + 1);
      const r = range.getBoundingClientRect();
      firstLine ??= r.top;
      const at = { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - size * 0.36 - 16 - box.top };
      if (Math.abs(r.top - firstLine) < size / 2 && spots.every((s) => Math.abs(s.x - at.x) > size * 1.2)) spots.push(at);
    }
  }
  return spots.map((at, i) => ({ id: `letter-${i}`, at: () => at, size: 0.85 }));
}

/**
 * The opening: a poruwa at dusk with its lamps lit, and butterflies that rest on the flowers and on
 * the headline. Hold the pointer still and one lands on it; press the picture to let another go.
 */
export function Hero() {
  const stage = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLParagraphElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const flight = useRef<Flight | null>(null);
  const [mounted, setMounted] = useState(false);
  const [moves, setMoves] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setMounted(true);
    setMoves(window.matchMedia(MOTION_OK).matches);
  }, []);

  // The clip loads after the page, and not at all for people saving data or avoiding motion.
  useEffect(() => {
    const v = video.current!;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!moves || saveData) return;
    v.src = (window.matchMedia(TALL).matches ? CLIPS.tall : CLIPS.wide).video;
  }, [moves]);

  useEffect(() => {
    if (!mounted) return;
    const el = stage.current!;
    // The headline is still sliding into place for its first moments.
    const settled = performance.now() + (moves ? 2000 : 0);
    const flowers: Perch[] = FLOWERS.map((flower, i) => ({
      id: `flower-${i}`,
      at: () => {
        const clip = window.matchMedia(TALL).matches ? CLIPS.tall : CLIPS.wide;
        const { clientWidth: w, clientHeight: h } = el;
        const scale = Math.max(w / clip.width, h / clip.height);
        const p = flowerAt(flower, video.current?.currentTime ?? 0);
        const x = (p.x - clip.left) * scale + (w - clip.width * scale) * clip.focus;
        const y = p.y * scale + (h - clip.height * scale) * 0.5;
        // On a phone some flowers are behind the intro text.
        const box = el.getBoundingClientRect();
        const text = intro.current!.getBoundingClientRect();
        const onText = x > text.left - box.left - 10 && x < text.right - box.left + 10 && y > text.top - box.top - 24 && y < text.bottom - box.top + 24;
        return x > 12 && x < w - 12 && y > 24 && y < h - 12 && !onText ? { x, y } : null;
      },
    }));
    const f = new Flight(el, [...layer.current!.querySelectorAll<HTMLElement>('[data-butterfly]')], () => [...flowers, ...(performance.now() >= settled ? letterPerches(title.current!, el) : [])], (p) => {
      const box = el.getBoundingClientRect();
      const words = copy.current!.getBoundingClientRect();
      return p.x > title.current!.getBoundingClientRect().right - box.left + 20 || p.y < words.top - box.top - 20;
    });
    flight.current = f;
    let alive = true;
    void document.fonts.ready.then(() => {
      if (!alive) return;
      if (moves) f.begin(window.innerWidth < 768 ? 6 : 10);
      else f.still(5);
    });
    return () => {
      alive = false;
      f.stop();
    };
  }, [mounted, moves]);

  // Everything rests while the hero is off screen or paused.
  useEffect(() => {
    if (!moves) return;
    const run = (on: boolean) => {
      if (on) {
        flight.current?.start();
        void video.current?.play().catch(() => {});
      } else {
        flight.current?.stop();
        video.current?.pause();
      }
    };
    const watch = new IntersectionObserver(([entry]) => run(!!entry?.isIntersecting && !paused));
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, [moves, paused]);

  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        // The one entrance on this page: the headline rises into the dusk, line by line.
        const split = SplitText.create(title.current, {
          type: 'lines',
          mask: 'lines',
          autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.1, ease: 'power4.out', stagger: 0.09, delay: 0.1 }),
        });
        gsap.from('[data-hero-after]', { autoAlpha: 0, y: 18, duration: 0.8, delay: 0.7, ease: 'power2.out' });
        return () => split.revert();
      });
    },
    { scope: stage },
  );

  const spot = (e: React.PointerEvent | React.MouseEvent) => {
    const box = stage.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, onControl: !!(e.target as Element).closest('a,button') };
  };

  return (
    <>
      <section
        ref={stage}
        aria-label="Welcome"
        className="relative isolate flex h-svh min-h-[34rem] flex-col justify-end overflow-hidden bg-plum-deep"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return;
          const { x, y, onControl } = spot(e);
          flight.current?.pointerAt(x, y, !onControl);
        }}
        onPointerLeave={() => flight.current?.pointerGone()}
        onClick={(e) => {
          const { x, y, onControl } = spot(e);
          if (!onControl && moves && !paused) flight.current?.release(x, y);
        }}
      >
        <picture>
          <source media={TALL} srcSet={CLIPS.tall.still} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={CLIPS.wide.still}
            alt="A poruwa hung with roses and orchids in a palm garden at dusk, its candles lit"
            fetchPriority="high"
            className="absolute inset-0 -z-10 h-full w-full object-cover object-[75%_50%] max-md:portrait:object-[35%_50%]"
          />
        </picture>
        <video
          ref={video}
          muted
          loop
          playsInline
          autoPlay
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          className={`absolute inset-0 -z-10 h-full w-full object-cover object-[75%_50%] transition-opacity duration-700 max-md:portrait:object-[35%_50%] ${playing ? 'opacity-100' : 'opacity-0'}`}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-plum-deep/90 via-plum-deep/40 via-50% to-transparent to-80% lg:bg-[radial-gradient(95%_120%_at_0%_85%,rgb(35_20_30/.88)_0%,rgb(35_20_30/.62)_38%,transparent_72%)]"
        />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-28 bg-linear-to-t from-plum-deep/85 to-transparent" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-32 bg-linear-to-b from-plum-deep/60 to-transparent" />

        <div ref={copy} className="mx-auto w-full max-w-7xl px-5 pb-20 lg:px-8 lg:pb-24">
          <h1 ref={title} className="text-display w-fit max-w-[15ch] text-petal">
            From Nekath to homecoming, your whole wedding in one plan.
          </h1>
          <div data-hero-after className="mt-6 flex max-w-2xl flex-col gap-5">
            <p ref={intro} className="max-w-md text-lg text-petal">Venues, photographers, cars, cakes and dancers in Matara, booked by the date they are free.</p>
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

        <div ref={layer} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {mounted ? Array.from({ length: 14 }, (_, i) => <Butterfly key={i} species={SPECIES[i % SPECIES.length]!} />) : null}
        </div>

        {/* On the left: the chat button sits in the other corner. */}
        {moves ? (
          <div className="absolute inset-x-0 bottom-0">
            <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 pb-5 text-sm text-petal/90 lg:px-8">
              <button
                type="button"
                onClick={() => setPaused(!paused)}
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-petal/40 bg-plum-deep/40 hover:bg-plum-deep/70"
              >
                {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                <span className="sr-only">{paused ? 'Play the animation' : 'Pause the animation'}</span>
              </button>
              <p className="pointer-events-none hidden pointer-fine:block">Hold still and one may land on you. Click to let another go.</p>
              <p className="pointer-events-none max-w-32 leading-snug pointer-fine:hidden">Tap the garden to let one go.</p>
            </div>
          </div>
        ) : null}
      </section>
      <div id="hero-end" />
    </>
  );
}
