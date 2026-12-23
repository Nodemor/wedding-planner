import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { UserRole } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import type { TokenVerifier } from '../lib/jwt';
import type { RepoFactory } from '../repos';

export interface AuthContext {
  userId: string;
  role: UserRole;
  token: string;
  email?: string;
}

/**
 * Reads an optional `Authorization: Bearer <access token>` header.
 *  - No header: anonymous; req.repos act as the `anon` role.
 *  - Valid token: req.auth is set and req.repos act as that user, so RLS applies.
 *  - Bad token: 401.
 *
 * Role checks in routes are a fast, friendly first line. Postgres RLS and the SQL
 * booking functions are the real enforcement.
 */
export function authenticate(verify: TokenVerifier, repoFactory: RepoFactory): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header) {
      req.repos = repoFactory();
      return next();
    }

    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match?.[1]) throw new HttpError(401, 'invalid_authorization_header', 'Expected "Bearer <token>".');
    const token = match[1];

    let userId: string;
    let email: string | undefined;
    try {
      ({ userId, email } = await verify(token));
    } catch {
      throw new HttpError(401, 'invalid_token', 'Your session is invalid or expired.');
    }

    const repos = repoFactory(userId);
    const role = await repos.profiles.getRole(userId);
    if (!role) throw new HttpError(401, 'profile_not_found', 'No profile exists for this account.');

    req.auth = { userId, role, token, email };
    req.repos = repos;
    next();
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.auth) throw new HttpError(401, 'authentication_required', 'Sign in to continue.');
  next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw new HttpError(401, 'authentication_required', 'Sign in to continue.');
    if (!roles.includes(req.auth.role)) {
      throw new HttpError(403, 'forbidden', `This action needs one of these roles: ${roles.join(', ')}.`);
    }
    next();
  };
}

/** The signed-in user; use after requireAuth/requireRole. */
export function currentUser(req: Request): AuthContext {
  if (!req.auth) throw new HttpError(401, 'authentication_required', 'Sign in to continue.');
  return req.auth;
}

export const isStaff = (req: Request) => req.auth?.role === 'agent' || req.auth?.role === 'admin';
