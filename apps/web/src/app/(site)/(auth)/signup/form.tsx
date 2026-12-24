'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { signUp } from '@/lib/server/auth-actions';
import { cn } from '@/lib/utils';

const ROLES = [
  { value: 'customer', label: 'We are getting married', intro: 'Hold dates with vendors, keep your Nekath times and message your agent, all in one plan.' },
  { value: 'vendor', label: 'I have a wedding business', intro: 'Add your halls, cars or team, open your calendar, and answer booking requests within 24 hours.' },
] as const;

export function SignUpForm({ next, startAs }: { next?: string; startAs: 'customer' | 'vendor' }) {
  const [state, action, pending] = useActionState(signUp, {});
  const [role, setRole] = useState<'customer' | 'vendor'>(startAs);
  const v = state.values ?? {};
  return (
    <>
      <h1 className="text-title">Create your account</h1>
      <p className="mt-2 min-h-[3.4em] text-lg text-ink-soft">{ROLES.find((r) => r.value === role)!.intro}</p>
      <form action={action} className="mt-6 space-y-5">
        {next && role === 'customer' ? <input type="hidden" name="next" value={next} /> : null}
        <input type="hidden" name="role" value={role} />
        <fieldset>
          <legend className="sr-only">Who is this account for?</legend>
          <div className="grid grid-cols-2 rounded-full bg-veil p-1">
            {ROLES.map((r) => (
              <label key={r.value} className="relative cursor-pointer rounded-full px-3 py-2 text-center text-[0.94rem] leading-tight font-medium has-focus-visible:outline-2 has-focus-visible:outline-marigold">
                <input type="radio" name="role-choice" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
                {role === r.value ? <motion.span layoutId="role" className="absolute inset-0 rounded-full bg-plum" transition={{ type: 'spring', stiffness: 500, damping: 40 }} /> : null}
                <span className={cn('relative flex h-full items-center justify-center', role === r.value && 'text-petal')}>{r.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="absolute -left-[999rem] size-px overflow-hidden" aria-hidden="true">
          <label>
            Leave this empty
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <Field label="Your name" error={state.fields?.fullName}>
          <Input name="fullName" autoComplete="name" required defaultValue={v.fullName} />
        </Field>
        <Field label="Email" error={state.fields?.email}>
          <Input name="email" type="email" autoComplete="email" required defaultValue={v.email} />
        </Field>
        <Field label="Phone" hint="Optional. Your agent uses it for anything urgent." error={state.fields?.phone}>
          <Input name="phone" type="tel" autoComplete="tel" defaultValue={v.phone} />
        </Field>
        <Field label="Password" hint="At least 8 characters." error={state.fields?.password}>
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        {state.error ? (
          <p role="alert" className="text-kumkum">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'Creating your account' : 'Create account'}
        </Button>
      </form>
      <p className="mt-5 text-ink-soft">
        Already have an account?{' '}
        <Link href={next ? `/signin?next=${encodeURIComponent(next)}` : '/signin'} className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}
