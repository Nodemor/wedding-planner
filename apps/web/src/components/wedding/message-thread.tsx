'use client';

import { SendHorizontal } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Message } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { call } from '@/lib/client';
import { toast } from '@/components/ui/toast';
import { formatWhen } from '@/lib/format';
import { cn } from '@/lib/utils';

const ROLE = { customer: 'Couple', vendor: 'Vendor', agent: 'Agent', admin: 'Platform team' } as const;

/** One conversation. New messages arrive every few seconds while the page is in view. */
export function MessageThread({ weddingId, bookingId, meId, initial, empty }: { weddingId: string; bookingId?: string; meId: string; initial: Message[]; empty: string }) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const url = `/weddings/${weddingId}/messages${bookingId ? `?bookingId=${bookingId}` : ''}`;

  const refresh = useCallback(async () => {
    try {
      setMessages(await call<Message[]>('GET', url));
    } catch {
      // The next round tries again.
    }
  }, [url]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 8000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await call('POST', `/weddings/${weddingId}/messages`, { body, ...(bookingId ? { bookingId } : {}) });
      setText('');
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[min(38rem,72dvh)] flex-col overflow-hidden rounded-lg bg-petal">
      <ol ref={list} aria-live="polite" className="flex-1 space-y-4 overflow-y-auto p-5">
        {messages.length === 0 ? <li className="py-10 text-center text-ink-soft">{empty}</li> : null}
        {messages.map((m) => {
          const mine = m.senderId === meId;
          return (
            <li key={m.id} className={cn('max-w-[85%] sm:max-w-[70%]', mine && 'ml-auto')}>
              <p className={cn('text-sm text-ink-soft', mine && 'text-right')}>
                {mine ? 'You' : `${m.senderName ?? 'Someone'}${m.senderRole ? `, ${ROLE[m.senderRole].toLowerCase()}` : ''}`}
              </p>
              <p className={cn('mt-0.5 rounded-xl px-4 py-2.5 break-words whitespace-pre-wrap', mine ? 'rounded-tr-sm bg-plum text-petal' : 'rounded-tl-sm bg-veil')}>{m.body}</p>
              <p className={cn('mt-0.5 text-sm text-ink-soft', mine && 'text-right')}>{formatWhen(m.createdAt)}</p>
            </li>
          );
        })}
      </ol>
      <form
        className="flex items-end gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="message" className="sr-only">
          Message
        </label>
        <textarea
          id="message"
          rows={1}
          value={text}
          maxLength={4000}
          placeholder="Write a message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          className="field max-h-40 [field-sizing:content]"
        />
        <Button type="submit" size="icon" className="size-11" disabled={sending || !text.trim()}>
          <SendHorizontal aria-hidden="true" />
          <span className="sr-only">Send</span>
        </Button>
      </form>
    </div>
  );
}
