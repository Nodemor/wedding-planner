'use client';

import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { PaymentOrder } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { call } from '@/lib/client';
import { formatLKR } from '@/lib/format';

const POLL_MS = 2500;
const PATIENCE = 24; // about a minute

/** An oil lamp's flame: it waits small, and stands up once the payment is in. */
function Flame({ lit }: { lit: boolean }) {
  const still = useReducedMotion();
  return (
    <svg viewBox="0 0 80 100" className="h-28 w-auto" aria-hidden="true">
      <motion.g
        style={{ originX: '50%', originY: '100%' }}
        initial={false}
        animate={lit ? { scale: 1, opacity: 1 } : still ? { scale: 0.5, opacity: 0.6 } : { scale: [0.42, 0.52, 0.45], opacity: 0.75 }}
        transition={lit ? { type: 'spring', stiffness: 160, damping: 11 } : { duration: 1.5, repeat: still ? 0 : Infinity, ease: 'easeInOut' }}
      >
        <path d="M40 6C46 24 60 34 60 53a20 20 0 0 1-40 0C20 38 33 30 40 6Z" fill="var(--marigold)" />
        <path d="M40 30c3 10 10 14 10 25a10 10 0 0 1-20 0c0-9 7-13 10-25Z" fill="var(--flame)" />
      </motion.g>
      <path d="M12 76h56c-3 10-12 15-28 15S15 86 12 76Z" fill="var(--brass)" />
      <path d="M36 72h8v7h-8z" fill="var(--plum)" />
    </svg>
  );
}

export function PaymentResult({ order: first, leftEarly, backHref }: { order: PaymentOrder; leftEarly: boolean; backHref: string }) {
  const [order, setOrder] = useState(first);
  const [tries, setTries] = useState(0);
  const waiting = order.status === 'pending' && !leftEarly;

  useEffect(() => {
    if (!waiting || tries >= PATIENCE) return;
    const timer = setTimeout(async () => {
      try {
        setOrder(await call<PaymentOrder>('GET', `/payments/orders/${order.id}`));
      } catch {
        // Try again on the next round.
      }
      setTries((n) => n + 1);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, tries, order.id]);

  const amount = formatLKR(order.amount);
  const again = order.status === 'failed' || order.status === 'cancelled' || (order.status === 'pending' && leftEarly);
  const [title, text] =
    order.status === 'paid'
      ? ['Payment received', order.kind === 'advance' ? `${amount} is in and ${order.vendorName ?? 'your booking'} is confirmed.` : `${amount} is in for ${order.vendorName ?? 'your booking'}.`]
      : order.status === 'review'
        ? ['We are checking your payment', 'Your payment reached us but needs a person to look at it. We will be in touch. Please do not pay again.']
        : order.status === 'failed'
          ? ['The payment did not go through', `${order.note ?? 'Your bank declined it'}. Nothing was charged.`]
          : again
            ? ['Payment not finished', 'Nothing was charged. You can start again whenever you are ready.']
            : tries >= PATIENCE
              ? ['Still waiting for the bank', 'This can take a few minutes. You can close this page. We send you a notification when the payment arrives.']
              : ['Waiting for the bank', 'Keep this page open. It changes by itself, usually within a few seconds.'];

  return (
    <div className="mx-auto max-w-lg py-10 text-center sm:py-16">
      <div className="flex justify-center">
        <Flame lit={order.status === 'paid'} />
      </div>
      <div aria-live="polite">
        <h1 className="text-title mt-6">{title}</h1>
        <p className="mt-3 text-lg text-ink-soft">{text}</p>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {again ? (
          <Button asChild>
            <Link href={`/plan/pay/${order.bookingId}`}>Try again</Link>
          </Button>
        ) : null}
        <Button asChild variant={again ? 'outline' : 'default'}>
          <Link href={backHref}>Back to my wedding</Link>
        </Button>
      </div>
    </div>
  );
}
