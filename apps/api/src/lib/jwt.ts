import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from 'jose';

export interface VerifiedToken {
  userId: string;
  email?: string;
}

export type TokenVerifier = (token: string) => Promise<VerifiedToken>;

/**
 * Verifies Supabase access tokens locally (no network call per request).
 *  - Asymmetric keys (ES256/RS256): checked against the project's JWKS, cached by jose.
 *  - Legacy HS256: checked with SUPABASE_JWT_SECRET.
 */
export function createSupabaseVerifier(opts: { supabaseUrl: string; jwtSecret?: string }): TokenVerifier {
  const issuer = `${opts.supabaseUrl.replace(/\/+$/, '')}/auth/v1`;
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const secret = opts.jwtSecret ? new TextEncoder().encode(opts.jwtSecret) : undefined;

  return async (token) => {
    const { alg } = decodeProtectedHeader(token);
    let payload: JWTPayload;

    if (alg === 'HS256') {
      if (!secret) throw new Error('Received an HS256 token but SUPABASE_JWT_SECRET is not set');
      ({ payload } = await jwtVerify(token, secret, {
        issuer,
        audience: 'authenticated',
        algorithms: ['HS256'],
      }));
    } else {
      ({ payload } = await jwtVerify(token, jwks, {
        issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
      }));
    }

    if (!payload.sub) throw new Error('Token has no subject');
    return { userId: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined };
  };
}
