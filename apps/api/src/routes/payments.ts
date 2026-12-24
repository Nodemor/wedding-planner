import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import { schemas, type Checkout, type PaymentOptions, type PaymentOrder } from '@wedding/shared';
import type { Database } from '../db/client';
import { camelize } from '../lib/case';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { currentUser, requireAuth, requireRole } from '../middleware/auth';
import { rateLimit } from '../middleware/rate-limit';
import { checkoutForm, readNotice, type PayhereKeys } from '../services/payhere';
import type { Settings } from '../services/settings';
import { imageExtension } from './uploads';

const SERVICE = { kind: 'service' } as const;

interface PaymentDeps {
  db: Database;
  settings: Settings;
  siteUrl: string;
  /** Slips are private: outside the public uploads folder, and only sent to people who may see the order. */
  slipsDir: string;
  /** Offers a pretend card page while no gateway is set up. Never in production. */
  allowTestPayments: boolean;
}

async function payhereKeys(settings: Settings): Promise<PayhereKeys | null> {
  const s = await settings.group('payhere');
  return s ? { merchantId: s.payhere_merchant_id!, secret: s.payhere_secret!, sandbox: s.payhere_sandbox === 'true' } : null;
}

const settle = async (db: Database, id: string, amount: number, currency: string, paymentId: string, method: string) =>
  camelize(
    await db.as(SERVICE, (tx) =>
      tx.one('select id, status from public.settle_payment_order($1::uuid, $2::numeric, $3, $4, $5)', [id, amount, currency, paymentId, method]),
    ),
  ) as Pick<PaymentOrder, 'id' | 'status'>;
const fail = (db: Database, id: string, status: 'failed' | 'cancelled' | 'review', note: string, paymentId: string | null) =>
  db.as(SERVICE, (tx) => tx.one('select id, status from public.fail_payment_order($1::uuid, $2::public.payment_order_status, $3, $4)', [id, status, note, paymentId]));

/** What the gateway tells us, server to server. Public, so nothing in it counts until the signature checks out. */
export function paymentHooksRouter({ db, settings }: Pick<PaymentDeps, 'db' | 'settings'>): Router {
  const router = Router();
  router.post('/payhere', express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
    const keys = await payhereKeys(settings);
    const notice = keys && readNotice(keys, (req.body ?? {}) as Record<string, unknown>);
    if (!notice || !schemas.Id.safeParse(notice.orderId).success) {
      console.warn('[payments] refused a PayHere message with a wrong signature or order');
      throw new HttpError(400, 'bad_signature', 'Signature does not match.');
    }
    const { orderId, statusCode, message, paymentId } = notice;
    if (statusCode === '2') await settle(db, orderId, notice.amount, notice.currency, paymentId, notice.method);
    else if (statusCode === '-1') await fail(db, orderId, 'cancelled', message ?? 'Cancelled at PayHere', paymentId);
    else if (statusCode === '-2') await fail(db, orderId, 'failed', message ?? 'The bank declined the card', paymentId);
    else if (statusCode === '-3') await fail(db, orderId, 'review', 'PayHere reports a chargeback for this payment.', paymentId);
    res.json({ ok: true });
  });
  return router;
}

