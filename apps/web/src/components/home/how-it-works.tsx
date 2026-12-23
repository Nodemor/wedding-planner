'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useRef, useState } from 'react';
import { Status, BOOKING_STATUS } from '@/components/ui/status';
import { gsap, MOTION_OK, useGSAP } from '@/lib/gsap';
import { cn } from '@/lib/utils';

const RAIL =
  'M40 0C64 40 16 80 40 120S64 200 40 240 16 320 40 360 64 440 40 480 16 560 40 600 64 680 40 720 16 800 40 840 64 920 40 960';
const CURLS = Array.from({ length: 8 }, (_, i) => {
  const y = 60 + i * 120;
  return i % 2 ? `M28 ${y}c-16 4-24-10-14-17 8-5 14 4 7 8` : `M52 ${y}c16 4 24-10 14-17-8-5-14 4-7 8`;
});

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="relative pl-20 sm:pl-28">
      <span
        data-lamp
        className="absolute top-0 left-0 flex size-12 items-center justify-center rounded-full bg-plum font-display text-2xl leading-none font-bold text-flame ring-8 ring-dusk sm:left-2"
      >
        {n}
      </span>
      <h3 className="text-heading pt-2">{title}</h3>
      <div className="mt-1.5 max-w-xl text-[1.06rem] text-ink-soft">{children}</div>
    </li>
  );
}

/** The booking flow. The vine grows down the page as you read; the third step can go either way. */
export function HowItWorks() {
  const root = useRef<HTMLElement>(null);
  const [says, setSays] = useState<'yes' | 'no'>('yes');

  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        const scrub = { trigger: '[data-rail]', start: 'top 70%', end: 'bottom 60%', scrub: 0.5 };
        gsap.from('[data-vine]', { drawSVG: '0%', ease: 'none', scrollTrigger: scrub });
        gsap.from('[data-curl]', { drawSVG: '0%', ease: 'none', stagger: 0.1, duration: 0.15, scrollTrigger: scrub });
        for (const lamp of gsap.utils.toArray<HTMLElement>('[data-lamp]', root.current)) {
          gsap.from(lamp, { backgroundColor: '#c9b3c2', color: '#f6f1f4', scale: 0.8, duration: 0.5, ease: 'back.out(2)', scrollTrigger: { trigger: lamp, start: 'top 68%', toggleActions: 'play none none reverse' } });
        }
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="how" aria-labelledby="how-title" className="mx-auto grid max-w-7xl gap-12 px-5 py-24 lg:grid-cols-[0.8fr_1fr] lg:gap-20 lg:px-8 lg:py-32">
      <div className="lg:sticky lg:top-32 lg:self-start">
        <h2 id="how-title" className="text-title max-w-[13ch]">
          A date is only yours once the vendor says yes
        </h2>
        <p className="mt-4 max-w-md text-lg text-ink-soft">
          So every request has a clock on it, and an agent who already knows the next name on the list.
        </p>
      </div>
      <div data-rail className="relative">
        <svg viewBox="0 0 80 960" preserveAspectRatio="xMidYMin slice" fill="none" aria-hidden="true" className="absolute top-2 -left-4 h-full w-20 text-brass/70 sm:-left-2">
          <path data-vine d={RAIL} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          {CURLS.map((d) => (
            <path key={d} data-curl d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          ))}
        </svg>
        <ol className="space-y-14">
          <Step n={1} title="Pick your date and your vendors">
            Search by date and you only see halls, cars and teams with that day open. Request as many as you need.
          </Step>
          <Step n={2} title="Your agent takes it from there">
            One person looks after your wedding, checks each request and sends it on. The date is held for you while they do.
          </Step>
          <Step n={3} title="The vendor answers within 24 hours">
            <div role="group" aria-label="See what happens when the vendor says" className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ['yes', 'They say yes'],
                  ['no', 'They say no'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={says === value}
                  onClick={() => setSays(value)}
                  className={cn('rounded-full border px-4 py-1.5 font-medium text-ink', says === value ? 'border-plum bg-plum text-petal' : 'border-mauve hover:border-ink/50')}
                >
                  {label}
                </button>
              ))}
            </div>
            <div aria-live="polite" className="mt-4 min-h-32">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={says}
                  initial={{ opacity: 0, x: says === 'yes' ? -14 : 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                >
                  <Status entry={says === 'yes' ? BOOKING_STATUS.accepted : BOOKING_STATUS.declined} />
                  <p className="mt-2">
                    {says === 'yes'
                      ? 'The date locks. Nobody else can book that hall or car while you arrange the advance.'
                      : 'Your agent swaps in a similar vendor who is free that day, and you see the new price before you pay anything. The same happens if nobody answers in time.'}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </Step>
          <Step n={4} title="Pay the advance, and it is confirmed">
            You see the advance and the vendor’s cancellation policy before you pay anything. Your plan keeps a copy of both.
          </Step>
        </ol>
      </div>
    </section>
  );
}
