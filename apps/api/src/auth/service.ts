import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { jwtVerify, SignJWT } from 'jose';
import type { Session, schemas } from '@wedding/shared';
import type { z } from 'zod';
import type { Database } from '../db/client';
import { HttpError } from '../lib/errors';
import type { TokenVerifier } from '../lib/jwt';

export type SignUpInput = z.output<typeof schemas.SignUpBody>;

/** Accounts and sessions. `localAuth` stores passwords in our own database; `supabaseAuth` uses Supabase Auth. */
export interface AuthService {
  signUp(input: SignUpInput): Promise<Session>;
  signIn(email: string, password: string): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  changePassword(ctx: { userId: string; token: string; email?: string }, current: string, next: string): Promise<void>;
  verify: TokenVerifier;
}

const scrypt = promisify<string, Buffer, number, { N: number; r: number; p: number; maxmem: number }, Buffer>(scryptCb);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 32, COST);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? '').split('$');
  // Hash something even when there is no such user, so timing does not reveal who has an account.
  const expected = scheme === 'scrypt' && salt && key ? Buffer.from(key, 'base64') : randomBytes(32);
  const actual = await scrypt(password.normalize('NFKC'), Buffer.from(salt ?? 'none', 'base64'), 32, COST);
  return scheme === 'scrypt' && timingSafeEqual(actual, expected);
}

const badCredentials = () => new HttpError(401, 'invalid_credentials', 'That email and password do not match an account.');
const expired = () => new HttpError(401, 'invalid_token', 'Your session is invalid or expired.');

const ISSUER = 'wedding-platform';
const ACCESS_SECONDS = 60 * 60;
const REFRESH_SECONDS = 60 * 60 * 24 * 30;

interface UserRow {
  id: string;
  email: string;
  encrypted_password: string | null;
}

/** Slows down password guessing: ten wrong tries per email, then a wait. Per process, in memory. */
function createThrottle(max = 10, windowMs = 15 * 60_000) {
  const failures = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key: string) {
      const f = failures.get(key);
      if (f && f.resetAt < Date.now()) failures.delete(key);
      else if (f && f.count >= max) {
        throw new HttpError(429, 'too_many_attempts', 'Too many wrong passwords. Wait 15 minutes and try again.');
      }
    },
    fail(key: string) {
      if (failures.size > 10_000) failures.clear();
      const f = failures.get(key);
      if (f) f.count += 1;
      else failures.set(key, { count: 1, resetAt: Date.now() + windowMs });
    },
    clear: (key: string) => failures.delete(key),
  };
}

export async function localAuth(db: Database, configuredSecret?: string): Promise<AuthService> {
  const owner = { kind: 'owner' } as const;
  // Without AUTH_SECRET the database keeps its own, so sessions survive a restart.
  const secretText =
    configuredSecret ??
    (await db.as(owner, async (tx) => {
      await tx.rows(
        `insert into app_meta.settings (key, value) values ('auth_secret', $1) on conflict (key) do nothing returning key`,
        [randomBytes(32).toString('hex')],
      );
      return (await tx.one<{ value: string }>(`select value from app_meta.settings where key = 'auth_secret'`))!.value;
    }));
  const secret = new TextEncoder().encode(secretText);
  const throttle = createThrottle();

  // Changing the password changes this, which ends every other session at its next refresh.
  const stamp = (user: UserRow) => createHash('sha256').update(user.encrypted_password ?? '').digest('base64url').slice(0, 16);

  const sign = (claims: Record<string, unknown>, sub: string, audience: string, seconds: number, now: number) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(sub)
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setIssuedAt(now)
      .setExpirationTime(now + seconds)
      .sign(secret);

  async function sessionFor(user: UserRow): Promise<Session> {
    const now = Math.floor(Date.now() / 1000);
    return {
      accessToken: await sign({ email: user.email }, user.id, 'authenticated', ACCESS_SECONDS, now),
      refreshToken: await sign({ st: stamp(user) }, user.id, 'refresh', REFRESH_SECONDS, now),
      expiresAt: now + ACCESS_SECONDS,
    };
  }

  const findBy = (column: 'email' | 'id', value: string) =>
    db.as(owner, (tx) => tx.one<UserRow>(`select id, email, encrypted_password from auth.users where ${column}::text = $1`, [value]));

  return {
    async signUp(input) {
      const hash = await hashPassword(input.password);
      const meta = { role: input.role, full_name: input.fullName, phone: input.phone };
      const user = await db.as(owner, (tx) =>
        tx.one<UserRow>(
          `insert into auth.users (email, encrypted_password, raw_user_meta_data, last_sign_in_at)
           values ($1, $2, $3::jsonb, now()) on conflict (email) do nothing
           returning id, email, encrypted_password`,
          [input.email, hash, JSON.stringify(meta)],
        ),
      );
      if (!user) throw new HttpError(409, 'email_taken', 'An account with this email already exists. Sign in instead.');
      return sessionFor(user);
    },

    async signIn(email, password) {
      throttle.check(email);
      const user = await findBy('email', email);
      if (!(await checkPassword(password, user?.encrypted_password ?? null)) || !user) {
        throttle.fail(email);
        throw badCredentials();
      }
      throttle.clear(email);
      await db.as(owner, (tx) => tx.rows('update auth.users set last_sign_in_at = now() where id = $1 returning id', [user.id]));
      return sessionFor(user);
    },

    async refresh(refreshToken) {
      let sub: string | undefined;
      let st: unknown;
      try {
        const { payload } = await jwtVerify(refreshToken, secret, { issuer: ISSUER, audience: 'refresh', algorithms: ['HS256'] });
        sub = payload.sub;
        st = payload.st;
      } catch {
        throw expired();
      }
      const user = sub ? await findBy('id', sub) : null;
      if (!user || stamp(user) !== st) throw expired();
      return sessionFor(user);
    },

    async changePassword({ userId }, current, next) {
      const user = await findBy('id', userId);
      if (!user || !(await checkPassword(current, user.encrypted_password))) {
        throw new HttpError(400, 'wrong_password', 'Your current password is not right.');
      }
      const hash = await hashPassword(next);
      await db.as(owner, (tx) => tx.rows('update auth.users set encrypted_password = $2 where id = $1 returning id', [userId, hash]));
    },

    async verify(token) {
      const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience: 'authenticated', algorithms: ['HS256'] });
      if (!payload.sub) throw new Error('Token has no subject');
      return { userId: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined };
    },
  };
}
