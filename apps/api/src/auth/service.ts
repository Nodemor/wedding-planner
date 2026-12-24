import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { jwtVerify, SignJWT } from 'jose';
import type { Session, schemas, TwoStepState } from '@wedding/shared';
import type { z } from 'zod';
import type { Database } from '../db/client';
import { HttpError } from '../lib/errors';
import type { TokenVerifier } from '../lib/jwt';
import { createVault } from '../lib/vault';
import { checkTotp, newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, totpUri } from './totp';

export type SignUpInput = z.output<typeof schemas.SignUpBody>;

/** What signing in gives back: a session, or a question for the code from the person's phone. */
export type SignInResult = Session | { challenge: string };

/** Accounts and sessions. `localAuth` stores passwords in our own database; `supabaseAuth` uses Supabase Auth. */
export interface AuthService {
  signUp(input: SignUpInput): Promise<Session>;
  signIn(email: string, password: string): Promise<SignInResult>;
  refresh(refreshToken: string): Promise<Session>;
  /** Ends every other session. Returns a new one for this device, where the service can. */
  changePassword(ctx: { userId: string; token: string; email?: string }, current: string, next: string): Promise<Session | null>;
  verify: TokenVerifier;
  /** Only for accounts in our own database. Supabase Auth has its own versions of these. */
  local?: LocalAccounts;
}

