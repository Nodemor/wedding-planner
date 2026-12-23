'use client';

import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

let items: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const NONE: Toast[] = [];
const set = (next: Toast[]) => {
  items = next;
  for (const l of listeners) l();
};
const dismiss = (id: number) => set(items.filter((t) => t.id !== id));
const add = (kind: Toast['kind'], text: string) => {
  const id = nextId++;
  set([...items.slice(-2), { id, kind, text }]);
  setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 4500);
};

export const toast = { success: (text: string) => add('success', text), error: (text: string) => add('error', text) };

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => items,
    () => NONE,
  );
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-5 sm:items-end">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-lg bg-plum-deep py-3 pr-2 pl-4 text-petal shadow-xl shadow-plum-deep/25"
          >
            {t.kind === 'success' ? (
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-flame" aria-hidden="true" />
            ) : (
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-[#ff9d8f]" aria-hidden="true" />
            )}
            <p className="text-[0.95rem]">{t.text}</p>
            <button type="button" onClick={() => dismiss(t.id)} className="rounded-full p-1.5 text-petal/70 hover:text-petal">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Dismiss</span>
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
