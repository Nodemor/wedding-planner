import { Router } from 'express';
import { z } from 'zod';
import { schemas } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';

const Slug = z.object({ slug: z.string().min(1).max(120) });

/** What the public site reads: open categories, vendor search and portfolios. No contact details. */
export function catalogRouter(opts: { demo: () => Promise<boolean> }): Router {
  const router = Router();

  router.get('/meta', async (_req, res) => {
    res.json({ data: { demo: await opts.demo() } });
  });
  router.get('/categories', async (req, res) => {
    const { date } = parse(schemas.CatalogQuery.pick({ date: true }), req.query);
    res.json({ data: await req.repos.catalog.categories(date) });
  });
  router.get('/vendors', async (req, res) => {
    res.json({ data: await req.repos.catalog.search(parse(schemas.CatalogQuery, req.query)) });
  });
  router.get('/vendors/:slug', async (req, res) => {
    const vendor = await req.repos.catalog.vendor(parse(Slug, req.params).slug);
    if (!vendor) throw new HttpError(404, 'vendor_not_found', 'Vendor not found.');
    res.json({ data: vendor });
  });
  return router;
}
