import { Router } from 'express';
import { toString as qrSvg } from 'qrcode';
import { schemas } from '@wedding/shared';
import type { AuthService, LocalAccounts } from '../auth/service';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { currentUser, requireAuth } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import type { Audit } from '../services/audit';
import type { Mailer } from '../services/mailer';

const localOnly = (auth: AuthService): LocalAccounts => {
  if (!auth.local) throw new HttpError(404, 'not_available', 'Accounts on this site are managed in Supabase.');
  return auth.local;
};

/** Sign-up, sign-in and token refresh. Mounted before `authenticate`, so an expired token can't block a refresh. */
export function sessionRouter({ auth, mailer, audit }: { auth: AuthService; mailer: Mailer; audit: Audit }): Router {
  const router = Router();
  const guesses = rateLimit({ max: 30, minutes: 15, message: 'Too many sign-in attempts from your connection. Wait 15 minutes.' });

  router.post('/signup', rateLimit({ max: 8, minutes: 60, message: 'Too many new accounts from your connection. Try again in an hour.' }), async (req, res) => {
    res.status(201).json({ data: await auth.signUp(parse(schemas.SignUpBody, req.body)) });
  });
  router.post('/login', guesses, async (req, res) => {
    const { email, password } = parse(schemas.SignInBody, req.body);
    try {
      const result = await auth.signIn(email, password);
      if (!('challenge' in result)) audit.record({ actorId: (await auth.verify(result.accessToken)).userId, action: 'Signed in', ip: req.ip });
      res.json({ data: result });
    } catch (err) {
      if (err instanceof HttpError && (err.status === 401 || err.status === 429)) audit.record({ action: err.status === 429 ? 'Sign-in blocked after too many tries' : 'Sign-in failed', detail: email, ip: req.ip });
      throw err;
    }
  });
  router.post('/login/code', guesses, async (req, res) => {
    const { challenge, code } = parse(schemas.SignInCodeBody, req.body);
    const { userId, session } = await localOnly(auth).signInWithCode(challenge, code);
    audit.record({ actorId: userId, action: 'Signed in with a code', ip: req.ip });
    res.json({ data: session });
  });
  router.post('/refresh', async (req, res) => {
    res.json({ data: await auth.refresh(parse(schemas.RefreshBody, req.body).refreshToken) });
  });

  /** Same answer whether or not the address has an account. */
  router.post('/forgot', rateLimit({ max: 5, minutes: 30 }), async (req, res) => {
    const { email } = parse(schemas.ForgotPasswordBody, req.body);
    const local = localOnly(auth);
    if (!(await mailer.ready())) throw new HttpError(409, 'email_not_set_up', 'This site cannot send email yet, so it cannot send a reset link. Ask your agent for help.');
    // Not awaited: the time it takes would tell which addresses have an account.
    void local
      .startReset(email)
      .then(async (reset) => {
        if (!reset) return;
        await mailer.send({
          to: email,
          name: reset.name,
          subject: 'Choose a new password',
          body: 'Someone asked for a new password for your account. The link works once, for 45 minutes. If it was not you, ignore this email and nothing changes.',
          // After the #, so it never reaches a server log or another site.
          href: `/reset-password#${reset.token}`,
          action: 'Choose a new password',
          footnote: 'Never forward this email. Whoever has the link can change your password.',
        });
      })
      .catch((err) => console.error('[auth] reset email failed:', err instanceof Error ? err.message : err));
    res.status(202).json({ data: { ok: true } });
  });
  router.post('/reset', guesses, async (req, res) => {
    const { token, password } = parse(schemas.ResetPasswordBody, req.body);
    const { userId } = await localOnly(auth).finishReset(token, password);
    audit.record({ actorId: userId, action: 'Reset their password by email', ip: req.ip });
    res.status(204).end();
  });
  return router;
}

/** Changes that hand out a new session. Only the web server calls these; it keeps the tokens in a cookie. */
export function accountRouter({ auth, audit }: { auth: AuthService; audit: Audit }): Router {
  const router = Router();
  router.use(requireAuth);
  router.post('/password', async (req, res) => {
    const { currentPassword, newPassword } = parse(schemas.ChangePasswordBody, req.body);
    const session = await auth.changePassword(currentUser(req), currentPassword, newPassword);
    audit.record({ actorId: currentUser(req).userId, action: 'Changed their password', ip: req.ip });
    res.json({ data: session });
  });
  router.post('/sign-out-everywhere', async (req, res) => {
    const session = await localOnly(auth).signOutEverywhere(currentUser(req).userId);
    audit.record({ actorId: currentUser(req).userId, action: 'Signed out all other devices', ip: req.ip });
    res.json({ data: session });
  });
  return router;
}

/** The signed-in person: profile, two-step sign-in and notifications. */
export function meRouter({ auth, audit }: { auth: AuthService; audit: Audit }): Router {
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

  router.get('/two-step', async (req, res) => {
    res.json({ data: auth.local ? await auth.local.twoStep(currentUser(req).userId) : { available: false, enabled: false, recoveryCodesLeft: 0 } });
  });
  router.post('/two-step/start', async (req, res) => {
    const { secret, uri } = await localOnly(auth).startTwoStep(currentUser(req).userId);
    res.json({ data: { secret, qr: await qrSvg(uri, { type: 'svg', margin: 1, color: { dark: '#23141e', light: '#ffffff' } }) } });
  });
  router.post('/two-step/confirm', async (req, res) => {
    const { userId } = currentUser(req);
    const result = await localOnly(auth).confirmTwoStep(userId, parse(schemas.TwoStepCodeBody, req.body).code);
    audit.record({ actorId: userId, action: 'Turned on two-step sign-in', ip: req.ip });
    res.json({ data: result });
  });
  router.post('/two-step/stop', async (req, res) => {
    const { userId } = currentUser(req);
    await localOnly(auth).stopTwoStep(userId, parse(schemas.TwoStepOffBody, req.body).password);
    audit.record({ actorId: userId, action: 'Turned off two-step sign-in', ip: req.ip });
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
