import type { Metadata } from 'next';
import { getSiteMeta } from '@/lib/server/api';
import { SignInForm } from './form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const [{ next, reset }, meta] = await Promise.all([searchParams, getSiteMeta()]);
  return (
    <>
      <h1 className="text-title">Welcome back</h1>
      <p className="mt-2 text-lg text-ink-soft">{reset ? 'Your password is changed. Sign in with the new one.' : 'Sign in to see your bookings and messages.'}</p>
      <SignInForm next={typeof next === 'string' ? next : undefined} demo={meta.demo} />
    </>
  );
}