export interface LocalAccounts {
  signInWithCode(challenge: string, code: string): Promise<{ userId: string; session: Session }>;
  signOutEverywhere(userId: string): Promise<Session>;
  /** A single-use token for the emailed link, or null when nobody has that address. */
  startReset(email: string): Promise<{ token: string; name: string | null } | null>;
  finishReset(token: string, password: string): Promise<{ userId: string }>;
  twoStep(userId: string): Promise<TwoStepState>;
  startTwoStep(userId: string): Promise<{ secret: string; uri: string }>;
  confirmTwoStep(userId: string, code: string): Promise<{ recoveryCodes: string[] }>;
  stopTwoStep(userId: string, password: string): Promise<void>;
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
// Short, because a session that was ended elsewhere stops at its next refresh.
const ACCESS_SECONDS = 60 * 15;
const REFRESH_SECONDS = 60 * 60 * 24 * 30;
const CHALLENGE_SECONDS = 60 * 5;
const RESET_MINUTES = 45;
const sha256 = (s: string) => createHash('sha256').update(s).digest('base64url');

interface UserRow {
  id: string;
  email: string;
  encrypted_password: string | null;
  session_version: number;
}

/** Slows down password guessing: ten wrong tries per account, then a wait. Per process, in memory. */
function createThrottle(max = 10, windowMs = 15 * 60_000) {
  const failures = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key: string) {
      const f = failures.get(key);
      if (f && f.resetAt < Date.now()) failures.delete(key);
      else if (f && f.count >= max) {
        throw new HttpError(429, 'too_many_attempts', 'Too many wrong tries. Wait 15 minutes and try again.');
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

/** The server's own secret: AUTH_SECRET, or one the database generates and keeps, so sessions survive a restart. */
export async function serverSecret(db: Database, configured?: string): Promise<string> {
  if (configured) return configured;
  return db.as({ kind: 'owner' }, async (tx) => {
    await tx.rows(
      `insert into app_meta.settings (key, value) values ('auth_secret', $1) on conflict (key) do nothing returning key`,
      [randomBytes(32).toString('hex')],
    );
    return (await tx.one<{ value: string }>(`select value from app_meta.settings where key = 'auth_secret'`))!.value;
  });
}

export async function localAuth(db: Database, configuredSecret?: string, appName = 'Wedding Platform'): Promise<AuthService> {
  const owner = { kind: 'owner' } as const;
  const secretText = await serverSecret(db, configuredSecret);
  const secret = new TextEncoder().encode(secretText);
  const vault = createVault(secretText, 'two-step');
  const throttle = createThrottle();

  // Part of every refresh token. A new password or a raised session version ends the sessions before it.
  const stamp = (user: UserRow) => sha256(`${user.encrypted_password ?? ''}:${user.session_version}`).slice(0, 16);

  const sign = (claims: Record<string, unknown>, sub: string, audience: string, seconds: number, now = Math.floor(Date.now() / 1000)) =>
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
    db.as(owner, (tx) =>
      tx.one<UserRow>(
        `select u.id, u.email, u.encrypted_password, coalesce(s.session_version, 1) as session_version
         from auth.users u left join public.account_security s on s.user_id = u.id where u.${column}::text = $1`,
        [value],
      ),
    );

  /** The user a token of this kind belongs to, if it is still good. */
  async function userFor(token: string, audience: 'refresh' | 'two-step'): Promise<UserRow> {
    let sub: string | undefined;
    let st: unknown;
    try {
      const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience, algorithms: ['HS256'] });
      sub = payload.sub;
      st = payload.st;
    } catch {
      throw expired();
    }
    const user = sub ? await findBy('id', sub) : null;
    if (!user || stamp(user) !== st) throw expired();
    return user;
  }

  const setPassword = async (userId: string, password: string) => {
    const hash = await hashPassword(password);
    await db.as(owner, (tx) => tx.rows('update auth.users set encrypted_password = $2 where id = $1 returning id', [userId, hash]));
  };
  const securityOf = (userId: string) =>
    db.as(owner, (tx) =>
      tx.one<{ totp_secret: string | null; totp_enabled_at: string | null; recovery_codes: string[] }>(
        'select totp_secret, totp_enabled_at, recovery_codes from public.account_security where user_id = $1::uuid',
        [userId],
      ),
    );

  /** True once per code: the time step is remembered, and a recovery code is used up. */
  async function useCode(userId: string, code: string): Promise<boolean> {
    const row = await securityOf(userId);
    const totpSecret = row?.totp_secret ? vault.open(userId, row.totp_secret) : null;
    const step = totpSecret ? checkTotp(totpSecret, code) : null;
    if (step !== null) {
      return Boolean(
        await db.as(owner, (tx) =>
          tx.one(
            `update public.account_security set totp_last_step = $2::bigint
             where user_id = $1::uuid and (totp_last_step is null or totp_last_step < $2::bigint) returning user_id`,
            [userId, step],
          ),
        ),
      );
    }
    const recovery = normalizeRecoveryCode(code);
    if (!recovery || !row?.totp_enabled_at) return false;
    return Boolean(
      await db.as(owner, (tx) =>
        tx.one(
          `update public.account_security set recovery_codes = array_remove(recovery_codes, $2)
           where user_id = $1::uuid and $2 = any (recovery_codes) returning user_id`,
          [userId, sha256(recovery)],
        ),
      ),
    );
  }

  const wrongCode = () => new HttpError(400, 'wrong_code', 'That code is not right. Codes change every 30 seconds.');
  const markSignedIn = (userId: string) =>
    db.as(owner, (tx) => tx.rows('update auth.users set last_sign_in_at = now() where id = $1 returning id', [userId]));

  return {
    async signUp(input) {
      const hash = await hashPassword(input.password);
      const meta = { role: input.role, full_name: input.fullName, phone: input.phone };
      const user = await db.as(owner, (tx) =>
        tx.one<Omit<UserRow, 'session_version'>>(
          `insert into auth.users (email, encrypted_password, raw_user_meta_data, last_sign_in_at)
           values ($1, $2, $3::jsonb, now()) on conflict (email) do nothing
           returning id, email, encrypted_password`,
          [input.email, hash, JSON.stringify(meta)],
        ),
      );
      if (!user) throw new HttpError(409, 'email_taken', 'An account with this email already exists. Sign in instead.');
      return sessionFor({ ...user, session_version: 1 });
    },

    async signIn(email, password) {
      throttle.check(email);
      const user = await findBy('email', email);
      if (!(await checkPassword(password, user?.encrypted_password ?? null)) || !user) {
        throttle.fail(email);
        throw badCredentials();
      }
      throttle.clear(email);
      if ((await securityOf(user.id))?.totp_enabled_at) {
        return { challenge: await sign({ st: stamp(user) }, user.id, 'two-step', CHALLENGE_SECONDS) };
      }
      await markSignedIn(user.id);
      return sessionFor(user);
    },

    async refresh(refreshToken) {
      return sessionFor(await userFor(refreshToken, 'refresh'));
    },

    async changePassword({ userId }, current, next) {
      const user = await findBy('id', userId);
      throttle.check(`password:${userId}`);
      if (!user || !(await checkPassword(current, user.encrypted_password))) {
        throttle.fail(`password:${userId}`);
        throw new HttpError(400, 'wrong_password', 'Your current password is not right.');
      }
      await setPassword(userId, next);
      return sessionFor((await findBy('id', userId))!);
    },

    async verify(token) {
      const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience: 'authenticated', algorithms: ['HS256'] });
      if (!payload.sub) throw new Error('Token has no subject');
      return { userId: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined };
    },

