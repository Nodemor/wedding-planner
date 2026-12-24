import type { Request, RequestHandler } from 'express';
import { HttpError } from '../lib/errors';

const isLoopback = (ip: string) => ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');

/**
 * At most `max` requests per window for one visitor (their address, or their account with
 * `by: 'user'`). In memory, which is right for one API process.
 * The website passes the visitor's address on. Requests from this machine itself are not counted.
 */
export function rateLimit(opts: { max: number; minutes: number; by?: 'ip' | 'user'; message?: string }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const windowMs = opts.minutes * 60_000;
  const keyOf = (req: Request) => {
    if (opts.by === 'user' && req.auth) return req.auth.userId;
    const ip = req.ip ?? '';
    if (!ip || isLoopback(ip)) return null;
    // One IPv6 customer usually has a whole /64.
    return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
  };
  return (req, res, next) => {
    const key = keyOf(req);
    if (!key) return next();
    const now = Date.now();
    if (hits.size > 20_000) for (const [k, h] of hits) if (h.resetAt < now) hits.delete(k);
    let hit = hits.get(key);
    if (!hit || hit.resetAt < now) hits.set(key, (hit = { count: 0, resetAt: now + windowMs }));
    hit.count += 1;
    if (hit.count > opts.max) {
      res.setHeader('Retry-After', Math.ceil((hit.resetAt - now) / 1000));
      throw new HttpError(429, 'too_many_requests', opts.message ?? 'That is a lot of requests. Wait a few minutes and try again.');
    }
    next();
  };
}
