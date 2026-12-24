import { createHash, timingSafeEqual } from 'node:crypto';
import type { PaymentOrder } from '@wedding/shared';

// PayHere's hosted checkout: https://support.payhere.lk/api-&-mobile-sdk/checkout-api
const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();
const money = (n: number) => n.toFixed(2);

export interface PayhereKeys {
  merchantId: string;
  secret: string;
  sandbox: boolean;
}

export function checkoutForm(keys: PayhereKeys, order: PaymentOrder, payer: { fullName: string | null; email: string; phone: string; area: string | null }, siteUrl: string) {
  const [first = 'Couple', ...rest] = (payer.fullName ?? 'Couple').split(/\s+/);
  const amount = money(order.amount);
  const back = `${siteUrl}/plan/payment/${order.id}`;
  return {
    action: keys.sandbox ? 'https://sandbox.payhere.lk/pay/checkout' : 'https://www.payhere.lk/pay/checkout',
    fields: {
      merchant_id: keys.merchantId,
      return_url: back,
      cancel_url: `${back}?left=1`,
      notify_url: `${siteUrl}/hooks/payhere`,
      order_id: order.id,
      items: `${order.kind === 'advance' ? 'Advance' : 'Balance'} for ${order.vendorName ?? 'wedding booking'}`.slice(0, 120),
      currency: order.currency,
      amount,
      first_name: first,
      last_name: rest.join(' ') || '-',
      email: payer.email,
      phone: payer.phone,
      address: payer.area ?? 'Matara',
      city: payer.area ?? 'Matara',
      country: 'Sri Lanka',
      hash: md5(keys.merchantId + order.id + amount + order.currency + md5(keys.secret)),
    },
  };
}

export interface PayhereNotice {
  orderId: string;
  paymentId: string;
  amount: number;
  currency: string;
  /** 2 paid, 0 pending, -1 cancelled, -2 failed, -3 charged back */
  statusCode: string;
  method: string;
  message: string | null;
}

/** Reads PayHere's server-to-server message. Null unless it was signed with our merchant secret. */
export function readNotice(keys: PayhereKeys, body: Record<string, unknown>): PayhereNotice | null {
  const f = (k: string) => (typeof body[k] === 'string' ? body[k] : '');
  const expected = md5(f('merchant_id') + f('order_id') + f('payhere_amount') + f('payhere_currency') + f('status_code') + md5(keys.secret));
  const given = f('md5sig').toUpperCase();
  if (f('merchant_id') !== keys.merchantId || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
  const amount = Number(f('payhere_amount'));
  if (!Number.isFinite(amount)) return null;
  return {
    orderId: f('order_id'),
    paymentId: f('payment_id'),
    amount,
    currency: f('payhere_currency'),
    statusCode: f('status_code'),
    method: f('method').toLowerCase() || 'card',
    message: f('status_message') || null,
  };
}
