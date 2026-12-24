'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { resetPassword } from '@/lib/server/auth-actions';

export function ResetForm() {
  const [state, action, pending] = useActionState(resetPassword, {});
  // The token sits after the #, so it never reaches a server log. Take it out of the address bar too.
  const token = useRef('');
  useEffect(() => {
    if (window.location.hash.length > 1) {
      token.current = window.location.hash.slice(1);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);
  return (
    <form
      action={(form) => {
        form.set('token', token.current);
        action(form);
      }}
      className="mt-8 space-y-5"
    >
      <Field label="New password" hint="At least 8 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      {state.error ? (
        <p role="alert" className="text-kumkum">
          {state.error}{' '}
          <Link href="/forgot-password" className="underline underline-offset-4">
            Get a new link
          </Link>
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? 'Saving' : 'Save password'}
      </Button>
    </form>
  );
}
