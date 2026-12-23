'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { formatLongDate, isIsoDate, type IsoDate } from '@/lib/dates';
import { saveDraft } from '@/lib/draft';
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from '@/lib/gsap';
import type { CardText, createInvitation } from './invitation-scene';

type Scene = ReturnType<typeof createInvitation>;

/** The invitation comes out of its envelope as you scroll, with your names on it as you type. */
export function Invitation({ today, signedIn }: { today: IsoDate; signedIn: boolean }) {
  const router = useRouter();
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [one, setOne] = useState('');
  const [two, setTwo] = useState('');
  const [date, setDate] = useState('');
  const [flat, setFlat] = useState(false);

  const text: CardText = {
    one: one.trim() || 'Your name',
    two: two.trim() || 'Their name',
    date: isIsoDate(date) ? formatLongDate(date) : 'Matara, on your date',
  };
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => scene.current?.setText(latest.current), [text.one, text.two, text.date]);

  useEffect(() => {
    const el = canvas.current;
    const section = root.current;
    if (!el || !section) return;
    let gone = false;
    let cleanup = () => {};

    const start = async () => {
      const { createInvitation } = await import('./invitation-scene');
      const family = getComputedStyle(document.documentElement).getPropertyValue('--font-abhaya').trim() || 'Georgia';
      await Promise.all([document.fonts.load(`800 80px ${family}`, 'Ab'), document.fonts.load(`700 80px ${family}`, 'සුභ මංගලම්')]).catch(() => {});
      if (gone) return;
      let s: Scene;
      try {
        s = createInvitation(el, { still: !window.matchMedia(MOTION_OK).matches, family });
      } catch {
        setFlat(true);
        return;
      }
      scene.current = s;
      s.setText(latest.current);
      const fit = () => s.resize(el.clientWidth, el.clientHeight, window.innerWidth >= 1024 ? 0.42 : 0);
      fit();
      s.setProgress(Number(section.dataset.progress ?? 0));
      const size = new ResizeObserver(fit);
      size.observe(el);
      const view = new IntersectionObserver(([entry]) => s.run(!!entry?.isIntersecting));
      view.observe(el);
      const look = (e: PointerEvent) => e.pointerType === 'mouse' && s.look((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      section.addEventListener('pointermove', look);
      cleanup = () => {
        size.disconnect();
        view.disconnect();
        section.removeEventListener('pointermove', look);
        s.dispose();
        scene.current = null;
      };
    };
    // Three.js loads only once the section is getting close.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        void start();
      },
      { rootMargin: '900px 0px' },
    );
    near.observe(section);
    return () => {
      gone = true;
      near.disconnect();
      cleanup();
    };
  }, []);

  useGSAP(
    () => {
      const onUpdate = (self: ScrollTrigger) => {
        root.current!.dataset.progress = String(self.progress);
        scene.current?.setProgress(self.progress);
      };
      const mm = gsap.matchMedia();
      mm.add(`${MOTION_OK} and (min-width: 1024px) and (min-height: 640px)`, () => {
        ScrollTrigger.create({ trigger: root.current, start: 'top top', end: '+=170%', pin: true, onUpdate });
      });
      mm.add(`${MOTION_OK} and (max-width: 1023.98px), ${MOTION_OK} and (max-height: 639.98px)`, () => {
        ScrollTrigger.create({ trigger: root.current, start: 'top 55%', end: 'top -5%', onUpdate });
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-labelledby="invite-title" className="relative overflow-hidden bg-plum-deep text-petal lg:h-svh lg:min-h-[38rem]">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_70%_at_70%_60%,#5c3247_0%,transparent_70%)]" />
      <div className="relative h-[62svh] max-h-[34rem] lg:absolute lg:inset-0 lg:h-full lg:max-h-none">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        {flat ? (
          <div className="absolute inset-0 flex items-center justify-center p-8 lg:left-[45%]">
            <div className="w-full max-w-md border-4 border-double border-brass bg-petal px-6 py-12 text-center font-display text-ink">
              <p lang="si" className="text-xl font-bold text-kumkum">
                සුභ මංගලම්
              </p>
              <p className="mt-5 text-4xl font-bold">{text.one}</p>
              <p className="text-xl text-brass">and</p>
              <p className="text-4xl font-bold">{text.two}</p>
              <p className="mt-5 text-lg">{text.date}</p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="relative mx-auto flex h-full max-w-7xl items-center px-5 pb-20 lg:pointer-events-none lg:px-8 lg:pb-0">
        <div className="w-full max-w-md lg:pointer-events-auto">
          <h2 id="invite-title" className="text-title">
            It starts with two names
          </h2>
          <p className="mt-3 text-lg text-petal/85">Write them in and we will open a plan with your name on it.</p>
          <form
            className="mt-7 space-y-4 [&_label]:text-petal"
            onSubmit={(e) => {
              e.preventDefault();
              saveDraft({ title: [one.trim(), two.trim()].filter(Boolean).join(' and '), date });
              router.push(signedIn ? '/plan' : '/signup?next=/plan');
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name">
                <Input value={one} onChange={(e) => setOne(e.target.value)} maxLength={28} autoComplete="given-name" />
              </Field>
              <Field label="Their name">
                <Input value={two} onChange={(e) => setTwo(e.target.value)} maxLength={28} autoComplete="off" />
              </Field>
            </div>
            <Field label="Wedding date">
              <Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Button type="submit" size="lg" variant="flame">
              Start our plan
            </Button>
          </form>
        </div>
      </div>
    </section>
  );
}
