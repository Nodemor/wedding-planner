'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { call, useAction } from '@/lib/client';

export function TestPayment({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const answer = (outcome: 'paid' | 'declined' | 'cancelled') => run(() => call('POST', `/payments/orders/${orderId}/test`, { outcome }), { onDone: () => router.push(`/plan/payment/${orderId}`) });
  return (
    <div className="mt-7 space-y-3">
      <Button size="lg" className="w-full" disabled={pending} onClick={() => answer('paid')}>
        Pay as if the card works
      </Button>
      <Button variant="outline" className="w-full" disabled={pending} onClick={() => answer('declined')}>
        Pay as if the bank declines
      </Button>
      <Button variant="ghost" className="w-full" disabled={pending} onClick={() => answer('cancelled')}>
        Cancel
      </Button>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
    </div>
  );
}
