import { Router } from 'express';
import { schemas } from '@wedding/shared';
import type { AuthService } from '../auth/service';
import { parse } from '../lib/validate';
import { currentUser, requireAuth } from '../middleware/auth';

/** Sign-up, sign-in and token refresh. Mounted before `authenticate`, so an expired token can't block a refresh. */
export function sessionRouter(auth: AuthService): Router {
  const router = Router();
  router.post('/signup', async (req, res) => {
    res.status(201).json({ data: await auth.signUp(parse(schemas.SignUpBody, req.body)) });
  });
  router.post('/login', async (req, res) => {
    const { email, password } = parse(schemas.SignInBody, req.body);
    res.json({ data: await auth.signIn(email, password) });
  });
  router.post('/refresh', async (req, res) => {
    res.json({ data: await auth.refresh(parse(schemas.RefreshBody, req.body).refreshToken) });
  });
  return router;
}

/** The signed-in person: profile, password and notifications. */
export function meRouter(auth: AuthService): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const { userId, email } = currentUser(req);
    const [profile, unread] = await Promise.all([req.repos.profiles.get(userId), req.repos.notifications.unread()]);
    res.json({ data: { ...profile, email, unread } });
  });
  router.patch('/', async (req, res) => {
    res.json({ data: await req.repos.profiles.update(currentUser(req).userId, parse(schemas.UpdateProfileBody, req.body)) });
  });
  router.post('/password', async (req, res) => {
    const { currentPassword, newPassword } = parse(schemas.ChangePasswordBody, req.body);
    await auth.changePassword(currentUser(req), currentPassword, newPassword);
    res.status(204).end();
  });
  router.get('/notifications', async (req, res) => {
    res.json({ data: await req.repos.notifications.list() });
  });
  router.post('/notifications/read', async (req, res) => {
    await req.repos.notifications.markAllRead();
    res.status(204).end();
  });
  return router;
}
