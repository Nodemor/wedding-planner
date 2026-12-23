'use client';

import { AnimatePresence, motion } from 'motion/react';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** A small panel under its button. Closes on Escape, an outside press, or going to another page. */
export function Popover({
  label,
  trigger,
  children,
  onOpen,
  buttonClassName,
  className,
}: {
  label: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  onOpen?: () => void;
  buttonClassName?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        className={cn('relative flex size-10 items-center justify-center rounded-full hover:bg-current/10', buttonClassName)}
      >
        {trigger}
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            id={id}
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            data-lenis-prevent
            className={cn(
              'absolute top-full right-0 z-50 mt-2 origin-top-right rounded-lg border border-line bg-petal text-ink shadow-xl shadow-plum-deep/15',
              className,
            )}
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
