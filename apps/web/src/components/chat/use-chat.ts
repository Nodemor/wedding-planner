import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatEvent, ChatVendor } from '@wedding/shared';

export interface ChatLine {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  vendors?: ChatVendor[];
  moreHref?: string;
  links?: { label: string; href: string }[];
  failed?: boolean;
}

const KEY = 'chat';
const REMEMBER = 12;

/** What goes back with the next question. Cards become a short note, so the assistant knows what it showed. */
const toHistory = (lines: ChatLine[]) =>
  lines
    .map((l) => ({ role: l.role, text: `${l.text}${l.vendors?.length ? `\n(Shown: ${l.vendors.map((v) => v.name).join(', ')})` : ''}`.trim().slice(0, 1900) }))
    .filter((m) => m.text)
    .slice(-REMEMBER);

/** The conversation. It lives in this browser tab only, and streams answers in as they are written. */
export function useChat() {
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as ChatLine[];
      if (Array.isArray(saved) && saved.length) setLines(saved);
    } catch {
      // Private mode or old data: start empty.
    }
    loaded.current = true;
    return () => stop.current?.abort();
  }, []);
  useEffect(() => {
    if (!loaded.current || busy) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(lines.slice(-40)));
    } catch {
      // Nothing lost but the memory of this chat.
    }
  }, [lines, busy]);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || busy) return;
      const mine: ChatLine = { id: Date.now(), role: 'user', text };
      const answer: ChatLine = { id: mine.id + 1, role: 'assistant', text: '' };
      const history = toHistory([...lines, mine]);
      setLines((l) => [...l, mine, answer]);
      setBusy(true);
      const update = (change: (l: ChatLine) => Partial<ChatLine>) => setLines((all) => all.map((l) => (l.id === answer.id ? { ...l, ...change(l) } : l)));
      const on = (e: ChatEvent) => {
        if (e.type === 'text') update((l) => ({ text: l.text + e.text }));
        else if (e.type === 'vendors') update((l) => ({ vendors: [...(l.vendors ?? []), ...e.vendors.filter((v) => !l.vendors?.some((x) => x.slug === v.slug))], moreHref: e.href }));
        else if (e.type === 'links') update((l) => ({ links: [...(l.links ?? []), ...e.links.filter((x) => !l.links?.some((y) => y.href === x.href))] }));
        else if (e.type === 'error') update((l) => ({ text: l.text ? `${l.text}\n\n${e.message}` : e.message, failed: true }));
      };
      stop.current = new AbortController();
      try {
        const res = await fetch('/bff/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-requested-with': 'wedding-web' },
          body: JSON.stringify({ messages: history }),
          signal: stop.current.signal,
        });
        if (!res.ok || !res.body) {
          const json = await res.json().catch(() => null);
          throw new Error(res.status === 429 ? json?.error?.message : undefined);
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let rest = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const parts = (rest + value).split('\n');
          rest = parts.pop()!;
          for (const part of parts) if (part) on(JSON.parse(part) as ChatEvent);
        }
        update((l) => (l.text || l.vendors || l.links ? {} : { text: 'I have no answer to that. Try asking it another way.', failed: true }));
      } catch (err) {
        if (stop.current?.signal.aborted) return;
        on({ type: 'error', message: (err instanceof Error && !(err instanceof TypeError) && err.message) || 'I could not get through. Check your connection and ask again.' });
      } finally {
        setBusy(false);
      }
    },
    [busy, lines],
  );

  const clear = useCallback(() => {
    stop.current?.abort();
    setBusy(false);
    setLines([]);
  }, []);
  return { lines, busy, ask, clear };
}
