import type { Metadata } from 'next';
import { SignUpForm } from './form';

export const metadata: Metadata = { title: 'Create an account' };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string; as?: string }> }) {
  const { next, as } = await searchParams;
  return <SignUpForm next={typeof next === 'string' ? next : undefined} startAs={as === 'vendor' ? 'vendor' : 'customer'} />;
}
