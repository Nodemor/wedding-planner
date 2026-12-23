import { NextResponse, type NextRequest } from 'next/server';
import type { Session } from '@wedding/shared';
import { API_URL, packSession, readSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from './lib/server/session';

const PRIVATE = /^\/(plan|studio|admin|account)(\/|$)/;

/**
 * Keeps sessions fresh: swaps a nearly expired access token for a new one before the page
 * renders. Also sends signed-out visitors from private pages to sign in. This is a courtesy;
 * the API and Postgres decide what anyone may actually see.
 */
export async function proxy(request: NextRequest) {
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname, search } = request.nextUrl;

  let fresh: Session | null = session;
  let changed = false;
  if (session && session.expiresAt - 60 < Date.now() / 1000) {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      if (res.ok) {
        fresh = (await res.json()).data as Session;
        changed = true;
      } else if (res.status === 401) {
        fresh = null;
        changed = true;
      }
    } catch {
      // The API is down. Keep the session; the page will say what is wrong.
    }
  }

  if (!fresh && PRIVATE.test(pathname)) {
    const url = new URL('/signin', request.url);
    url.searchParams.set('next', pathname + search);
    const redirect = NextResponse.redirect(url);
    if (changed) redirect.cookies.delete(SESSION_COOKIE);
    return redirect;
  }

  if (!changed) return NextResponse.next();
  if (fresh) request.cookies.set(SESSION_COOKIE, packSession(fresh));
  else request.cookies.delete(SESSION_COOKIE);
  const response = NextResponse.next({ request: { headers: request.headers } });
  if (fresh) response.cookies.set(SESSION_COOKIE, packSession(fresh), SESSION_COOKIE_OPTIONS);
  else response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  matcher: ['/((?!_next/|media/|icon|favicon|.*\\.(?:webp|png|svg|ico)$).*)'],
};
