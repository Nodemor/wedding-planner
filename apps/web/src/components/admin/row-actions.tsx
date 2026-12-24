'use client';

import { motion } from 'motion/react';
import { useState } from 'react';
import { USER_ROLES, type AdminReview, type AdminUser, type CategoryInfo, type Payment, type PaymentOrder, type UserRole } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { call, formText, useAction } from '@/lib/client';
import { cn } from '@/lib/utils';

export function SettleCommission({ payment }: { payment: Payment }) {
  const { run, pending } = useAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => call('POST', `/admin/payments/${payment.id}/settle`), { done: 'Commission marked as collected' })}>
      {pending ? 'Saving' : 'Mark collected'}
    </Button>
  );
}

/** Money arrived but did not fit the booking. An admin refunds or records it, then closes it here. */
export function ClosePaymentReview({ order }: { order: PaymentOrder }) {
  const { run, pending } = useAction();
  return (
    <Dialog title="Close this payment" trigger={(open) => <Button size="sm" variant="outline" onClick={open}>Close</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => call('POST', `/admin/orders/${order.id}/close`, { note: formText(e.currentTarget).note }), { done: 'Payment closed', onDone: close });
          }}
        >
          <p>{order.note} Refund it in the PayHere dashboard, or record it on the booking, before you close it here. Closing does not move any money.</p>
          <Field label="What did you do?">
            <Input name="note" required minLength={2} maxLength={200} placeholder="Refunded in PayHere" />
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? 'Closing' : 'Close it'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export function RoleSelect({ user, self }: { user: AdminUser; self: boolean }) {
  const { run, pending } = useAction();
  const [role, setRole] = useState<UserRole>(user.role);
  const labels: Record<UserRole, string> = { customer: 'Couple', vendor: 'Vendor', agent: 'Agent', admin: 'Admin' };
  if (self) return <>{labels[user.role]} (you)</>;
  return (
    <span className="flex items-center gap-2">
      <Select aria-label={`Role for ${user.fullName ?? user.email}`} value={role} disabled={pending} onChange={(e) => setRole(e.target.value as UserRole)} className="min-h-9 w-32 py-1">
        {USER_ROLES.map((r) => (
          <option key={r} value={r}>
            {labels[r]}
          </option>
        ))}
      </Select>
      {role !== user.role ? (
        <Button size="sm" disabled={pending} onClick={() => run(() => call('PATCH', `/admin/users/${user.id}/role`, { role }), { done: `${user.fullName ?? user.email} is now ${role === 'agent' || role === 'admin' ? 'an' : 'a'} ${labels[role].toLowerCase()}` })}>
          Save
        </Button>
      ) : null}
    </span>
  );
}

export function CategorySwitch({ info, label }: { info: CategoryInfo; label: string }) {
  const { run, pending } = useAction();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={info.isOpen}
      aria-label={`${label} open for vendors and couples`}
      disabled={pending}
      onClick={() => run(() => call('PATCH', `/admin/categories/${info.category}`, { isOpen: !info.isOpen }), { done: `${label} ${info.isOpen ? 'closed' : 'opened'}` })}
      className={cn('flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-60', info.isOpen ? 'justify-end bg-leaf' : 'justify-start bg-mauve')}
    >
      <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className="size-5 rounded-full bg-petal" />
    </button>
  );
}

export function RemoveReview({ review }: { review: AdminReview }) {
  const { run, pending } = useAction();
  return (
    <Dialog title="Remove this review?" trigger={(open) => <Button size="sm" variant="danger" onClick={open}>Remove</Button>}>
      {(close) => (
        <div className="space-y-5">
          <p>
            It disappears from {review.vendorName}’s page and their rating is worked out again. Remove reviews that break the rules, not ones that are only negative.
          </p>
          <HoldButton disabled={pending} onHold={() => run(() => call('DELETE', `/admin/reviews/${review.id}`), { done: 'Review removed', onDone: close })}>
            Hold to remove
          </HoldButton>
        </div>
      )}
    </Dialog>
  );
}
