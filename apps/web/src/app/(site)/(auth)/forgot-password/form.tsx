'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { forgotPassword } from '@/lib/server/auth-actions';

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPassword, {});
  if (state.done) {
    return (
      <p role="status" className="mt-3 text-lg">
        If {state.values?.email} has an account, a link is on its way. It works once, for 45 minutes. Check your spam folder if it does not arrive.
      </p>
    );
  }
  return (
    <>
      <p className="mt-2 text-lg text-ink-soft">We email you a link to choose a new one.</p>
      <form action={action} className="mt-8 space-y-5">
        <Field label="Email" error={state.error}>
          <Input name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'Sending' : 'Send the link'}
        </Button>
      </form>
    </>
  );
}
