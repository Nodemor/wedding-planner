'use client';

import { createScope, createTimeline, animate, onScroll, splitText, stagger } from 'animejs';
import { Pause, Play } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MOTION_OK } from '@/lib/gsap';
import type { Araliya } from './araliya-scene';
import { Butterfly, SPECIES } from './butterfly';
import { Flight, type Perch, type Point } from './butterfly-flight';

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
 * The opening: an aisle at dusk, with an araliya branch across it that opens its flowers to the pointer
 * and gives butterflies somewhere to rest. `children` is the calendar. It comes up over the same picture,
 * so scrolling to it is one walk down the aisle.
 */
export function Hero({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const flight = useRef<Flight | null>(null);
  const branch = useRef<Araliya | null>(null);
  const progress = useRef(0);
  const running = useRef({ page: false, hero: false });
  const [mounted, setMounted] = useState(false);
  const [moves, setMoves] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setMounted(true);
    setMoves(window.matchMedia(MOTION_OK).matches);
  }, []);

  // The branch, then the butterflies, which come out of its first flowers.
  useEffect(() => {
    if (!mounted) return;
    const el = stage.current!;
    const view = canvas.current!;
    let gone = false;
    let timer = 0;
    let size: ResizeObserver | null = null;

    // The flowers stay with the picture while the headline scrolls away from it.
    const flowers = (): Perch[] =>
      (branch.current?.perches ?? []).map(({ id, at }) => ({
        id,
        at: () => {
          const p = at();
          if (!p) return null;
          const from = view.getBoundingClientRect();
          const to = el.getBoundingClientRect();
          return { x: p.x, y: p.y + from.top - to.top };
        },
      }));
    const f = new Flight(el, [...layer.current!.querySelectorAll<HTMLElement>('[data-butterfly]')], () => [...flowers(), ...letterPerches(title.current!, el)], (p) => {
      const box = el.getBoundingClientRect();
      return p.x > title.current!.getBoundingClientRect().right - box.left + 20 || p.y < copy.current!.getBoundingClientRect().top - box.top - 20;
    });

    const start = async () => {
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      try {
        if (saveData) throw new Error('Saving data');
        // The headline finishes moving first: building the branch takes a moment.
        const [{ createAraliya }] = await Promise.all([import('./araliya-scene'), new Promise((done) => setTimeout(done, moves ? 1500 : 0))]);
        if (gone) return;
        const b = createAraliya(view, { still: !moves, small: window.innerWidth < 768 });
        await b.ready;
        if (gone) return b.dispose();
        branch.current = b;
        const fit = () => b.resize(view.clientWidth, view.clientHeight, title.current!.getBoundingClientRect().top - el.getBoundingClientRect().top);
        size = new ResizeObserver(fit);
        size.observe(view);
        fit();
        b.setProgress(progress.current);
        b.run(running.current.page);
      } catch {
        // Without WebGL the photo stands on its own, and butterflies use the headline.
      }
      await document.fonts.ready;
      if (gone) return;
      timer = window.setTimeout(
        () => {
          flight.current = f;
          if (moves) f.begin(window.innerWidth < 768 ? 5 : 9);
          else f.still(4);
          if (running.current.hero) f.start();
        },
        moves && branch.current ? 3600 : 0,
      );
    };
    void start();
    return () => {
      gone = true;
      clearTimeout(timer);
      size?.disconnect();
      f.stop();
      flight.current = null;
      branch.current?.dispose();
      branch.current = null;
    };
  }, [mounted, moves]);

  // Everything rests while it is off screen or paused.
  useEffect(() => {
    if (!moves) return;
    const watch = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const on = isIntersecting && !paused;
        if (target === root.current) {
          running.current.page = on;
          branch.current?.run(on);
        } else {
          running.current.hero = on;
          if (on) flight.current?.start();
          else flight.current?.stop();
        }
      }
    });
    watch.observe(root.current!);
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, [moves, paused]);

  useEffect(() => {
    if (!moves) return;
    const scope = createScope({ root }).add(() => {
      // The headline rises into the dusk, line by line.
      splitText(title.current!, { lines: { wrap: 'clip' }, accessible: false }).addEffect((split) => {
        animate(split.lines, { y: ['110%', '0%'], duration: 1100, delay: stagger(90), ease: 'outQuart', onComplete: () => split.revert() });
      });
      animate('[data-hero-after]', { opacity: [0, 1], y: [18, 0], duration: 800, delay: 700, ease: 'outQuad' });

      // The walk to the calendar. It is finished where "Check your date" stops.
      createTimeline({
        defaults: { ease: 'linear', duration: 1000 },
        autoplay: onScroll({ target: '[data-desk]', enter: 'bottom top', leave: 'top top', sync: 0.6 }),
        onUpdate: (self) => {
          progress.current = self.progress;
          branch.current?.setProgress(self.progress);
        },
      })
        .add('[data-photo]', { scale: [1, 1.2], ease: 'inOutSine' }, 0)
        .add('[data-shade]', { opacity: [1, 0] }, 0)
        .add('[data-veil]', { opacity: [0, 1] }, 0)
        .add('[data-hero-copy]', { opacity: [1, 0], y: [0, -70], duration: 520 }, 0)
        .add('[data-hero-hint]', { opacity: [1, 0], duration: 260 }, 0)
        .add('[data-desk-card]', { rotateX: [48, 0], scale: [0.84, 1], opacity: [0, 1], ease: 'outQuad', duration: 760 }, 240);
    });
    return () => {
      scope.revert();
    };
  }, [moves]);

  const spot = (e: React.PointerEvent | React.MouseEvent, box: DOMRect) => ({ x: e.clientX - box.left, y: e.clientY - box.top });
  const onControl = (e: React.SyntheticEvent) => !!(e.target as Element).closest('a,button');

  return (
    <div
      ref={root}
      className="relative isolate bg-plum-deep"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const onPicture = spot(e, canvas.current!.getBoundingClientRect());
        branch.current?.pointerAt(onPicture.x, onPicture.y);
        const inHero = spot(e, stage.current!.getBoundingClientRect());
        flight.current?.pointerAt(inHero.x, inHero.y, stage.current!.contains(e.target as Node) && !onControl(e));
      }}
      onPointerLeave={() => {
        branch.current?.pointerGone();
        flight.current?.pointerGone();
      }}
    >
      {/* One picture behind the headline and the calendar. It stays put while they pass over it. */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="sticky top-0 h-lvh overflow-hidden">
          <div data-photo className="absolute inset-0 origin-[58%_52%]">
            <Image
              src="/media/hero/aisle.webp"
              alt="An aisle lit by candles at dusk, leading to a poruwa draped in cream cloth and white flowers"
              fill
              preload
              sizes="(orientation: portrait) 180vh, 100vw"
              className="object-cover object-[62%_50%] max-md:portrait:object-[56%_50%]"
            />
          </div>
          <div data-shade className="absolute inset-0">
            <div className="absolute inset-0 bg-linear-to-t from-plum-deep/95 via-plum-deep/55 via-55% to-transparent to-85% lg:bg-[radial-gradient(95%_120%_at_0%_85%,rgb(35_20_30/.92)_0%,rgb(35_20_30/.7)_38%,transparent_74%)]" />
          </div>
          <div data-veil className="absolute inset-0 bg-plum-deep/45 opacity-0" />
          <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-plum-deep/60 to-transparent" />
          <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        </div>
      </div>

      <section
        ref={stage}
        aria-label="Welcome"
        className="relative flex h-svh min-h-[34rem] flex-col justify-end overflow-hidden"
        onClick={(e) => {
          if (onControl(e) || !moves || paused) return;
          const onPicture = spot(e, canvas.current!.getBoundingClientRect());
          branch.current?.tap(onPicture.x, onPicture.y);
          const inHero = spot(e, stage.current!.getBoundingClientRect());
          flight.current?.release(inHero.x, inHero.y);
        }}
      >
        <div ref={copy} data-hero-copy className="mx-auto w-full max-w-7xl px-5 pb-20 lg:px-8 lg:pb-24">
          <h1 ref={title} className="text-display w-fit max-w-[15ch] text-petal">
            From Nekath to homecoming, your whole wedding in one plan.
          </h1>
          <div data-hero-after className="mt-6 flex max-w-2xl flex-col gap-5">
            <p className="max-w-md text-lg text-petal">Venues, photographers, cars, cakes and dancers in Matara, booked by the date they are free.</p>
            <div className="flex flex-wrap gap-2 sm:gap-3">
              <Button asChild size="lg" variant="flame" className="max-sm:px-4.5">
                <a href="#date">Check your date</a>
              </Button>
              <Button asChild size="lg" variant="glass" className="max-sm:px-4.5">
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
          <div data-hero-hint className="absolute inset-x-0 bottom-0">
            <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 pb-5 text-sm text-petal/90 lg:px-8">
              <button
                type="button"
                onClick={() => setPaused(!paused)}
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-petal/40 bg-plum-deep/40 hover:bg-plum-deep/70"
              >
                {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                <span className="sr-only">{paused ? 'Play the animation' : 'Pause the animation'}</span>
              </button>
              <p className="pointer-events-none hidden pointer-fine:block">Brush the araliya and it opens. Click to shake some petals loose.</p>
              <p className="pointer-events-none max-w-28 leading-snug pointer-fine:hidden">Tap the araliya to shake it.</p>
            </div>
          </div>
        ) : null}
      </section>
      <div id="hero-end" />
      <div data-desk className="perspective-[1400px]">
        {children}
      </div>
    </div>
  );
}
