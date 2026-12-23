import type { BookingStatus, CustomRequestStatus, VerificationStatus, WeddingStatus } from '@wedding/shared';
import { Ban, Check, CheckCheck, Clock, Hourglass, RefreshCcw, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tone = 'wait' | 'due' | 'good' | 'bad' | 'off';
const TONES: Record<Tone, string> = {
  wait: 'bg-flame/40 text-[#5e3a0c]',
  due: 'bg-marigold/25 text-[#6b3b06]',
  good: 'bg-leaf/15 text-[#2f4d32]',
  bad: 'bg-kumkum/10 text-kumkum',
  off: 'bg-ink/[0.07] text-ink-soft',
};
type Entry = { label: string; tone: Tone; icon: LucideIcon };

export const BOOKING_STATUS: Record<BookingStatus, Entry> = {
  requested: { label: 'Waiting for an agent', tone: 'wait', icon: Hourglass },
  pending_vendor: { label: 'With the vendor', tone: 'wait', icon: Clock },
  accepted: { label: 'Advance due', tone: 'due', icon: Wallet },
  confirmed: { label: 'Confirmed', tone: 'good', icon: Check },
  completed: { label: 'Completed', tone: 'good', icon: CheckCheck },
  declined: { label: 'Declined', tone: 'bad', icon: RefreshCcw },
  expired: { label: 'No answer', tone: 'bad', icon: RefreshCcw },
  cancelled: { label: 'Cancelled', tone: 'off', icon: Ban },
};
export const VENDOR_STATUS: Record<VerificationStatus, Entry> = {
  pending: { label: 'Being checked', tone: 'wait', icon: Clock },
  verified: { label: 'Verified', tone: 'good', icon: ShieldCheck },
  rejected: { label: 'Needs changes', tone: 'bad', icon: RefreshCcw },
  suspended: { label: 'Paused', tone: 'off', icon: Ban },
};
export const WEDDING_STATUS: Record<WeddingStatus, Entry> = {
  planning: { label: 'Planning', tone: 'wait', icon: Clock },
  booked: { label: 'Fully booked', tone: 'good', icon: Check },
  completed: { label: 'Completed', tone: 'good', icon: CheckCheck },
  cancelled: { label: 'Cancelled', tone: 'off', icon: Ban },
};

export const CUSTOM_REQUEST_STATUS: Record<CustomRequestStatus, Entry> = {
  open: { label: 'Your agent is looking', tone: 'wait', icon: Clock },
  arranged: { label: 'Arranged', tone: 'good', icon: Check },
  cancelled: { label: 'Closed', tone: 'off', icon: Ban },
};

export function Status({ entry, className }: { entry: Entry; className?: string }) {
  const Icon = entry.icon;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap', TONES[entry.tone], className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {entry.label}
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-mauve px-6 py-12 text-center">
      <p className="font-display text-xl font-bold text-ink">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-ink-soft">{children}</div> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
