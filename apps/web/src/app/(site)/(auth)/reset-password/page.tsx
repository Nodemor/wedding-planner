import type { Metadata } from 'next';
import { ResetForm } from './form';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false }, referrer: 'no-referrer' };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-title">Choose a new password</h1>
      <p className="mt-2 text-lg text-ink-soft">This signs you out everywhere else.</p>
      <ResetForm />
    </>
  );
}
