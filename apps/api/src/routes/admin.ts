import { Router } from 'express';
import { z } from 'zod';
import { schemas } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { currentUser, requireRole } from '../middleware/auth';

/** The control room. Agents see vendors (to find backups); everything else is admin only. */
export function adminRouter(): Router {
  const router = Router();

  router.get('/vendors', requireRole('agent', 'admin'), async (req, res) => {
    res.json({ data: await req.repos.vendors.listAll() });
  });

  router.use(requireRole('admin'));

  router.get('/overview', async (req, res) => {
    res.json({ data: await req.repos.admin.overview() });
  });

  router.get('/users', async (req, res) => {
    res.json({ data: await req.repos.profiles.listUsers(parse(schemas.UserListQuery, req.query)) });
  });
  router.get('/agents', async (req, res) => {
    res.json({ data: await req.repos.profiles.agents() });
  });
  router.patch('/users/:id/role', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { role } = parse(schemas.SetRoleBody, req.body);
    // Stops the last admin from locking everyone out.
    if (id === currentUser(req).userId) throw new HttpError(409, 'own_role', 'You cannot change your own role. Ask another admin.');
    const profile = await req.repos.profiles.setRole(id, role);
    if (!profile) throw new HttpError(404, 'user_not_found', 'User not found.');
    res.json({ data: profile });
  });

  router.patch('/categories/:category', async (req, res) => {
    const { category } = parse(z.object({ category: schemas.VendorCategory }), req.params);
    const { isOpen } = parse(schemas.SetCategoryBody, req.body);
    res.json({ data: await req.repos.admin.setCategory(category, isOpen) });
  });

  router.get('/payments', async (req, res) => {
    res.json({ data: await req.repos.admin.payments() });
  });
  router.post('/payments/:id/settle', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.admin.settleCommission(id) });
  });

  router.get('/reviews', async (req, res) => {
    res.json({ data: await req.repos.vendors.reviews() });
  });
  router.delete('/reviews/:id', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.admin.removeReview(id))) throw new HttpError(404, 'review_not_found', 'Review not found.');
    res.status(204).end();
  });
  return router;
}
