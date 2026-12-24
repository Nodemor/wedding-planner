'use client';

import { CreditCard, Landmark, Paperclip } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { Checkout, PaymentOptions } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { call, formText, useAction } from '@/lib/client';
import { formatLKR } from '@/lib/format';
import { cn } from '@/lib/utils';

const problem = (error: string | null) =>
  error ? (
    <p role="alert" className="text-kumkum">
      {error}
    </p>
  ) : null;

/** The gateway wants an ordinary form post, so the browser leaves the site with the amount and signature the API made. */
function leaveFor(action: string, fields: Record<string, string>) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  for (const [name, value] of Object.entries(fields)) form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value }));
  document.body.append(form);
  form.submit();
}

function CardForm({ bookingId, amount, phone, sandbox, test }: { bookingId: string; amount: number; phone: string | null; sandbox: boolean; test: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [leaving, setLeaving] = useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        run(() => call<Checkout>('POST', '/payments/checkout', { bookingId, phone: f.phone }), {
          onDone: (next) => {
            setLeaving(true);
            if ('href' in next) router.push(next.href);
            else leaveFor(next.action, next.fields);
          },
        });
      }}
    >
      <p>
        {test
          ? 'No payment gateway is connected yet, so this opens a test page. No money moves.'
          : 'You enter your card on PayHere’s own page. We never see the number.'}
      </p>
      {sandbox ? <p className="rounded-md bg-flame/35 px-4 py-2.5">PayHere is in sandbox mode. Only test cards work, and no money moves.</p> : null}
      <Field label="Phone" hint="The payment company asks for it.">
        <Input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={20} defaultValue={phone ?? ''} className="max-w-xs" />
      </Field>
      {problem(error)}
      <Button type="submit" size="lg" disabled={pending || leaving}>
        {pending || leaving ? 'Opening the payment page' : `Pay ${formatLKR(amount)}`}
      </Button>
    </form>
  );
}

function TransferForm({ bookingId, amount, bank, backHref }: { bookingId: string; amount: number; bank: NonNullable<PaymentOptions['bank']>; backHref: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const lines = [
    ['Bank', bank.branch ? `${bank.name}, ${bank.branch}` : bank.name],
    ['Account name', bank.accountName],
    ['Account number', bank.accountNumber],
    ['Amount', formatLKR(amount)],
  ] as const;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const { reference } = formText(e.currentTarget);
        run(
          async () => {
            const slip = file ? (await call<{ slip: string }>('POST', '/payments/slips', file)).slip : undefined;
            await call('POST', '/payments/transfers', { bookingId, reference, slip });
          },
          { done: 'Sent. Your agent checks the account and confirms it here', onDone: () => router.push(backHref) },
        );
      }}
    >
      <p>Send the money to this account first, then tell us about it.</p>
      <dl className="divide-y divide-line rounded-lg border border-line">
        {lines.map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2.5">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="flex items-center gap-3 font-medium tabular-nums">
              {value}
              {label === 'Account number' ? (
                <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard?.writeText(value).then(() => toast.success('Account number copied'))}>
                  Copy
                </Button>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <Field label="Your transfer reference" hint="The number on the slip, or what you typed as the reason.">
        <Input name="reference" required minLength={2} maxLength={80} className="max-w-sm" />
      </Field>
      <div>
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" tabIndex={-1} aria-label="Slip" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Button variant="outline" onClick={() => picker.current?.click()}>
          <Paperclip aria-hidden="true" />
          {file ? 'Choose another file' : 'Add the slip'}
        </Button>
        <p className="mt-1.5 text-sm text-ink-soft">{file ? file.name : 'A photo or PDF. Your agent finds the money faster with it. Only you and our team can open it.'}</p>
      </div>
      {problem(error)}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Sending' : 'I have sent the money'}
      </Button>
    </form>
  );
}

export function PayForm({ bookingId, amount, options, phone, backHref }: { bookingId: string; amount: number; options: PaymentOptions; phone: string | null; backHref: string }) {
  const ways = [
    ...(options.card ? [{ id: 'card' as const, label: 'Card', icon: CreditCard }] : []),
    ...(options.bank ? [{ id: 'bank' as const, label: 'Bank transfer', icon: Landmark }] : []),
  ];
  const [way, setWay] = useState(ways[0]?.id);
  if (!way) {
    return (
      <div className="rounded-xl bg-petal p-6 sm:p-8">
        <p>Online payment is not open yet. Pay your agent in cash or by transfer and they record it here. You can reach them from the messages on your wedding page.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-petal p-6 sm:p-8">
      {ways.length > 1 ? (
        <fieldset className="mb-7">
          <legend className="mb-2.5 font-medium">How do you want to pay?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ways.map((w) => (
              <label key={w.id} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3.5 font-medium has-focus-visible:outline-2 has-focus-visible:outline-marigold', way === w.id ? 'border-plum bg-veil/60' : 'border-line hover:border-mauve')}>
                <input type="radio" name="way" checked={way === w.id} onChange={() => setWay(w.id)} className="accent-plum" />
                <w.icon className="size-5" aria-hidden="true" />
                {w.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {way === 'card' ? (
        <CardForm bookingId={bookingId} amount={amount} phone={phone} sandbox={options.sandbox} test={options.card === 'test'} />
      ) : (
        <TransferForm bookingId={bookingId} amount={amount} bank={options.bank!} backHref={backHref} />
      )}
    </div>
  );
}
