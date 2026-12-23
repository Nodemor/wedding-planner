import type { Session } from '@wedding/shared';

/** The Express API as this server reaches it. In Docker that is the private network, not the public URL. */
export const API_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1';

export const SESSION_COOKIE = 'wp_session';

/** HttpOnly, so page scripts never see the tokens. */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  // Browsers drop Secure cookies on plain http, which is how a VPS runs before TLS is set up.
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
  maxAge: 60 * 60 * 24 * 30,
} as const;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const packSession = (session: Session): string => Buffer.from(JSON.stringify(session)).toString('base64url');

export function readSession(value: string | undefined): Session | null {
  if (!value) return null;
  try {
    const s = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<Session>;
    return s.accessToken && s.refreshToken && s.expiresAt ? (s as Session) : null;
  } catch {
    return null;
  }
}
