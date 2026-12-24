'use client';

import { ArrowUp, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SiteMeta } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { RestingButterfly } from '@/components/home/butterfly';
import { formatLKR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useChat, type ChatLine } from './use-chat';

const STARTERS = ['Who is free on 14 February?', 'Photographers in Matara', 'Wedding cars under 50,000', 'How does booking work?'];

function Answer({ line, thinking, onNavigate }: { line: ChatLine; thinking: boolean; onNavigate: () => void }) {
  return (
    <div className="space-y-3">
      {line.text ? <p className={cn('max-w-[92%] whitespace-pre-line', line.failed && 'text-kumkum')}>{line.text}</p> : null}
      {thinking && !line.text ? (
        <p className="flex h-9 items-center gap-7 pl-5 text-ink-soft">
          <RestingButterfly species="jezebel" flapping className="scale-50 rotate-12" />
          Looking around
        </p>
      ) : null}
      {line.vendors?.length ? (
        <div className="-mx-5">
          <ul className="flex snap-x gap-2.5 overflow-x-auto scroll-px-5 px-5 pb-1 [scrollbar-width:thin]">
            {line.vendors.map((v, i) => (
              <motion.li key={v.slug} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06, type: 'spring', stiffness: 320, damping: 30 }} className="w-40 shrink-0 snap-start">
                <Link href={`/vendors/${v.slug}`} onClick={onNavigate} className="group/card block overflow-hidden rounded-lg bg-petal">
                  <Cover src={v.coverImageUrl} category={v.category} seed={v.slug} sizes="160px" className="h-24" />
                  <span className="block px-3 py-2.5 leading-snug">
                    <span className="block font-medium group-hover/card:underline group-hover/card:decoration-marigold group-hover/card:decoration-2 group-hover/card:underline-offset-4">{v.name}</span>
                    <span className="block text-sm text-ink-soft">{v.priceFrom === null ? v.area : `From ${formatLKR(v.priceFrom)}`}</span>
                  </span>
                </Link>
              </motion.li>
            ))}
          </ul>
        </div>
      ) : null}
      {line.moreHref || line.links?.length ? (
        <div className="flex flex-wrap gap-2">
          {[...(line.links ?? []), ...(line.moreHref ? [{ label: 'See the full list', href: line.moreHref }] : [])].map((l) => (
            <Link key={l.href} href={l.href} onClick={onNavigate} className="rounded-full border border-ink/25 px-3.5 py-1.5 text-[0.94rem] font-medium hover:border-ink/50 hover:bg-ink/[0.04]">
              {l.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Samanali ("butterfly"), the site's helper. Its butterfly rests on the button and moves to the top of the open window. */
export function ChatWidget({ meta }: { meta: SiteMeta }) {
  const [open, setOpen] = useState(false);
  const { lines, busy, ask, clear } = useChat();
  const [draft, setDraft] = useState('');
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }, []);
  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [lines, open]);

  const send = (text: string) => {
    setDraft('');
    void ask(text);
  };
  // On a phone the window covers the page a link leads to.
  const onNavigate = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setOpen(false);
  };

  return (
    <>
      <AnimatePresence>
        {open ? null : (
          <motion.button
            ref={launcher}
            type="button"
            onClick={() => setOpen(true)}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0, transition: { duration: 0.15 } }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24 }}
            className="group fixed right-4 bottom-4 z-40 flex h-14 items-center rounded-full bg-plum pr-5 pl-15 font-medium text-petal shadow-lg shadow-plum-deep/25 hover:bg-plum-deep sm:right-6 sm:bottom-6 print:hidden"
          >
            <RestingButterfly species="jezebel" className="absolute top-7 left-8 -rotate-12" />
            Ask Samanali
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open ? (
          <motion.section
            role="dialog"
            aria-label="Chat with Samanali"
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
            }}
            initial={{ opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            style={{ transformOrigin: 'bottom right' }}
            className="fixed inset-x-0 bottom-0 z-50 flex h-[min(84dvh,42rem)] flex-col rounded-t-xl bg-dusk shadow-2xl shadow-plum-deep/40 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:h-[min(38rem,calc(100dvh-7rem))] sm:w-[24.5rem] sm:rounded-xl print:hidden"
          >
            <header className="relative flex items-center gap-3 rounded-t-xl bg-plum py-3.5 pr-3 pl-20 text-petal">
              <motion.span initial={{ x: 60, y: -50, rotate: 40 }} animate={{ x: 0, y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 90, damping: 13 }} className="absolute top-5 left-11">
                <RestingButterfly species="jezebel" flapping={busy} className="scale-125 -rotate-12" />
              </motion.span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-xl leading-tight font-bold">Samanali</h2>
                <p className="text-sm leading-snug text-petal/75">Your planning helper</p>
              </div>
              {lines.length ? (
                <button type="button" onClick={clear} className="rounded-full px-3 py-1.5 text-sm text-petal/80 hover:bg-petal/10 hover:text-petal">
                  Start over
                </button>
              ) : null}
              <button type="button" onClick={close} className="rounded-full p-2 text-petal/80 hover:bg-petal/10 hover:text-petal">
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close the chat</span>
              </button>
            </header>

            <div ref={scroller} data-lenis-prevent role="log" aria-live="polite" aria-busy={busy} className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5">
              <p className="max-w-[92%]">Ayubowan! Tell me your date and what you need, and I will show you who is free.</p>
              {lines.length === 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {STARTERS.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => send(s)} className="rounded-full bg-flame/45 px-3.5 py-1.5 text-left text-[0.94rem] font-medium hover:bg-flame/75">
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {lines.map((line, i) =>
                line.role === 'user' ? (
                  <p key={line.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-plum px-4 py-2.5 whitespace-pre-line text-petal">
                    {line.text}
                  </p>
                ) : (
                  <Answer key={line.id} line={line} thinking={busy && i === lines.length - 1} onNavigate={onNavigate} />
                ),
              )}
            </div>

            <form
              className="border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              onSubmit={(e) => {
                e.preventDefault();
                send(draft);
              }}
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={input}
                  rows={1}
                  value={draft}
                  maxLength={600}
                  aria-label="Your question"
                  placeholder="Ask about vendors, dates or prices"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!busy) send(draft);
                    }
                  }}
                  className="field field-sizing-content max-h-28 resize-none"
                />
                <button type="submit" disabled={busy || !draft.trim()} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-plum text-petal hover:bg-plum-deep disabled:opacity-40">
                  <ArrowUp className="size-5" aria-hidden="true" />
                  <span className="sr-only">Send</span>
                </button>
              </div>
              <p className="mt-2 text-xs leading-snug text-ink-soft">
                {meta.chatUsesModel ? 'Written by an AI, so check anything important. Do not share private details. ' : 'Automatic answers. '}
                {meta.contact.whatsapp ? (
                  <a href={`https://wa.me/${meta.contact.whatsapp}`} target="_blank" rel="noreferrer" className="font-medium text-ink underline decoration-marigold underline-offset-2">
                    Talk to a person on WhatsApp
                  </a>
                ) : null}
              </p>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </>
  );
}
