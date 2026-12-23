'use client';

import { AREAS, type Profile } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { call, formText, useAction } from '@/lib/client';

export function ProfileForm({ me }: { me: Profile }) {
  const { run, pending, error } = useAction();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        run(() => call('PATCH', '/me', { fullName: f.fullName, phone: f.phone ?? null, area: f.area ?? null }), { done: 'Details saved' });
      }}
    >
      <h2 className="text-heading">Your details</h2>
      <Field label="Name">
        <Input name="fullName" required minLength={2} defaultValue={me.fullName ?? ''} autoComplete="name" />
      </Field>
      <Field label="Phone">
        <Input name="phone" type="tel" minLength={7} defaultValue={me.phone ?? ''} autoComplete="tel" />
      </Field>
      <Field label="Area">
        <Select name="area" defaultValue={me.area ?? ''}>
          <option value="">Not set</option>
          {AREAS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </Select>
      </Field>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving' : 'Save details'}
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const { run, pending, error } = useAction();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        run(() => call('POST', '/me/password', { currentPassword: data.get('currentPassword'), newPassword: data.get('newPassword') }), { done: 'Password changed', onDone: () => form.reset() });
      }}
    >
      <h2 className="text-heading">Change password</h2>
      <Field label="Current password">
        <Input name="currentPassword" type="password" required autoComplete="current-password" />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <Input name="newPassword" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Changing' : 'Change password'}
      </Button>
    </form>
  );
}
