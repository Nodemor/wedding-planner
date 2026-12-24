import type { RequestHandler } from 'express';
import type { Database } from '../db/client';

/** Changes worth remembering, matched on method and path. The first match wins. */
const ACTIONS: [method: string, path: RegExp, label: string][] = [
  ['PATCH', /^\/admin\/users\/[^/]+\/role$/, 'Changed someone’s role'],
  ['PATCH', /^\/admin\/categories\//, 'Opened or closed a category'],
  ['PUT', /^\/admin\/settings$/, 'Changed connection settings'],
  ['POST', /^\/admin\/settings\//, 'Sent a test message'],
  ['POST', /^\/admin\/payments\/[^/]+\/settle$/, 'Marked commission as collected'],
  ['POST', /^\/admin\/orders\/[^/]+\/close$/, 'Closed a payment that needed a look'],
  ['DELETE', /^\/admin\/reviews\//, 'Removed a review'],
  ['POST', /^\/payments\/transfers\/[^/]+\/review$/, 'Checked a bank transfer'],
  ['POST', /^\/bookings\/[^/]+\/payments$/, 'Recorded a payment'],
  ['POST', /^\/bookings\/[^/]+\/cancel$/, 'Cancelled a booking'],
  ['POST', /^\/bookings\/[^/]+\/respond$/, 'Answered a request for a vendor'],
  ['PATCH', /^\/vendors\/[^/]+\/verification$/, 'Changed a vendor’s verification'],
  ['PATCH', /^\/vendors\/[^/]+\/admin$/, 'Changed a vendor’s placement or commission'],
];

export function createAudit(db: Database) {
  const audit = {
    /** Never makes the request that caused it fail. */
    record(entry: { actorId?: string | null; action: string; detail?: string | null; ip?: string | null }): void {
      void db
        .as({ kind: 'service' }, (tx) =>
          tx.rows('insert into public.audit_log (actor_id, action, detail, ip) values ($1::uuid, $2, $3, $4) returning id', [entry.actorId ?? null, entry.action, entry.detail?.slice(0, 300) ?? null, entry.ip ?? null]),
        )
        .catch((err) => console.error('[audit] could not record', entry.action, err));
    },
    /** Records what agents and admins change, once it has worked. */
    staff: ((req, res, next) => {
      const role = req.auth?.role;
      if (req.method === 'GET' || (role !== 'admin' && role !== 'agent')) return next();
      const path = req.originalUrl.split('?')[0]!.replace(/^\/api\/v1/, '');
      const match = ACTIONS.find(([method, pattern]) => method === req.method && pattern.test(path));
      if (match) {
        const { userId } = req.auth!;
        res.on('finish', () => {
          if (res.statusCode < 400) audit.record({ actorId: userId, action: match[2], detail: res.locals.audit ?? path, ip: req.ip });
        });
      }
      next();
    }) satisfies RequestHandler,
  };
  return audit;
}
export type Audit = ReturnType<typeof createAudit>;
