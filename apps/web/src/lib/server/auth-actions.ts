'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { schemas, type Session, type UserRole } from '@wedding/shared';
import { WORKSPACE } from '@/lib/site';
import { API_URL, packSession, readSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from './session';
import { visitorHeaders } from './visitor';

export interface AuthState {
  error?: string;
  /** Problems by field name. */
  fields?: Record<string, string>;
  /** Typed values, so a failed submit keeps them. Never the password. */
  values?: Record<string, string>;
  /** Set when the password was right and the code from the phone is next. */
  challenge?: string;
  done?: boolean;
}

/** Calls an /auth endpoint. These answer with tokens, so they are only ever called from here. */
async function authCall<T>(path: string, body: unknown): Promise<{ data?: T; error?: string; code?: string }> {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  try {
    const res = await fetch(`${API_URL}/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...visitorHeaders(await headers()), ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}) },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (res.status === 204) return {};
    const json = await res.json();
    if (!res.ok) return { error: json.error?.message ?? 'That did not work. Try again.', code: json.error?.code };
    return { data: json.data };
  } catch {
    return { error: 'The booking service is not running. Try again in a moment.' };
  }
}

const keep = async (session: Session) => (await cookies()).set(SESSION_COOKIE, packSession(session), SESSION_COOKIE_OPTIONS);

async function openSession(session: Session): Promise<{ error?: string; role?: UserRole }> {
  const me = await fetch(`${API_URL}/me`, { headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store' });
  if (!me.ok) return { error: 'Your account could not be opened. Try again.' };
  await keep(session);
  return { role: (await me.json()).data.role };
}

/** Only paths on this site, so a crafted link can't send someone elsewhere after signing in. */
const safeNext = (value: FormDataEntryValue | null) =>
  typeof value === 'string' && /^\/(?![/\\])[\w\-/?=&%.#+]*$/.test(value) ? value : null;

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const values = { email: text(form, 'email') };
  const parsed = schemas.SignInBody.safeParse({ email: values.email, password: String(form.get('password') ?? '') });
  if (!parsed.success) return { error: 'Enter your email and password.', values };
  const { data, error } = await authCall<Session | { challenge: string }>('/login', parsed.data);
  if (!data) return { error, values };
  if ('challenge' in data) return { challenge: data.challenge, values };
  const opened = await openSession(data);
  if (!opened.role) return { error: opened.error, values };
  redirect(safeNext(form.get('next')) ?? WORKSPACE[opened.role].href);
}

/** Second step: the code from the authenticator app, or a recovery code. */
export async function signInCode(prev: AuthState, form: FormData): Promise<AuthState> {
  const { data, error, code } = await authCall<Session>('/login/code', { challenge: prev.challenge, code: text(form, 'code') });
  // Too slow: back to the password.
  if (code === 'challenge_expired') return { error, values: prev.values };
  if (!data) return { ...prev, error: code === 'validation_failed' ? 'Enter the six digits from your app, or a recovery code.' : error };
  const opened = await openSession(data);
  if (!opened.role) return { ...prev, error: opened.error };
  redirect(safeNext(form.get('next')) ?? WORKSPACE[opened.role].href);
}

/** One action for both steps, so the form keeps a single state. */
export async function signInStep(prev: AuthState, form: FormData): Promise<AuthState> {
  if (form.has('restart')) return { values: prev.values };
  return prev.challenge ? signInCode(prev, form) : signIn(prev, form);
}

export async function forgotPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const values = { email: text(form, 'email') };
  const parsed = schemas.ForgotPasswordBody.safeParse(values);
  if (!parsed.success) return { error: 'Enter a valid email address.', values };
  const { error } = await authCall('/forgot', parsed.data);
  return error ? { error, values } : { done: true, values };
}

export async function resetPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = schemas.ResetPasswordBody.safeParse({ token: text(form, 'token'), password: String(form.get('password') ?? '') });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === 'password' ? 'Use at least 8 characters.' : 'This link is not complete. Open it from the email again.' };
  const { error } = await authCall('/reset', parsed.data);
  if (error) return { error };
  redirect('/signin?reset=1');
}

/** Ends every other session. This device gets a new one. */
export async function changePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = schemas.ChangePasswordBody.safeParse({ currentPassword: String(form.get('currentPassword') ?? ''), newPassword: String(form.get('newPassword') ?? '') });
  if (!parsed.success) return { error: 'Use at least 8 characters.' };
  const { data, error } = await authCall<Session | null>('/password', parsed.data);
  if (error) return { error };
  if (data) await keep(data);
  return { done: true };
}

export async function signOutEverywhere(): Promise<AuthState> {
  const { data, error } = await authCall<Session>('/sign-out-everywhere', {});
  if (!data) return { error };
  await keep(data);
  return { done: true };
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const values = { email: text(form, 'email'), fullName: text(form, 'fullName'), phone: text(form, 'phone') };
  const parsed = schemas.SignUpBody.safeParse({
    ...values,
    phone: values.phone || undefined,
    password: String(form.get('password') ?? ''),
    role: form.get('role') === 'vendor' ? 'vendor' : 'customer',
  });
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { fields, values };
  }
  // People never see this field. Programs that fill in every field do.
  if (text(form, 'company_url')) return { error: 'That did not work. Try again.', values };
  const { data, error } = await authCall<Session>('/signup', parsed.data);
  if (!data) return { error, values };
  const opened = await openSession(data);
  if (!opened.role) return { error: opened.error, values };
  redirect(safeNext(form.get('next')) ?? WORKSPACE[opened.role].href);
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/');
}
