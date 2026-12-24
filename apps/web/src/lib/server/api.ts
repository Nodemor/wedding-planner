import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Profile, SiteMeta, UserRole } from '@wedding/shared';
import { WORKSPACE } from '@/lib/site';
import { API_URL, ApiError, readSession, SESSION_COOKIE } from './session';
import { visitorHeaders } from './visitor';

/** Reads from the Express API as the signed-in person (or anonymously). Server components only. */
export async function api<T>(path: string): Promise<T> {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  const res = await fetch(`${API_URL}${path}`, {
    headers: { ...visitorHeaders(await headers()), ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}) },
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code: string; message: string } } | null;
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? 'api_error', json?.error?.message ?? 'The booking service did not answer.');
  return json?.data as T;
}

/** Like `api`, but a missing or hidden record is null. */
export async function apiOrNull<T>(path: string): Promise<T | null> {
  try {
    return await api<T>(path);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

export type Me = Profile & { email: string; unread: number };

/** The signed-in person, or null. A session the API no longer accepts counts as signed out. */
export const getMe = cache(async (): Promise<Me | null> => {
  if (!readSession((await cookies()).get(SESSION_COOKIE)?.value)) return null;
  try {
    return await api<Me>('/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
});

/** How the site is set up: demo data, contact details, what the chat and password reset can do. */
export const getSiteMeta = cache(() => api<SiteMeta>('/catalog/meta'));

/** Sends people who should not be here to sign in, or to their own workspace. */
export async function requireRole(...roles: UserRole[]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/signin');
  if (!roles.includes(me.role)) redirect(WORKSPACE[me.role].href);
  return me;
}
