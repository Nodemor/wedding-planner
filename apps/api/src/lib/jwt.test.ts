import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createSupabaseVerifier } from './jwt';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const SECRET = 'super-secret-jwt-token-with-at-least-32-characters-long';
const key = new TextEncoder().encode(SECRET);

function sign(claims: Record<string, unknown>, opts: { issuer?: string; audience?: string; expires?: string } = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('2b7e1516-28ae-4d2a-9f6c-0f1e2d3c4b5a')
    .setIssuer(opts.issuer ?? `${SUPABASE_URL}/auth/v1`)
    .setAudience(opts.audience ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(opts.expires ?? '1h')
    .sign(key);
}

describe('createSupabaseVerifier (HS256)', () => {
  const verify = createSupabaseVerifier({ supabaseUrl: SUPABASE_URL, jwtSecret: SECRET });

  it('accepts a valid access token', async () => {
    const token = await sign({ email: 'couple@example.test', role: 'authenticated' });
    await expect(verify(token)).resolves.toEqual({
      userId: '2b7e1516-28ae-4d2a-9f6c-0f1e2d3c4b5a',
      email: 'couple@example.test',
    });
  });

  it('rejects the anon key (wrong audience)', async () => {
    await expect(verify(await sign({ role: 'anon' }, { audience: 'anon' }))).rejects.toThrow();
  });

  it('rejects tokens from another project', async () => {
    await expect(verify(await sign({}, { issuer: 'https://other.supabase.co/auth/v1' }))).rejects.toThrow();
  });

  it('rejects expired tokens', async () => {
    await expect(verify(await sign({}, { expires: '-1m' }))).rejects.toThrow();
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('x')
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('a-completely-different-secret-of-32-chars!'));
    await expect(verify(forged)).rejects.toThrow();
  });

  it('refuses HS256 tokens when no secret is configured', async () => {
    const noSecret = createSupabaseVerifier({ supabaseUrl: SUPABASE_URL });
    await expect(noSecret(await sign({}))).rejects.toThrow(/SUPABASE_JWT_SECRET/);
  });
});
