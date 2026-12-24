import type { Session } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { createSupabaseVerifier } from '../lib/jwt';
import type { AuthService } from './service';

interface GoTrueSession {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
}

/** Supabase Auth over its REST API. Used when SUPABASE_URL is set. */
export function supabaseAuth(opts: { url: string; anonKey: string; jwtSecret?: string; fetch?: typeof fetch }): AuthService {
  const base = `${opts.url.replace(/\/+$/, '')}/auth/v1`;
  const doFetch = opts.fetch ?? fetch;

  async function call(method: string, path: string, body: unknown, token?: string): Promise<GoTrueSession> {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: { apikey: opts.anonKey, 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? opts.anonKey}` },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as GoTrueSession & { error_code?: string; msg?: string };
    if (res.ok) return json;
    if (json.error_code === 'user_already_exists') {
      throw new HttpError(409, 'email_taken', 'An account with this email already exists. Sign in instead.');
    }
    if (json.error_code === 'invalid_credentials') {
      throw new HttpError(401, 'invalid_credentials', 'That email and password do not match an account.');
    }
    if (res.status >= 500) throw new HttpError(502, 'auth_unavailable', 'Sign-in is not available right now. Try again shortly.');
    throw new HttpError(res.status, json.error_code ?? 'auth_failed', json.msg ?? 'Sign-in failed.');
  }

  const toSession = (s: GoTrueSession): Session => {
    if (!s.access_token || !s.refresh_token) {
      throw new HttpError(403, 'confirm_email', 'Check your email and confirm your address, then sign in.');
    }
    return {
      accessToken: s.access_token,
      refreshToken: s.refresh_token,
      expiresAt: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600),
    };
  };

  return {
    async signUp({ email, password, role, fullName, phone }) {
      return toSession(await call('POST', '/signup', { email, password, data: { role, full_name: fullName, phone } }));
    },
    async signIn(email, password) {
      return toSession(await call('POST', '/token?grant_type=password', { email, password }));
    },
    async refresh(refreshToken) {
      return toSession(await call('POST', '/token?grant_type=refresh_token', { refresh_token: refreshToken }));
    },
    async changePassword({ token, email }, current, next) {
      if (!email) throw new HttpError(400, 'no_email', 'This account has no email address.');
      try {
        await call('POST', '/token?grant_type=password', { email, password: current });
      } catch {
        throw new HttpError(400, 'wrong_password', 'Your current password is not right.');
      }
      await call('PUT', '/user', { password: next }, token);
      return null;
    },
    verify: createSupabaseVerifier({ supabaseUrl: opts.url, jwtSecret: opts.jwtSecret }),
  };
}