export function paymentsRouter({ db, settings, siteUrl, slipsDir, allowTestPayments }: PaymentDeps): Router {
  const router = Router();
  router.use(requireAuth);
  const orderFor = async (req: express.Request, id: string) => {
    const order = await req.repos.payments.order(id);
    if (!order) throw new HttpError(404, 'order_not_found', 'Payment not found.');
    return order;
  };
  const cardProvider = async (): Promise<PaymentOptions['card']> => ((await payhereKeys(settings)) ? 'payhere' : allowTestPayments ? 'test' : null);

  router.get('/options', async (_req, res) => {
    const [bank, keys, card] = await Promise.all([settings.group('bank'), payhereKeys(settings), cardProvider()]);
    const options: PaymentOptions = {
      card,
      sandbox: keys?.sandbox ?? false,
      bank: bank && { name: bank.bank_name!, branch: bank.bank_branch, accountName: bank.bank_account_name!, accountNumber: bank.bank_account_number! },
    };
    res.json({ data: options });
  });

  /** Starts a card payment for whatever the couple owes next. The amount always comes from the booking. */
  router.post('/checkout', requireRole('customer'), rateLimit({ max: 20, minutes: 60, by: 'user' }), async (req, res) => {
    const { bookingId, phone } = parse(schemas.CheckoutBody, req.body);
    const keys = await payhereKeys(settings);
    const provider = await cardProvider();
    if (!provider) throw new HttpError(409, 'card_not_available', 'Card payments are not available yet. Pay by bank transfer or through your agent.');
    const started = await req.repos.payments.start(bookingId, provider);
    const order = await orderFor(req, started.id);
    let checkout: Checkout;
    if (keys) {
      const me = currentUser(req);
      const profile = await req.repos.profiles.get(me.userId);
      checkout = { orderId: order.id, ...checkoutForm(keys, order, { fullName: profile?.fullName ?? null, area: profile?.area ?? null, email: me.email ?? '', phone }, siteUrl) };
    } else {
      checkout = { orderId: order.id, href: `/plan/payment/${order.id}/test` };
    }
    res.status(201).json({ data: checkout });
  });

  router.get('/orders/:id', async (req, res) => {
    res.json({ data: await orderFor(req, parse(schemas.IdParams, req.params).id) });
  });

  router.post('/orders/:id/test', requireRole('customer'), async (req, res) => {
    const order = await orderFor(req, parse(schemas.IdParams, req.params).id);
    const { outcome } = parse(schemas.TestPaymentBody, req.body);
    if (!allowTestPayments || order.provider !== 'test') throw new HttpError(404, 'order_not_found', 'Payment not found.');
    if (outcome === 'paid') await settle(db, order.id, order.amount, order.currency, `TEST-${order.id.slice(0, 8)}`, 'card');
    else await fail(db, order.id, outcome === 'declined' ? 'failed' : 'cancelled', outcome === 'declined' ? 'The bank declined the card' : 'Cancelled', null);
    res.json({ data: await orderFor(req, order.id) });
  });

  // ---- bank transfers ----
  router.post(
    '/slips',
    requireRole('customer'),
    rateLimit({ max: 20, minutes: 60, by: 'user' }),
    express.raw({ type: ['image/*', 'application/pdf', 'application/octet-stream'], limit: 8 * 1024 * 1024 }),
    async (req, res) => {
      const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const ext = file.toString('latin1', 0, 5) === '%PDF-' ? 'pdf' : imageExtension(file);
      if (!ext) throw new HttpError(400, 'not_a_slip', 'Upload the slip as a photo or a PDF.');
      const slip = `${randomUUID()}.${ext}`;
      await mkdir(slipsDir, { recursive: true });
      await writeFile(path.join(slipsDir, slip), file);
      res.status(201).json({ data: { slip } });
    },
  );
  router.post('/transfers', requireRole('customer'), rateLimit({ max: 10, minutes: 60, by: 'user' }), async (req, res) => {
    const { bookingId, reference, slip } = parse(schemas.TransferBody, req.body);
    if (!(await settings.group('bank'))) throw new HttpError(409, 'bank_not_set_up', 'Bank transfers are not available yet. Pay through your agent.');
    const { id } = await req.repos.payments.start(bookingId, 'bank_transfer', reference, slip);
    res.status(201).json({ data: await orderFor(req, id) });
  });
  router.post('/transfers/:id/review', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const body = parse(schemas.ReviewTransferBody, req.body);
    await req.repos.payments.reviewTransfer(id, body.received, body.received ? null : body.reason);
    res.json({ data: await orderFor(req, id) });
  });
  router.get('/orders/:id/slip', async (req, res) => {
    const order = await orderFor(req, parse(schemas.IdParams, req.params).id);
    if (!order.slip) throw new HttpError(404, 'slip_not_found', 'No slip was sent with this transfer.');
    res.setHeader('Cache-Control', 'private, no-store');
    // A PDF could carry scripts, so it is downloaded and never opened on our own address.
    res.setHeader('Content-Disposition', `${order.slip.endsWith('.pdf') ? 'attachment' : 'inline'}; filename="slip-${order.id.slice(0, 8)}${path.extname(order.slip)}"`);
    await new Promise<void>((resolve, reject) => res.sendFile(order.slip!, { root: slipsDir, cacheControl: false }, (err) => (err ? reject(new HttpError(404, 'slip_not_found', 'The slip is missing.')) : resolve())));
  });
  return router;
}
