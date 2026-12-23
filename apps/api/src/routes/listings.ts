import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { requireRole } from '../middleware/auth';
import { availabilityRouter } from './availability';

export function listingsRouter(): Router {
  const router = Router();

  /** Search listings. `?date=YYYY-MM-DD` returns only listings free that day. */
  router.get('/', async (req, res) => {
    const q = parse(schemas.ListingListQuery, req.query);
    res.json(await req.repos.listings.list(q));
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const listing = await req.repos.listings.get(id);
    if (!listing) throw new HttpError(404, 'listing_not_found', 'Listing not found.');
    res.json({ data: listing });
  });

  router.patch('/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const patch = parse(schemas.UpdateListingBody, req.body);
    const listing = await req.repos.listings.update(id, patch);
    if (!listing) throw new HttpError(404, 'listing_not_found', 'Listing not found.');
    res.json({ data: listing });
  });

  router.delete('/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.listings.remove(id))) throw new HttpError(404, 'listing_not_found', 'Listing not found.');
    res.status(204).end();
  });

  router.post('/:id/media', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.listings.addMedia(id, parse(schemas.CreateMediaBody, req.body)) });
  });
  router.delete('/media/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.listings.removeMedia(id))) throw new HttpError(404, 'media_not_found', 'Photo not found.');
    res.status(204).end();
  });

  router.post('/:id/gigs', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.listings.addGig(id, parse(schemas.CreateGigBody, req.body)) });
  });
  router.patch('/gigs/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const gig = await req.repos.listings.updateGig(id, parse(schemas.UpdateGigBody, req.body));
    if (!gig) throw new HttpError(404, 'gig_not_found', 'Package not found.');
    res.json({ data: gig });
  });
  router.delete('/gigs/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.listings.removeGig(id))) throw new HttpError(404, 'gig_not_found', 'Package not found.');
    res.status(204).end();
  });

  router.use('/:id/availability', availabilityRouter());

  return router;
}
