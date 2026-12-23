'use client';

import { MoonStar, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { TimelineItem } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input } from '@/components/ui/field';
import { Empty } from '@/components/ui/status';
import { call, formText, useAction } from '@/lib/client';
import { formatLongDate } from '@/lib/dates';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';

/** The day in order. Nekath times stand out: everything else moves around them. */
export function DayTimeline({ weddingId, weddingDate, items }: { weddingId: string; weddingDate: string; items: TimelineItem[] }) {
  const { run, pending } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const [nekath, setNekath] = useState(false);
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start">
      {items.length ? (
        <ol className="relative">
          <span aria-hidden="true" className="absolute top-3 bottom-3 left-[6.45rem] w-px bg-mauve" />
          {items.map((t) => (
            <li key={t.id} className="relative grid grid-cols-[5.5rem_1rem_1fr] items-start gap-x-3 py-3.5">
              <time dateTime={t.startsAt} className="pt-0.5 text-right font-display text-lg leading-tight font-bold tabular-nums">
                {formatTime(t.startsAt)}
              </time>
              <span aria-hidden="true" className={cn('mt-1.5 size-4 rounded-full ring-4 ring-dusk', t.isNekath ? 'bg-marigold' : 'bg-mauve')} />
              <div className={cn('flex items-start justify-between gap-3', t.isNekath && '-mt-2 rounded-lg bg-plum px-4 py-3 text-petal')}>
                <div>
                  <h3 className="font-sans text-[1.06rem] leading-snug font-semibold">{t.title}</h3>
                  {t.isNekath ? (
                    <p className="flex items-center gap-1.5 text-flame">
                      <MoonStar className="size-4" aria-hidden="true" />
                      Nekath time, do not move
                    </p>
                  ) : null}
                  {t.location ? <p className={t.isNekath ? 'text-petal/80' : 'text-ink-soft'}>{t.location}</p> : null}
                  {t.description ? <p className={t.isNekath ? 'text-petal/80' : 'text-ink-soft'}>{t.description}</p> : null}
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => call('DELETE', `/weddings/timeline/${t.id}`), { done: `${t.title} removed` })}
                  className={cn('rounded-full p-1.5', t.isNekath ? 'text-petal/70 hover:text-petal' : 'text-ink-soft hover:text-kumkum')}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  <span className="sr-only">Remove {t.title}</span>
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty title="The day is still open">Start with the Nekath times from your astrologer, then fit everything else around them.</Empty>
      )}
      <form
        ref={form}
        className="space-y-4 rounded-lg bg-petal p-5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = formText(e.currentTarget);
          run(
            () =>
              call('POST', `/weddings/${weddingId}/timeline`, {
                title: f.title,
                location: f.location,
                description: f.description,
                // Times are Sri Lankan, whatever zone the browser is in.
                startsAt: `${f.date}T${f.time}:00+05:30`,
                isNekath: nekath,
              }),
            {
              done: 'Added to the day',
              onDone: () => {
                form.current?.reset();
                setNekath(false);
              },
            },
          );
        }}
      >
        <h2 className="font-display text-xl font-bold">Add to the day</h2>
        <Field label="What happens">
          <Input name="title" required minLength={2} maxLength={120} placeholder="Poruwa ceremony" />
        </Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Date">
            <Input name="date" type="date" required defaultValue={weddingDate} />
          </Field>
          <Field label="Time">
            <Input name="time" type="time" required />
          </Field>
        </div>
        <Field label="Where">
          <Input name="location" maxLength={200} />
        </Field>
        <Checkbox label="This is a Nekath time" checked={nekath} onChange={(e) => setNekath(e.target.checked)} />
        <Button type="submit" disabled={pending} className="w-full">
          <Plus aria-hidden="true" />
          Add
        </Button>
        <p className="text-sm text-ink-soft">The wedding is on {formatLongDate(weddingDate)}.</p>
      </form>
    </div>
  );
}
