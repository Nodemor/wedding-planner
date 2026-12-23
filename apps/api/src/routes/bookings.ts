import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import { fireAndForget, type Notifier } from '../services/notifier';

/**
 * Booking flow:
 *   couple requests listing -> (agent assigned) -> vendor has 24h -> accept: date locks, advance due
 *                                                                 -> decline/expire: agent swaps in a backup
 * Every state change runs in a Postgres function, so the rules hold even for direct DB clients.
 */
export function bookingsRouter(notifier: Notifier): Router {
  const router = Router();

  router.get('/', requireAuth, async (req, res) => {
    const q = parse(schemas.BookingListQuery, req.query);
    res.json(await req.repos.bookings.list(q));
  });

  router.get('/:id', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const booking = await req.repos.bookings.get(id);
    if (!booking) throw new HttpError(404, 'booking_not_found', 'Booking not found.');
    res.json({ data: booking });
  });

  /** Add a listing to a wedding. 409 `listing_already_booked` if someone else has that date. */
  router.post('/', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const body = parse(schemas.CreateBookingBody, req.body);
    const booking = await req.repos.bookings.request(body);
    if (booking.status === 'pending_vendor') fireAndForget(notifier.vendorActionRequired([booking]));
    res.status(201).location(`/api/v1/bookings/${booking.id}`).json({ data: booking });
  });

  /** Vendor accepts (date locks) or declines with a reason. */
  router.post('/:id/respond', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const body = parse(schemas.RespondToBookingBody, req.body);
    const booking = await req.repos.bookings.respond(id, body.accept, body.accept ? undefined : body.reason);
    fireAndForget(notifier.bookingResponded(booking));
    res.json({ data: booking });
  });

  /** Agent replaces a declined/expired booking with a backup listing. Returns the new booking. */
  router.post('/:id/swap', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const body = parse(schemas.SwapBookingBody, req.body);
    const booking = await req.repos.bookings.swap(id, body);
    fireAndForget(notifier.vendorActionRequired([booking]));
    res.status(201).location(`/api/v1/bookings/${booking.id}`).json({ data: booking });
  });

  router.get('/:id/payments', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.bookings.payments(id) });
  });

  /** Cash and bank transfers, recorded by the team. A fully paid advance confirms the booking. */
  router.post('/:id/payments', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const payment = await req.repos.bookings.recordPayment(id, parse(schemas.RecordPaymentBody, req.body));
    res.status(201).json({ data: payment });
  });

  router.post('/:id/review', requireRole('customer'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.bookings.review(id, parse(schemas.CreateReviewBody, req.body)) });
  });

  router.post('/:id/cancel', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { reason } = parse(schemas.CancelBookingBody, req.body ?? {});
    res.json({ data: await req.repos.bookings.cancel(id, reason) });
  });

  /** After the event: marks a paid booking completed, which unlocks reviews. */
  router.post('/:id/complete', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.bookings.complete(id) });
  });

  return router;
}
