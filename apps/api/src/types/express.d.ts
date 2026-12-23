import type { AuthContext } from '../middleware/auth';
import type { Repos } from '../repos';

declare global {
  namespace Express {
    interface Request {
      /** Set when a valid bearer token was sent. */
      auth?: AuthContext;
      /** Data access scoped to the caller (anonymous when auth is unset). */
      repos: Repos;
    }
  }
}

export {};
