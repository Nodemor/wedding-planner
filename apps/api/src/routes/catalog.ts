import { Router } from 'express';
import { z } from 'zod';
import { internationalPhone, schemas, type SiteMeta } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import type { Services } from '../services';

const Slug = z.object({ slug: z.string().min(1).max(120) });

/** What the public site reads: open categories, vendor search and portfolios. No contact details. */
export function catalogRouter({ demo, services }: { demo: () => Promise<boolean>; services: Services }): Router {
  const router = Router();

  router.get('/meta', async (_req, res) => {
    const [isDemo, s, mailReady, chatUsesModel] = await Promise.all([demo(), services.settings.all(), services.mailer.ready(), services.assistant.usesModel()]);
    const meta: SiteMeta = {
      demo: isDemo,
      contact: { whatsapp: internationalPhone(s.contact_whatsapp), email: s.contact_email },
      passwordReset: mailReady && services.auth.local !== undefined,
      chatUsesModel,
    };
    res.json({ data: meta });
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
