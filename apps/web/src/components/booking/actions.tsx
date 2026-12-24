'use client';

import { useEffect, useState } from 'react';
import type { Booking, Listing } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { RatingInput } from '@/components/ui/rating-input';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { formatLongDate } from '@/lib/dates';
import { formatLKR, formatPrice, formatWhen, priceUnit } from '@/lib/format';

type Size = 'sm' | 'default';
const Problem = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="text-kumkum">
      {text}
    </p>
  ) : null;
const nameOf = (b: Booking) => b.vendor?.businessName ?? 'this vendor';

export function CancelBooking({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending, error } = useAction();
  const [reason, setReason] = useState('');
  return (
    <Dialog title={`Cancel ${nameOf(booking)}?`} trigger={(open) => <Button variant="danger" size={size} onClick={open}>Cancel booking</Button>}>
      {(close) => (
        <div className="space-y-5">
          <p>
            {booking.listing?.title} on {formatLongDate(booking.eventDate)} opens up for other couples straight away.
          </p>
          {booking.cancellationPolicy ? (
            <div className="rounded-md bg-veil px-4 py-3">
              <p className="font-medium">The vendor’s policy when this was booked</p>
              <p className="text-ink-soft">{booking.cancellationPolicy}</p>
            </div>
          ) : null}
          <Field label="Reason" hint="Optional. The vendor and agent see it.">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </Field>
          <Problem text={error} />
          <div className="flex flex-wrap gap-3">
            <HoldButton
              disabled={pending}
              onHold={() => run(() => call('POST', `/bookings/${booking.id}/cancel`, reason.trim() ? { reason: reason.trim() } : {}), { done: 'Booking cancelled', onDone: close })}
            >
              {pending ? 'Cancelling' : 'Hold to cancel'}
            </HoldButton>
            <Button variant="ghost" onClick={close}>
              Keep it
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function ReviewBooking({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending, error } = useAction();
  const [rating, setRating] = useState(0);
  return (
    <Dialog title={`How was ${nameOf(booking)}?`} trigger={(open) => <Button size={size} onClick={open}>Leave a review</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(() => call('POST', `/bookings/${booking.id}/review`, { rating, ...(f.comment ? { comment: f.comment } : {}) }), { done: 'Review published', onDone: close });
          }}
        >
          <RatingInput value={rating} onChange={setRating} />
          <Field label="What should other couples know?" hint="Shown on the vendor’s page with your first name.">
            <Textarea name="comment" maxLength={4000} />
          </Field>
          <Problem text={error} />
          <Button type="submit" disabled={pending || !rating}>
            {pending ? 'Publishing' : 'Publish review'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export function RespondToBooking({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending, error } = useAction();
  return (
    <>
      <Button size={size} disabled={pending} onClick={() => run(() => call('POST', `/bookings/${booking.id}/respond`, { accept: true }), { done: `Accepted. ${formatLongDate(booking.eventDate)} is locked in your calendar` })}>
        {pending ? 'Saving' : 'Accept'}
      </Button>
      <Dialog title="Decline this request?" trigger={(open) => <Button size={size} variant="outline" onClick={open}>Decline</Button>}>
        {(close) => (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = formText(e.currentTarget).reason;
              run(() => call('POST', `/bookings/${booking.id}/respond`, { accept: false, reason }), { done: 'Request declined', onDone: close });
            }}
          >
            <Field label="Reason" hint="It helps the agent find the couple a good replacement.">
              <Textarea name="reason" required minLength={2} maxLength={1000} rows={3} />
            </Field>
            <Problem text={error} />
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? 'Declining' : 'Decline request'}
            </Button>
          </form>
        )}
      </Dialog>
    </>
  );
}

function SwapForm({ booking, close }: { booking: Booking; close: () => void }) {
  const { run, pending, error } = useAction();
  const [options, setOptions] = useState<Listing[] | null>(null);
  const [picked, setPicked] = useState('');
  const category = booking.vendor?.category;
  useEffect(() => {
    call<Listing[]>('GET', `/listings?limit=100&date=${booking.eventDate}${category ? `&category=${category}` : ''}`)
      .then((all) => setOptions(all.filter((l) => l.id !== booking.listingId && l.isActive)))
      .catch(() => setOptions([]));
  }, [booking.eventDate, booking.listingId, category]);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        run(() => call('POST', `/bookings/${booking.id}/swap`, { listingId: picked, price: toNumber(f.price) }), { done: 'Backup requested. The vendor has 24 hours to answer', onDone: close });
      }}
    >
      <p className="text-ink-soft">
        Free on {formatLongDate(booking.eventDate)}. The couple was paying {formatLKR(booking.price)}.
      </p>
      {options === null ? <p>Looking for free vendors</p> : null}
      {options?.length === 0 ? <p>Nobody else in this category is free that day.</p> : null}
      {options?.length ? (
        <fieldset>
          <legend className="sr-only">Choose a backup</legend>
          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line bg-petal" data-lenis-prevent>
            {options.map((l) => (
              <label key={l.id} className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-veil/60 has-checked:bg-flame/25">
                <input type="radio" name="listing" checked={picked === l.id} onChange={() => setPicked(l.id)} className="mt-1.5 accent-plum" />
                <span className="flex-1">
                  <span className="block font-medium">{l.vendor?.businessName}</span>
                  <span className="block text-ink-soft">
                    {l.title}, {l.vendor?.area}
                  </span>
                </span>
                <span className="text-right">{l.basePrice !== null ? formatPrice(l.basePrice, priceUnit(l)) : 'By option'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Field label="Agreed total (LKR)" hint="Leave empty to use the vendor’s own price.">
        <Input name="price" type="number" min={0} step="any" />
      </Field>
      <Problem text={error} />
      <Button type="submit" disabled={pending || !picked}>
        {pending ? 'Requesting' : 'Request this backup'}
      </Button>
    </form>
  );
}

export function SwapBooking({ booking, size = 'sm', primary = false }: { booking: Booking; size?: Size; primary?: boolean }) {
  return (
    <Dialog title={`Find a backup for ${nameOf(booking)}`} trigger={(open) => <Button size={size} variant={primary ? 'default' : 'outline'} onClick={open}>Find a backup</Button>}>
      {(close) => <SwapForm booking={booking} close={close} />}
    </Dialog>
  );
}

export function RecordPayment({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending, error } = useAction();
  const advance = booking.status === 'accepted';
  const paid = booking.paidAmount ?? 0;
  const [kind, setKind] = useState<'advance' | 'balance' | 'refund'>(advance ? 'advance' : booking.status === 'cancelled' ? 'refund' : 'balance');
  const suggested = kind === 'advance' ? booking.advanceAmount - paid : kind === 'balance' ? booking.price - paid : paid;
  return (
    <Dialog title="Record a payment" trigger={(open) => <Button size={size} variant={advance ? 'default' : 'outline'} onClick={open}>Record a payment</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(() => call('POST', `/bookings/${booking.id}/payments`, { kind, amount: toNumber(f.amount), method: f.method, reference: f.reference }), { done: 'Payment recorded', onDone: close });
          }}
        >
          <p className="text-ink-soft">
            {formatLKR(paid)} received of {formatLKR(booking.price)}. {advance ? `The booking is confirmed once the ${formatLKR(booking.advanceAmount)} advance is in.` : ''}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="What is it for?">
              <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="advance">Advance</option>
                <option value="balance">Balance</option>
                <option value="refund">Refund to the couple</option>
              </Select>
            </Field>
            <Field label="Amount (LKR)">
              <Input key={kind} name="amount" type="number" min={1} step="any" required defaultValue={suggested > 0 ? suggested : undefined} />
            </Field>
            <Field label="Paid by">
              <Select name="method" defaultValue="bank_transfer">
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Reference" hint="Slip or receipt number">
              <Input name="reference" maxLength={120} />
            </Field>
          </div>
          <Problem text={error} />
          <Button type="submit" disabled={pending}>
            {pending ? 'Recording' : 'Record payment'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

/** The agent compares the couple's transfer with the bank account. */
export function ReviewTransfer({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending, error } = useAction();
  const [missing, setMissing] = useState(false);
  const t = booking.openTransfer;
  if (!t) return null;
  const send = (body: object, done: string, close: () => void) => run(() => call('POST', `/payments/transfers/${t.id}/review`, body), { done, onDone: close });
  return (
    <Dialog title="Check this bank transfer" trigger={(open) => <Button size={size} onClick={open}>Check the transfer</Button>}>
      {(close) => (
        <div className="space-y-5">
          <dl className="divide-y divide-line rounded-lg border border-line bg-petal">
            {[
              ['Amount', formatLKR(t.amount)],
              ['Reference', t.reference],
              ['Sent', formatWhen(t.createdAt)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {t.slip ? (
            <a href={`/bff/payments/orders/${t.id}/slip`} target="_blank" rel="noreferrer" className="inline-block font-medium underline decoration-marigold decoration-2 underline-offset-4">
              {t.slip.endsWith('.pdf') ? 'Download the slip' : 'Open the slip'}
            </a>
          ) : (
            <p className="text-ink-soft">They did not add a slip.</p>
          )}
          <p>Look for the money in the bank account. A slip alone is not proof.</p>
          <Problem text={error} />
          {missing ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                send({ received: false, reason: formText(e.currentTarget).reason }, 'The couple has been told', close);
              }}
            >
              <Field label="What should the couple know?">
                <Input name="reason" required minLength={2} maxLength={300} defaultValue="The money is not in the account. Check the account number and send the slip again." />
              </Field>
              <Button type="submit" variant="danger" disabled={pending}>
                {pending ? 'Sending' : 'Tell the couple'}
              </Button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button disabled={pending} onClick={() => send({ received: true }, 'Payment recorded', close)}>
                {pending ? 'Recording' : 'The money is there'}
              </Button>
              <Button variant="outline" disabled={pending} onClick={() => setMissing(true)}>
                It is not there
              </Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

export function CompleteBooking({ booking, size = 'sm' }: { booking: Booking; size?: Size }) {
  const { run, pending } = useAction();
  return (
    <Button size={size} disabled={pending} onClick={() => run(() => call('POST', `/bookings/${booking.id}/complete`), { done: 'Marked as completed. The couple can leave a review now' })}>
      {pending ? 'Saving' : 'Mark as completed'}
    </Button>
  );
}