    local: {
      async signInWithCode(challenge, code) {
        const user = await userFor(challenge, 'two-step').catch(() => {
          throw new HttpError(401, 'challenge_expired', 'That took too long. Enter your password again.');
        });
        const key = `code:${user.id}`;
        throttle.check(key);
        if (!(await useCode(user.id, code))) {
          throttle.fail(key);
          throw wrongCode();
        }
        throttle.clear(key);
        await markSignedIn(user.id);
        return { userId: user.id, session: await sessionFor(user) };
      },

      async signOutEverywhere(userId) {
        await db.as(owner, (tx) =>
          tx.rows(
            `insert into public.account_security (user_id, session_version) values ($1::uuid, 2)
             on conflict (user_id) do update set session_version = account_security.session_version + 1 returning user_id`,
            [userId],
          ),
        );
        return sessionFor((await findBy('id', userId))!);
      },

      async startReset(email) {
        const token = randomBytes(32).toString('base64url');
        return db.as(owner, async (tx) => {
          const user = await tx.one<{ id: string; full_name: string | null }>(
            'select p.id, p.full_name from auth.users u join public.profiles p on p.id = u.id where u.email = $1',
            [email],
          );
          if (!user) return null;
          // Only the newest link works.
          await tx.rows('delete from public.password_resets where user_id = $1::uuid returning user_id', [user.id]);
          await tx.rows(
            `insert into public.password_resets (token_hash, user_id, expires_at) values ($1, $2::uuid, now() + make_interval(mins => $3::int)) returning user_id`,
            [sha256(token), user.id, RESET_MINUTES],
          );
          return { token, name: user.full_name };
        });
      },

      async finishReset(token, password) {
        const row = await db.as(owner, (tx) =>
          tx.one<{ user_id: string }>('delete from public.password_resets where token_hash = $1 and expires_at > now() returning user_id', [sha256(token)]),
        );
        if (!row) throw new HttpError(400, 'reset_link_expired', 'This link has been used or is too old. Ask for a new one.');
        await setPassword(row.user_id, password);
        const user = await findBy('id', row.user_id);
        if (user) throttle.clear(user.email);
        return { userId: row.user_id };
      },

      async twoStep(userId) {
        const row = await securityOf(userId);
        const enabled = Boolean(row?.totp_enabled_at);
        return { available: true, enabled, recoveryCodesLeft: enabled ? row!.recovery_codes.length : 0 };
      },

      async startTwoStep(userId) {
        const user = (await findBy('id', userId))!;
        const plain = newTotpSecret();
        const row = await db.as(owner, (tx) =>
          tx.one(
            `insert into public.account_security (user_id, totp_secret) values ($1::uuid, $2)
             on conflict (user_id) do update set totp_secret = excluded.totp_secret, totp_last_step = null
               where account_security.totp_enabled_at is null returning user_id`,
            [userId, vault.seal(userId, plain)],
          ),
        );
        if (!row) throw new HttpError(409, 'two_step_already_on', 'Two-step sign-in is already on.');
        return { secret: plain, uri: totpUri(plain, user.email, appName) };
      },

      async confirmTwoStep(userId, code) {
        const key = `code:${userId}`;
        throttle.check(key);
        if ((await securityOf(userId))?.totp_enabled_at) throw new HttpError(409, 'two_step_already_on', 'Two-step sign-in is already on.');
        if (!(await useCode(userId, code))) {
          throttle.fail(key);
          throw wrongCode();
        }
        const codes = newRecoveryCodes();
        await db.as(owner, (tx) =>
          tx.rows(
            `update public.account_security set totp_enabled_at = now(), recovery_codes = array(select jsonb_array_elements_text($2::jsonb))
             where user_id = $1::uuid returning user_id`,
            [userId, JSON.stringify(codes.map((c) => sha256(normalizeRecoveryCode(c)!)))],
          ),
        );
        return { recoveryCodes: codes };
      },

      async stopTwoStep(userId, password) {
        const key = `password:${userId}`;
        throttle.check(key);
        const user = await findBy('id', userId);
        if (!user || !(await checkPassword(password, user.encrypted_password))) {
          throttle.fail(key);
          throw new HttpError(400, 'wrong_password', 'That is not your password.');
        }
        await db.as(owner, (tx) =>
          tx.rows(
            `update public.account_security set totp_secret = null, totp_enabled_at = null, totp_last_step = null, recovery_codes = '{}'
             where user_id = $1::uuid returning user_id`,
            [userId],
          ),
        );
      },
    },
  };
}
