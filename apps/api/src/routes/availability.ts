import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { parse } from '../lib/validate';
import { requireRole } from '../middleware/auth';

/** Mounted at /listings/:id/availability */
export function availabilityRouter(): Router {
  const router = Router({ mergeParams: true });

  /**
   * Day-by-day calendar: available | held | blocked | booked.
   * `held` = another couple's request is waiting on the vendor. Who holds it is never revealed.
   */
  router.get('/', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { from, to } = parse(schemas.AvailabilityQuery, req.query);
    res.json({ data: await req.repos.availability.calendar(id, from, to) });
  });

  /** Vendor opens or blocks dates. Dates with a confirmed booking can't be changed here. */
  router.put('/', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { dates } = parse(schemas.SetAvailabilityBody, req.body);
    res.json({ data: await req.repos.availability.set(id, dates) });
  });

  return router;
}
