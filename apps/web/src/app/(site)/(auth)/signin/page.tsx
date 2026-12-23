import type { Metadata } from 'next';
import { api } from '@/lib/server/api';
import { SignInForm } from './form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, meta] = await Promise.all([searchParams, api<{ demo: boolean }>('/catalog/meta')]);
  return (
    <>
      <h1 className="text-title">Welcome back</h1>
      <p className="mt-2 text-lg text-ink-soft">Sign in to see your bookings and messages.</p>
      <SignInForm next={typeof next === 'string' ? next : undefined} demo={meta.demo} />
    </>
  );
}
