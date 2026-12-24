import { NextResponse, type NextRequest } from 'next/server';
import type { Session } from '@wedding/shared';
import { API_URL, packSession, readSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from './lib/server/session';

const PRIVATE = /^\/(plan|studio|admin|account)(\/|$)/;
const DEV = process.env.NODE_ENV === 'development';

/**
 * Only scripts with this request's nonce run, so markup that slips into a page can't run any.
 * Styles allow inline because the motion libraries write style attributes. Photos may be hosted elsewhere.
 */
const policy = (nonce: string) =>
  [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https:`,
    `connect-src 'self'${DEV ? ' ws:' : ''}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `frame-ancestors 'none'`,
    // The card form is posted to the payment gateway.
    `form-action 'self' https://*.payhere.lk`,
  ].join('; ');

/**
 * Runs before every page. Keeps sessions fresh by swapping a nearly expired access token for a new
 * one, sends signed-out visitors from private pages to sign in, and sets the content security
 * policy. The API and Postgres decide what anyone may actually see.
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

  if (changed && fresh) request.cookies.set(SESSION_COOKIE, packSession(fresh));
  else if (changed) request.cookies.delete(SESSION_COOKIE);
  const csp = policy(btoa(crypto.randomUUID()));
  // Next reads the nonce from the request and puts it on its own scripts.
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  // Only once the site is on https, or browsers could no longer open it.
  if (process.env.COOKIE_SECURE === 'true') response.headers.set('Strict-Transport-Security', 'max-age=31536000');
  if (changed && fresh) response.cookies.set(SESSION_COOKIE, packSession(fresh), SESSION_COOKIE_OPTIONS);
  else if (changed) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  matcher: ['/((?!_next/|media/|icon|favicon|.*\\.(?:webp|png|svg|ico)$).*)'],
};
