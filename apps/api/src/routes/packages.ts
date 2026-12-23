import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { slugify } from '../lib/case';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { requireRole } from '../middleware/auth';

const notFound = () => new HttpError(404, 'package_not_found', 'Package not found.');

export function packagesRouter(): Router {
  const router = Router();

  /** Published packages for everyone; the team also sees drafts. */
  router.get('/', async (req, res) => {
    res.json({ data: await req.repos.packages.list() });
  });
  router.get('/:id', async (req, res) => {
    const byId = schemas.Id.safeParse(req.params.id).success;
    const pkg = byId ? await req.repos.packages.get(req.params.id) : await req.repos.packages.getBySlug(req.params.id);
    if (!pkg) throw notFound();
    res.json({ data: pkg });
  });
  router.post('/', requireRole('admin'), async (req, res) => {
    const body = parse(schemas.SavePackageBody, req.body);
    const slug = `${slugify(body.title)}-${randomBytes(2).toString('hex')}`;
    res.status(201).json({ data: await req.repos.packages.save(null, slug, body) });
  });
  router.put('/:id', requireRole('admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const pkg = await req.repos.packages.save(id, null, parse(schemas.SavePackageBody, req.body));
    if (!pkg) throw notFound();
    res.json({ data: pkg });
  });
  router.delete('/:id', requireRole('admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.packages.remove(id))) throw notFound();
    res.status(204).end();
  });
  return router;
}
