import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import type { Booking } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { Button } from '@/components/ui/button';
import { BOOKING_STATUS, Status } from '@/components/ui/status';
import { formatLongDate, todayInColombo } from '@/lib/dates';
import { formatLKR, formatUntil } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CancelBooking, CompleteBooking, RecordPayment, RespondToBooking, ReviewTransfer, ReviewBooking, SwapBooking } from './actions';

export type BookingViewer = 'couple' | 'vendor' | 'agent' | 'admin';

function next(b: Booking, viewer: BookingViewer): string | null {
  const paid = b.paidAmount ?? 0;
  if (b.openTransfer) {
    return viewer === 'couple'
      ? `Your agent is checking your ${formatLKR(b.openTransfer.amount)} bank transfer.`
      : `The couple says they sent ${formatLKR(b.openTransfer.amount)}. Reference: ${b.openTransfer.reference}`;
  }
  const answerBy = b.respondBy ? formatUntil(b.respondBy) : null;
  switch (b.status) {
    case 'requested':
      return viewer === 'couple' ? 'The date is held. Your agent sends this on as soon as they pick up your wedding.' : viewer === 'vendor' ? 'We send this to you once an agent takes the wedding. The date is held until then.' : 'Goes to the vendor once an agent takes the wedding.';
    case 'pending_vendor':
      return viewer === 'vendor' ? `Answer ${answerBy ?? 'soon'} or the couple gets a backup.` : `The vendor has to answer ${answerBy ?? 'within 24 hours'}.`;
    case 'accepted':
      return viewer === 'couple'
        ? `${b.vendor?.businessName ?? 'The vendor'} accepted. Pay the ${formatLKR(b.advanceAmount)} advance to confirm.`
        : `Waiting for the ${formatLKR(b.advanceAmount)} advance.${viewer === 'vendor' ? ' The date is locked for this couple.' : ''}`;
    case 'confirmed':
      return paid >= b.price ? 'Paid in full.' : `${formatLKR(paid)} paid, ${formatLKR(b.price - paid)} to go.`;
    case 'declined':
    case 'expired':
      return viewer === 'couple' ? 'Your agent is finding someone else who is free that day.' : viewer === 'vendor' ? null : 'The couple needs a backup.';
    default:
      return null;
  }
}

export function BookingCard({ booking: b, viewer, messagesHref, detailHref }: { booking: Booking; viewer: BookingViewer; messagesHref?: string; detailHref?: string }) {
  const closed = b.status === 'cancelled' || b.status === 'declined' || b.status === 'expired';
  const staff = viewer === 'agent' || viewer === 'admin';
  const passed = b.eventDate <= todayInColombo();
  const hint = next(b, viewer);
  const owes = b.status === 'accepted' || ((b.status === 'confirmed' || b.status === 'completed') && (b.paidAmount ?? 0) < b.price);
  const heading = viewer === 'vendor' ? (b.weddingTitle ?? b.customer?.fullName ?? 'A couple') : (b.vendor?.businessName ?? 'Vendor');
  return (
    <article className={cn('flex flex-col gap-x-6 gap-y-4 rounded-lg bg-petal p-4 sm:flex-row sm:p-5', closed && 'bg-petal/55')}>
      {b.vendor && viewer !== 'vendor' ? (
        <Cover src={b.vendor.coverImageUrl} category={b.vendor.category} seed={b.vendor.id} sizes="160px" className={cn('h-28 shrink-0 rounded-md sm:h-auto sm:min-h-28 sm:w-36', closed && 'opacity-60 grayscale')} />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
          <h3 className="font-display text-xl leading-tight font-bold">
            {detailHref ? (
              <Link href={detailHref} className="hover:underline hover:decoration-marigold hover:decoration-2 hover:underline-offset-4">
                {heading}
              </Link>
            ) : viewer === 'couple' && b.vendor ? (
              <Link href={`/vendors/${b.vendor.slug}`} className="hover:underline hover:decoration-marigold hover:decoration-2 hover:underline-offset-4">
                {heading}
              </Link>
            ) : (
              heading
            )}
          </h3>
          <Status entry={BOOKING_STATUS[b.status]} />
        </div>
        <p className="text-ink-soft">
          {b.listing?.title}
          {b.gigTitle ? `, ${b.gigTitle}` : ''}
          {b.quantity > 1 ? `, ${b.quantity.toLocaleString('en-LK')} ${b.listing?.pricing === 'per_guest' ? 'guests' : (b.listing?.priceUnit?.replace(/^per /, 'x ') ?? '')}` : ''}
        </p>
        <p className="mt-1.5">
          <span className="font-semibold tabular-nums">{formatLKR(b.price)}</span>
          {viewer === 'couple' ? null : <span className="text-ink-soft"> on {formatLongDate(b.eventDate)}</span>}
        </p>
        {hint ? <p className="mt-1.5">{hint}</p> : null}
        {closed && b.statusReason ? <p className="mt-1.5 text-ink-soft">Reason: {b.statusReason}</p> : null}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 empty:hidden">
          {viewer === 'couple' && owes && !b.openTransfer ? (
            <Button asChild size="sm" variant={b.status === 'accepted' ? 'default' : 'outline'}>
              <Link href={`/plan/pay/${b.id}`}>{b.status === 'accepted' ? 'Pay the advance' : 'Pay the balance'}</Link>
            </Button>
          ) : null}
          {staff && b.openTransfer ? <ReviewTransfer booking={b} /> : null}
          {b.status === 'pending_vendor' && (viewer === 'vendor' || viewer === 'admin') ? <RespondToBooking booking={b} /> : null}
          {staff && (b.status === 'declined' || b.status === 'expired') ? <SwapBooking booking={b} primary /> : null}
          {staff && (b.status === 'accepted' || b.status === 'confirmed' || (b.status === 'cancelled' && (b.paidAmount ?? 0) > 0)) ? <RecordPayment booking={b} /> : null}
          {staff && b.status === 'confirmed' && passed ? <CompleteBooking booking={b} /> : null}
          {viewer === 'couple' && b.status === 'completed' && !b.reviewRating ? <ReviewBooking booking={b} /> : null}
          {viewer === 'couple' && b.reviewRating ? <span className="text-ink-soft">You rated this {b.reviewRating} out of 5.</span> : null}
          {messagesHref && !closed ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={messagesHref}>
                <MessageCircle aria-hidden="true" />
                {viewer === 'vendor' ? 'Message the couple' : 'Messages'}
              </Link>
            </Button>
          ) : null}
          {staff && (b.status === 'requested' || b.status === 'pending_vendor' || b.status === 'accepted') ? <SwapBooking booking={b} /> : null}
          {viewer !== 'vendor' && !closed && b.status !== 'completed' ? <CancelBooking booking={b} /> : null}
        </div>
      </div>
    </article>
  );
}
