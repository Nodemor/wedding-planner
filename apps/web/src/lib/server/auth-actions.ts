'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { schemas, type Session, type UserRole } from '@wedding/shared';
import { WORKSPACE } from '@/lib/site';
import { API_URL, packSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from './session';

export interface AuthState {
  error?: string;
  /** Problems by field name. */
  fields?: Record<string, string>;
  /** Typed values, so a failed submit keeps them. Never the password. */
  values?: Record<string, string>;
}

async function startSession(path: string, body: unknown): Promise<{ error?: string; role?: UserRole }> {
  let session: Session;
  try {
    const res = await fetch(`${API_URL}/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error?.message ?? 'That did not work. Try again.' };
    session = json.data;
  } catch {
    return { error: 'The booking service is not running. Try again in a moment.' };
  }
  const me = await fetch(`${API_URL}/me`, { headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store' });
  if (!me.ok) return { error: 'Your account could not be opened. Try again.' };
  (await cookies()).set(SESSION_COOKIE, packSession(session), SESSION_COOKIE_OPTIONS);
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
  const { error, role } = await startSession('/login', parsed.data);
  if (error || !role) return { error, values };
  redirect(safeNext(form.get('next')) ?? WORKSPACE[role].href);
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
  const { error, role } = await startSession('/signup', parsed.data);
  if (error || !role) return { error, values };
  redirect(safeNext(form.get('next')) ?? WORKSPACE[role].href);
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/');
}
