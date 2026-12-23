'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Press and hold to confirm something that can't be undone. Works with the mouse, touch, Space
 * and Enter. A slimmed-down take on ReactBits HoldButton (https://reactbits.dev).
 */
export function HoldButton({ children, onHold, disabled, holdMs = 1100, className }: { children: React.ReactNode; onHold: () => void; disabled?: boolean; holdMs?: number; className?: string }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const hint = useId();
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const start = () => {
    if (disabled || holding) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      onHold();
    }, holdMs);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-describedby={hint}
      onPointerDown={(e) => {
        if (e.button === 0) start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') stop();
      }}
      className={cn(
        'relative isolate h-11 touch-manipulation overflow-hidden rounded-full border border-kumkum/50 px-5 font-medium text-kumkum transition-[color,transform] duration-300 select-none active:scale-[0.98] disabled:opacity-50',
        holding && 'text-petal',
        className,
      )}
    >
      <span
        aria-hidden="true"
        style={{ transitionDuration: holding ? `${holdMs}ms` : '200ms' }}
        className={cn('absolute inset-0 -z-10 origin-left bg-kumkum transition-transform ease-linear', holding ? 'scale-x-100' : 'scale-x-0')}
      />
      {children}
      <span id={hint} className="sr-only">
        Press and hold to confirm
      </span>
    </button>
  );
}
