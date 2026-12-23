'use client';

import { X } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** A native modal dialog: focus trap, Escape and inert background come with it. */
export function Dialog({
  trigger,
  title,
  children,
  wide = false,
}: {
  /** Renders the button that opens it. */
  trigger: (open: () => void) => React.ReactNode;
  title: string;
  children: (close: () => void) => React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Contents mount on open, so forms start fresh every time.
  const [open, setOpen] = useState(false);
  const show = useCallback(() => {
    setOpen(true);
    requestAnimationFrame(() => ref.current?.showModal());
  }, []);
  const close = useCallback(() => ref.current?.close(), []);

  return (
    <>
      {trigger(show)}
      {open ? (
        <dialog
          ref={ref}
          aria-labelledby={titleId}
          data-lenis-prevent
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === ref.current) close();
          }}
          className={cn(
            'm-auto max-h-[min(90dvh,60rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-dusk p-0 text-left font-normal whitespace-normal text-ink shadow-2xl',
            'animate-in fade-in zoom-in-95 duration-200',
            wide ? 'max-w-3xl' : 'max-w-lg',
          )}
        >
          <div className="p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-heading">
                {title}
              </h2>
              <button type="button" onClick={close} className="-mt-1 -mr-2 rounded-full p-2 text-ink-soft hover:bg-ink/5 hover:text-ink">
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </button>
            </div>
            <div className="mt-5">{children(close)}</div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
