'use client';

import Link from 'next/link';
import { useActionState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { signInStep } from '@/lib/server/auth-actions';

const DEMO = [
  ['Couple', 'couple@wedding.test'],
  ['Vendor', 'vendor@wedding.test'],
  ['Agent', 'agent@wedding.test'],
  ['Admin', 'admin@wedding.test'],
] as const;

export function SignInForm({ next, demo }: { next?: string; demo: boolean }) {
  const [state, action, pending] = useActionState(signInStep, {});
  const form = useRef<HTMLFormElement>(null);
  const fill = (email: string) => {
    if (!form.current) return;
    (form.current.elements.namedItem('email') as HTMLInputElement).value = email;
    (form.current.elements.namedItem('password') as HTMLInputElement).value = 'wedding-demo';
    form.current.requestSubmit();
  };
  if (state.challenge) {
    return (
      <form action={action} className="mt-8 space-y-5">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Field label="Code from your phone" hint="Open your authenticator app. If you lost the phone, use a recovery code.">
          <Input name="code" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} maxLength={20} required autoFocus className="text-xl tracking-[0.2em]" />
        </Field>
        {state.error ? (
          <p role="alert" className="text-kumkum">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'Checking' : 'Sign in'}
        </Button>
        <Button type="submit" name="restart" value="1" variant="link" formNoValidate>
          Use another account
        </Button>
      </form>
    );
  }
  return (
    <>
      <form ref={form} action={action} className="mt-8 space-y-5">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} key={state.values?.email} />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        {state.error ? (
          <p role="alert" className="text-kumkum">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'Signing in' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-5">
        <Link href="/forgot-password" className="underline decoration-mauve underline-offset-4 hover:decoration-marigold">
          Forgot your password?
        </Link>
      </p>
      <p className="mt-2 text-ink-soft">
        New here?{' '}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-4">
          Create an account
        </Link>
      </p>
      {demo ? (
        <div className="mt-9 border-t border-line pt-6">
          <h2 className="font-medium">Look around with a demo account</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO.map(([label, email]) => (
              <Button key={email} variant="outline" size="sm" disabled={pending} onClick={() => fill(email)}>
                {label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
