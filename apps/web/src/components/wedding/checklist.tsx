'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useOptimistic, useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Task } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Empty } from '@/components/ui/status';
import { toast } from '@/components/ui/toast';
import { call, formText, useAction } from '@/lib/client';
import { formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

export function Checklist({ weddingId, tasks, today }: { weddingId: string; tasks: Task[]; today: string }) {
  const { run, pending } = useAction();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shown, toggle] = useOptimistic(tasks, (list, id: string) => list.map((t) => (t.id === id ? { ...t, status: t.status === 'done' ? ('todo' as const) : ('done' as const) } : t)));
  const form = useRef<HTMLFormElement>(null);

  const tick = (t: Task) =>
    startTransition(async () => {
      toggle(t.id);
      try {
        await call('PATCH', `/weddings/tasks/${t.id}`, { status: t.status === 'done' ? 'todo' : 'done' });
        router.refresh();
      } catch (err) {
        toast.error((err as Error).message);
      }
    });

  return (
    <div>
      <form
        ref={form}
        className="mb-6 grid items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const f = formText(e.currentTarget);
          run(() => call('POST', `/weddings/${weddingId}/tasks`, { title: f.title, dueDate: f.dueDate }), { onDone: () => form.current?.reset() });
        }}
      >
        <Field label="Add something to do">
          <Input name="title" required minLength={2} maxLength={200} />
        </Field>
        <Field label="By">
          <Input name="dueDate" type="date" />
        </Field>
        <Button type="submit" disabled={pending}>
          <Plus aria-hidden="true" />
          Add
        </Button>
      </form>
      {shown.length === 0 ? <Empty title="Nothing on the list">Add the first thing you do not want to forget. Your agent can add to it too.</Empty> : null}
      <ul className="divide-y divide-line border-y border-line empty:hidden">
        <AnimatePresence initial={false}>
          {shown.map((t) => {
            const done = t.status === 'done';
            const late = !done && t.dueDate && t.dueDate < today;
            return (
              <motion.li key={t.id} layout exit={{ opacity: 0, height: 0 }} className="group flex items-start gap-3.5 overflow-hidden py-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={t.title}
                  onClick={() => tick(t)}
                  className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors', done ? 'border-leaf bg-leaf text-petal' : 'border-mauve hover:border-leaf')}
                >
                  <motion.span initial={false} animate={{ scale: done ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 25 }}>
                    <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                  </motion.span>
                </button>
                <span className="min-w-0 flex-1">
                  <span className={cn('block', done && 'text-ink-soft line-through decoration-mauve')}>{t.title}</span>
                  {t.description ? <span className="block text-ink-soft">{t.description}</span> : null}
                </span>
                {t.dueDate ? <span className={cn('shrink-0', late ? 'font-medium text-kumkum' : 'text-ink-soft')}>{late ? `Was due ${formatShortDate(t.dueDate)}` : formatShortDate(t.dueDate)}</span> : null}
                <button type="button" onClick={() => run(() => call('DELETE', `/weddings/tasks/${t.id}`))} className="shrink-0 rounded-full p-1 text-ink-soft hover:text-kumkum">
                  <Trash2 className="size-4" aria-hidden="true" />
                  <span className="sr-only">Delete {t.title}</span>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
