'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AREAS, type Profile, type TwoStepState } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { call, formText, useAction } from '@/lib/client';
import { changePassword, signOutEverywhere } from '@/lib/server/auth-actions';

const Problem = ({ text }: { text?: string | null }) =>
  text ? (
    <p role="alert" className="text-kumkum">
      {text}
    </p>
  ) : null;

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
      <Problem text={error} />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving' : 'Save details'}
      </Button>
    </form>
  );
}

export function MessagesForm({ me, email }: { me: Profile; email: string }) {
  const { run, pending } = useAction();
  const change = (patch: object, done: string) => run(() => call('PATCH', '/me', patch), { done });
  return (
    <section className="space-y-4" aria-labelledby="messages">
      <h2 id="messages" className="text-heading">
        Messages
      </h2>
      <p className="text-ink-soft">News about bookings, payments and messages always waits for you on the site. We can send it on too.</p>
      <Checkbox label={`Email to ${email}`} checked={me.notifyEmail ?? true} disabled={pending} onChange={(e) => change({ notifyEmail: e.target.checked }, e.target.checked ? 'We will email you' : 'No more emails')} />
      <Checkbox
        label={me.phone ? `WhatsApp to ${me.phone}` : 'WhatsApp (add your phone number first)'}
        checked={Boolean(me.notifyWhatsapp && me.phone)}
        disabled={pending || !me.phone}
        onChange={(e) => change({ notifyWhatsapp: e.target.checked }, e.target.checked ? 'We will message you on WhatsApp' : 'No more WhatsApp messages')}
      />
    </section>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {});
  useEffect(() => {
    if (state.done) toast.success('Password changed. Other devices are signed out');
  }, [state]);
  return (
    <form action={action} className="space-y-5">
      <h2 className="text-heading">Change password</h2>
      <Field label="Current password">
        <Input name="currentPassword" type="password" required autoComplete="current-password" />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <Input name="newPassword" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Problem text={state.error} />
      <Button type="submit" disabled={pending}>
        {pending ? 'Changing' : 'Change password'}
      </Button>
    </form>
  );
}

function TwoStepSetup({ close }: { close: () => void }) {
  const { run, pending, error } = useAction();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    run(() => call<{ secret: string; qr: string }>('POST', '/me/two-step/start'), { onDone: setSetup });
  }, [run]);

  if (codes) {
    return (
      <div className="space-y-5">
        <p>Two-step sign-in is on. Keep these recovery codes somewhere safe, away from your phone. Each one works once, and we cannot show them again.</p>
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-petal p-4 text-center font-medium tracking-wider tabular-nums">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button onClick={close}>I have saved them</Button>
          <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(codes.join('\n')).then(() => toast.success('Codes copied'))}>
            Copy the codes
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => call<{ recoveryCodes: string[] }>('POST', '/me/two-step/confirm', { code: formText(e.currentTarget).code }), { onDone: (r) => setCodes(r.recoveryCodes) });
      }}
    >
      <p>Scan this with an authenticator app such as Google Authenticator, then type the six digits it shows.</p>
      {setup ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/svg+xml,${encodeURIComponent(setup.qr)}`} alt="QR code for your authenticator app" className="mx-auto size-48 rounded-md" />
          <details>
            <summary className="text-ink-soft">I cannot scan it</summary>
            <p className="mt-1.5">
              Type this key into the app: <span className="font-medium break-all">{setup.secret.match(/.{1,4}/g)?.join(' ')}</span>
            </p>
          </details>
        </>
      ) : (
        <div className="mx-auto size-48 rounded-md bg-veil" />
      )}
      <Field label="Six digits">
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={7} className="max-w-40 text-xl tracking-[0.2em]" />
      </Field>
      <Problem text={error} />
      <Button type="submit" disabled={pending || !setup}>
        {pending ? 'Checking' : 'Turn on'}
      </Button>
    </form>
  );
}

export function SafetyPanel({ twoStep, staff }: { twoStep: TwoStepState; staff: boolean }) {
  const { run, pending, error } = useAction();
  if (!twoStep.available) return null;
  return (
    <section className="space-y-7" aria-labelledby="safety">
      <div className="space-y-4">
        <h2 id="safety" className="text-heading">
          Two-step sign-in
        </h2>
        <p className="text-ink-soft">
          {twoStep.enabled
            ? `On. Signing in needs your password and a code from your phone. ${twoStep.recoveryCodesLeft} recovery codes left.`
            : staff
              ? 'You can see couples’ details and payments, so please turn this on. A stolen password is then not enough to get in.'
              : 'Signing in then needs your password and a code from your phone.'}
        </p>
        {twoStep.enabled ? (
          <Dialog title="Turn off two-step sign-in?" trigger={(open) => <Button variant="outline" onClick={open}>Turn off</Button>}>
            {(close) => (
              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const password = String(new FormData(e.currentTarget).get('password') ?? '');
                  run(() => call('POST', '/me/two-step/stop', { password }), { done: 'Two-step sign-in is off', onDone: close });
                }}
              >
                <Field label="Your password">
                  <Input name="password" type="password" autoComplete="current-password" required />
                </Field>
                <Problem text={error} />
                <Button type="submit" variant="danger" disabled={pending}>
                  Turn off
                </Button>
              </form>
            )}
          </Dialog>
        ) : (
          <Dialog title="Set up two-step sign-in" trigger={(open) => <Button onClick={open}>Set it up</Button>}>
            {(close) => <TwoStepSetup close={close} />}
          </Dialog>
        )}
      </div>
      <div className="space-y-4 border-t border-line pt-6">
        <h2 className="text-heading">Other devices</h2>
        <p className="text-ink-soft">Signed in somewhere you should not be? This ends every session except this one, within 15 minutes.</p>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(
              async () => {
                const result = await signOutEverywhere();
                if (result.error) throw new Error(result.error);
              },
              { done: 'All other devices are signed out' },
            )
          }
        >
          Sign out everywhere else
        </Button>
      </div>
    </section>
  );
}
