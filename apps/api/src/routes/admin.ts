import { Router } from 'express';
import { z } from 'zod';
import { schemas, type SettingsOverview } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { currentUser, requireRole } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import type { Services } from '../services';

/** The control room. Agents see vendors (to find backups); everything else is admin only. */
export function adminRouter({ settings, mailer, whatsapp, assistant, deliveries, siteUrl }: Services): Router {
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
    res.locals.audit = `${profile.fullName ?? id} is now ${role}`;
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

  router.get('/orders', async (req, res) => {
    res.json({ data: await req.repos.payments.toCheck() });
  });
  router.post('/orders/:id/close', async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    await req.repos.payments.closeReview(id, parse(schemas.ClosePaymentReviewBody, req.body).note);
    res.status(204).end();
  });

  // ---- connections to outside services ----
  const overview = async (): Promise<SettingsOverview> => {
    const host = new URL(siteUrl).hostname;
    const [states, counts, chatToday] = await Promise.all([settings.states(), deliveries.counts(), assistant.usedToday()]);
    return { settings: states, siteUrl, siteUrlPublic: siteUrl.startsWith('https://') && host.includes('.'), deliveries: counts, chatToday };
  };
  router.get('/settings', async (_req, res) => {
    res.json({ data: await overview() });
  });
  router.put('/settings', async (req, res) => {
    const { values } = parse(schemas.SaveSettingsBody, req.body);
    await settings.save(values, currentUser(req).userId);
    // Names only. The values never go into the log.
    res.locals.audit = Object.entries(values).map(([k, v]) => `${k} ${v ? 'set' : 'removed'}`).join(', ');
    res.json({ data: await overview() });
  });
  const tests = rateLimit({ max: 15, minutes: 15, by: 'user' });
  /** Runs a real send and passes the provider's own words on, so the admin can fix what is wrong. */
  const tryOut = async (work: () => Promise<unknown>) => {
    try {
      return await work();
    } catch (err) {
      throw new HttpError(502, 'test_failed', err instanceof Error ? err.message : 'The test did not work.');
    }
  };
  router.post('/settings/test/email', tests, async (req, res) => {
    const to = parse(z.object({ to: z.email('Enter an email address.') }), req.body).to;
    await tryOut(() => mailer.send({ to, subject: 'Email works', body: 'This is a test from your admin panel. Notifications and password links will arrive like this.', href: '/admin/connections', action: 'Back to the admin panel' }));
    res.json({ data: { ok: true } });
  });
  router.post('/settings/test/whatsapp', tests, async (req, res) => {
    const { to } = parse(schemas.TestSettingsBody, req.body);
    await tryOut(() => whatsapp.send({ to, text: 'This is a test from your admin panel', href: '/admin/connections' }));
    res.json({ data: { ok: true } });
  });
  router.post('/settings/test/assistant', tests, async (_req, res) => {
    res.json({ data: { answer: await tryOut(() => assistant.test()) } });
  });
  router.get('/deliveries', async (_req, res) => {
    res.json({ data: await deliveries.recent() });
  });
  router.get('/activity', async (req, res) => {
    res.json({ data: await req.repos.admin.activity() });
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
