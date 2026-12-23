import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { slugify } from '../lib/case';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { currentUser, isStaff, requireRole } from '../middleware/auth';

export function vendorsRouter(): Router {
  const router = Router();

  /** Browse verified vendors. Staff may also list pending/rejected ones (moderation queue). */
  router.get('/', async (req, res) => {
    const q = parse(schemas.VendorListQuery, req.query);
    if (q.verificationStatus && q.verificationStatus !== 'verified' && !isStaff(req)) {
      throw new HttpError(403, 'forbidden', 'Only staff can list unverified vendors.');
    }
    res.json(await req.repos.vendors.list(q));
  });

  /** The signed-in vendor's own businesses, in any state. */
  router.get('/mine', requireRole('vendor', 'admin'), async (req, res) => {
    res.json({ data: await req.repos.vendors.listOwned(currentUser(req).userId) });
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const vendor = await req.repos.vendors.get(id);
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });

  /** A vendor-role user registers their business. It starts as `pending` verification. */
  router.post('/', requireRole('vendor', 'admin'), async (req, res) => {
    const body = parse(schemas.CreateVendorBody, req.body);
    const slug = `${slugify(body.businessName)}-${randomBytes(3).toString('hex')}`;
    const vendor = await req.repos.vendors.create({ ...body, ownerId: currentUser(req).userId, slug });
    res.status(201).location(`/api/v1/vendors/${vendor.id}`).json({ data: vendor });
  });

  /** Owner edits go live immediately (and are logged in portfolio_edits by a DB trigger). */
  router.patch('/:id', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const patch = parse(schemas.UpdateVendorBody, req.body);
    const vendor = await req.repos.vendors.update(id, patch);
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });

  /** The vendor with every listing, gig and photo, including inactive ones. */
  router.get('/:id/detail', requireRole('vendor', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const vendor = await req.repos.vendors.detail(id);
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });

  /** Paid placement, commission and the managed portfolio service. */
  router.patch('/:id/admin', requireRole('admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const vendor = await req.repos.vendors.setAdminFields(id, parse(schemas.VendorAdminBody, req.body));
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });

  router.get('/:id/edits', requireRole('vendor', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.edits.list(id) });
  });

  /** The team proposes a change; nothing goes live until the vendor approves it. */
  router.post('/:id/edits', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.edits.propose(id, parse(schemas.ProposeEditBody, req.body)) });
  });

  router.patch('/:id/verification', requireRole('admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const body = parse(schemas.VendorVerificationBody, req.body);
    const vendor = await req.repos.vendors.setVerification(id, { ...body, verifiedBy: currentUser(req).userId });
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });

  /** Add a bookable listing (a car, a hall, a photographer...) under a vendor you own. */
  router.post('/:id/listings', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const body = parse(schemas.CreateListingBody, req.body);
    const listing = await req.repos.listings.create(id, body);
    res.status(201).location(`/api/v1/listings/${listing.id}`).json({ data: listing });
  });

  return router;
}

/** The vendor approves or turns down a change the team proposed. Approving puts it live. */
export function portfolioEditsRouter(): Router {
  const router = Router();
  router.post('/:id/review', requireRole('vendor', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const edit = await req.repos.edits.review(id, parse(schemas.ReviewEditBody, req.body).approve);
    if (!edit) throw new HttpError(404, 'edit_not_found', 'This change is no longer waiting for review.');
    res.json({ data: edit });
  });
  return router;
}
