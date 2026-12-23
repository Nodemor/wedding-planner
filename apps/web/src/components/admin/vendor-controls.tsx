'use client';

import type { AdminUser, Vendor } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Status, VENDOR_STATUS } from '@/components/ui/status';
import { call, formText, toNumber, useAction } from '@/lib/client';

export function VerifyVendor({ vendor, ready }: { vendor: Vendor; ready: { ok: boolean; label: string }[] }) {
  const { run, pending, error } = useAction();
  const set = (status: Vendor['verificationStatus'], form: HTMLFormElement | null, done: string) =>
    run(() => call('PATCH', `/vendors/${vendor.id}/verification`, { status, notes: form ? formText(form).notes : undefined }), { done });
  const missing = ready.filter((r) => !r.ok);
  return (
    <form className="space-y-4 rounded-lg bg-petal p-5 sm:p-6" onSubmit={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-heading">Verification</h2>
        <Status entry={VENDOR_STATUS[vendor.verificationStatus]} />
      </div>
      {missing.length ? <p>Still missing: {missing.map((m) => m.label).join(', ')}.</p> : <p className="text-ink-soft">Profile, policy and listings are all in place.</p>}
      <Field label="Note to the vendor" hint="They see it at the top of their dashboard.">
        <Textarea name="notes" rows={2} maxLength={2000} defaultValue={vendor.verificationNotes ?? ''} />
      </Field>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {vendor.verificationStatus !== 'verified' ? (
          <Button size="sm" disabled={pending} onClick={(e) => set('verified', e.currentTarget.form, `${vendor.businessName} is live`)}>
            {vendor.verificationStatus === 'suspended' ? 'Put back online' : 'Verify and publish'}
          </Button>
        ) : (
          <Button size="sm" variant="danger" disabled={pending} onClick={(e) => set('suspended', e.currentTarget.form, `${vendor.businessName} is paused`)}>
            Pause this vendor
          </Button>
        )}
        {vendor.verificationStatus === 'pending' ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={(e) => set('rejected', e.currentTarget.form, 'Sent back to the vendor')}>
            Send back with the note
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function VendorTerms({ vendor, agents }: { vendor: Vendor; agents: AdminUser[] }) {
  const { run, pending, error } = useAction();
  const featured = vendor.featuredUntil && new Date(vendor.featuredUntil) > new Date() ? vendor.featuredUntil.slice(0, 10) : '';
  return (
    <form
      className="space-y-4 rounded-lg bg-petal p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = formText(form);
        const managed = new FormData(form).get('managed') === 'on';
        run(
          () =>
            call('PATCH', `/vendors/${vendor.id}/admin`, {
              commissionPercent: toNumber(f.commission),
              featuredUntil: f.featured ? `${f.featured}T23:59:59+05:30` : null,
              portfolioManaged: managed,
              portfolioManagerId: managed ? (f.manager ?? null) : null,
            }),
          { done: 'Terms saved' },
        );
      }}
    >
      <h2 className="text-heading">Terms</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Commission (%)">
          <Input name="commission" type="number" min={0} max={100} step="any" required defaultValue={vendor.commissionPercent} />
        </Field>
        <Field label="Featured until" hint="Empty means not featured.">
          <Input name="featured" type="date" defaultValue={featured} />
        </Field>
      </div>
      <Checkbox name="managed" label="Our team looks after this portfolio" defaultChecked={vendor.portfolioManaged} />
      <Field label="Looked after by">
        <Select name="manager" defaultValue={vendor.portfolioManagerId ?? ''}>
          <option value="">Nobody yet</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.fullName ?? a.email}
            </option>
          ))}
        </Select>
      </Field>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Saving' : 'Save terms'}
      </Button>
    </form>
  );
}
