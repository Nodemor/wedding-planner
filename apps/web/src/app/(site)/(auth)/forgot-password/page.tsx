import type { Metadata } from 'next';
import { getSiteMeta } from '@/lib/server/api';
import { ForgotForm } from './form';

export const metadata: Metadata = { title: 'Forgot your password' };

export default async function ForgotPasswordPage() {
  const { passwordReset, contact } = await getSiteMeta();
  return (
    <>
      <h1 className="text-title">Forgot your password?</h1>
      {passwordReset ? (
        <ForgotForm />
      ) : (
        <p className="mt-3 text-lg text-ink-soft">
          This site cannot send reset links yet. {contact.whatsapp || contact.email ? 'Contact us and we will help you back in:' : 'Ask your agent to help you back in.'}{' '}
          {contact.whatsapp ? (
            <a className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-4" href={`https://wa.me/${contact.whatsapp}`}>
              WhatsApp +{contact.whatsapp}
            </a>
          ) : contact.email ? (
            <a className="font-medium text-ink underline decoration-marigold decoration-2 underline-offset-4" href={`mailto:${contact.email}`}>
              {contact.email}
            </a>
          ) : null}
        </p>
      )}
    </>
  );
}
