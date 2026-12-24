import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '@wedding/shared';
import { totpAt } from '../../src/auth/totp';
import type { MakeTransport } from '../../src/services/mailer';
import { answerWithModel } from '../../src/services/assistant/model';
import { bearer, buildTestApp, WEDDING_DAY, type TestApp } from '../helpers/test-app';
import { OWNER } from '../helpers/test-db';

const mail = vi.fn<(m: { to: string; subject: string; text: string; html: string }) => Promise<unknown>>(async () => ({}));
const makeTransport = vi.fn(() => ({ sendMail: mail })) as unknown as MakeTransport & ReturnType<typeof vi.fn>;
const graph = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
const model = vi.fn<typeof answerWithModel>();

let t: TestApp;
beforeAll(async () => {
  t = await buildTestApp({ makeTransport, fetch: graph, model, env: { SMTP_FROM: 'from-env@example.org' } });
});
afterEach(() => {
  mail.mockClear();
  graph.mockClear();
});

const api = (method: 'get' | 'post' | 'patch' | 'put', path: string, user?: string) => {
  const r = request(t.app)[method](`/api/v1${path}`);
  return user ? r.set(bearer(user)) : r;
};
const save = (values: Record<string, string>) => api('put', '/admin/settings', t.users.admin).send({ values });

/** A booking the vendor has accepted: LKR 75,000 with the advance due. */
async function acceptedBooking(listing?: string) {
  await t.assign(t.weddings.weddingA);
  const vendor = await t.addVendor(t.users.vendorOwner, 'Benz House', 'verified');
  const listingId = listing ?? (await t.addListing(vendor));
  const id = (await api('post', '/bookings', t.users.customerA).send({ weddingId: t.weddings.weddingA, listingId }).expect(201)).body.data.id as string;
  await api('post', `/bookings/${id}/respond`, t.users.vendorOwner).send({ accept: true }).expect(200);
  return id;
}
const booking = async (id: string, user = t.users.customerA) => (await api('get', `/bookings/${id}`, user)).body.data;

describe('connection settings', () => {
  it('are for admins only', async () => {
    for (const user of [undefined, t.users.customerA, t.users.vendorOwner, t.users.agent]) {
      expect([401, 403]).toContain((await api('get', '/admin/settings', user)).status);
      expect([401, 403]).toContain((await api('put', '/admin/settings', user).send({ values: { smtp_host: 'evil.example' } })).status);
    }
  });

  it('are stored encrypted and secrets never come back', async () => {
    const res = await save({ smtp_host: 'mail.example.org', smtp_user: 'me', smtp_password: 'hunter2-hunter2' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('hunter2-h');
    const state = (key: string) => res.body.data.settings.find((s: { key: string }) => s.key === key);
    expect(state('smtp_password')).toEqual({ key: 'smtp_password', source: 'site', value: null, ending: 'ter2' });
    expect(state('smtp_from')).toMatchObject({ source: 'server', value: 'from-env@example.org' });

    const rows = await t.db.as(OWNER, (tx) => tx.rows<{ key: string; value: string }>('select key, value from public.integration_settings'));
    expect(JSON.stringify(rows)).not.toMatch(/hunter2|mail\.example/);
    // A sealed value moved to another setting does not open there.
    const sealed = rows.find((r) => r.key === 'smtp_password')!.value;
    await t.db.as(OWNER, (tx) => tx.rows(`insert into public.integration_settings (key, value) values ('contact_email', $1) returning key`, [sealed]));
    await save({ smtp_user: 'me2' });
    expect((await t.services.settings.all()).contact_email).toBeNull();
    await save({ contact_email: '' });
  });

  it('does not hand a saved password to a new server', async () => {
    expect((await save({ smtp_host: 'attacker.example' })).body.error.code).toBe('password_again');
    expect((await save({ smtp_port: 'lots' })).status).toBe(400);
    expect((await save({ nonsense: 'x' })).status).toBe(400);
  });

  it('nobody can read them through the database either', async () => {
    for (const table of ['integration_settings', 'deliveries', 'account_security', 'password_resets', 'assistant_usage']) {
      await expect(t.db.as({ kind: 'user', userId: t.users.admin }, (tx) => tx.rows(`select * from public.${table}`))).rejects.toMatchObject({ status: 403 });
    }
  });
});

describe('card payments', () => {
  const SECRET = 'MzUxNjY3NDcyNTEyMzQ1';
  const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();
  const notify = (orderId: string, amount: string, status = '2', extra: Record<string, string> = {}) => {
    const body = { merchant_id: '1221149', order_id: orderId, payment_id: `3200${orderId.slice(0, 6)}`, payhere_amount: amount, payhere_currency: 'LKR', status_code: status, method: 'VISA', ...extra };
    const md5sig = extra.md5sig ?? md5(body.merchant_id + orderId + amount + 'LKR' + status + md5(SECRET));
    return request(t.app).post('/api/v1/hooks/payhere').type('form').send({ ...body, md5sig });
  };
  const pay = (bookingId: string, user = t.users.customerA) => api('post', '/payments/checkout', user).send({ bookingId, phone: '0771234567' });

  it('offers a test page until PayHere is connected', async () => {
    expect((await api('get', '/payments/options', t.users.customerA)).body.data).toEqual({ card: 'test', sandbox: false, bank: null });
    const id = await acceptedBooking();
    const { orderId, href } = (await pay(id)).body.data;
    expect(href).toBe(`/plan/payment/${orderId}/test`);
    await api('post', `/payments/orders/${orderId}/test`, t.users.customerB).send({ outcome: 'paid' }).expect(404);
    await api('post', `/payments/orders/${orderId}/test`, t.users.customerA).send({ outcome: 'paid' }).expect(200);
    expect((await booking(id)).status).toBe('confirmed');
  });

  it('sends the amount from the booking, signed the way PayHere asks', async () => {
    await save({ payhere_merchant_id: '1221149', payhere_secret: SECRET, payhere_sandbox: 'true' }).expect(200);
    const id = await acceptedBooking();
    const due = (await booking(id)).advanceAmount as number;
    const { orderId, action, fields } = (await pay(id)).body.data;
    expect(action).toBe('https://sandbox.payhere.lk/pay/checkout');
    expect(fields).toMatchObject({ merchant_id: '1221149', order_id: orderId, currency: 'LKR', amount: due.toFixed(2), first_name: 'Nimali', last_name: 'Fernando', notify_url: 'https://wedding.example.org/hooks/payhere' });
    expect(fields.hash).toBe(md5(`1221149${orderId}${due.toFixed(2)}LKR${md5(SECRET)}`));
    expect(JSON.stringify(fields)).not.toContain(SECRET);

    // Another couple can neither pay for it nor look at it.
    await pay(id, t.users.customerB).expect(404);
    await api('get', `/payments/orders/${orderId}`, t.users.customerB).expect(404);

    // Unsigned, badly signed and unknown messages change nothing.
    await notify(orderId, due.toFixed(2), '2', { md5sig: 'X'.repeat(32) }).expect(400);
    await notify(orderId, due.toFixed(2), '2', { md5sig: '' }).expect(400);
    await notify('not-an-order', due.toFixed(2)).expect(400);
    expect((await booking(id)).status).toBe('accepted');

    // A declined card can be tried again, and the success can arrive twice.
    await notify(orderId, due.toFixed(2), '-2').expect(200);
    expect((await api('get', `/payments/orders/${orderId}`, t.users.customerA)).body.data.status).toBe('failed');
    await notify(orderId, due.toFixed(2)).expect(200);
    await notify(orderId, due.toFixed(2)).expect(200);
    expect(await booking(id)).toMatchObject({ status: 'confirmed', paidAmount: due });

    // Then the balance, and after that nothing is owed.
    const balance = (await pay(id)).body.data;
    expect(Number(balance.fields.amount)).toBe(75_000 - due);
    await notify(balance.orderId, balance.fields.amount).expect(200);
    expect((await pay(id)).body.error.code).toBe('nothing_to_pay');
  });

  it('puts money that does not fit the booking in front of an admin', async () => {
    const id = await acceptedBooking();
    const first = (await pay(id)).body.data;
    const second = (await pay(id)).body.data;
    await notify(first.orderId, '1.00').expect(200);
    expect((await booking(id)).status).toBe('accepted');
    await notify(second.orderId, second.fields.amount).expect(200);
    const third = await t.db.as(OWNER, (tx) =>
      tx.one<{ id: string }>(`insert into public.payment_orders (booking_id, customer_id, provider, kind, amount) select booking_id, customer_id, provider, kind, amount from public.payment_orders where id = $1::uuid returning id`, [second.orderId]),
    );
    await notify(third!.id, second.fields.amount).expect(200);

    const list = (await api('get', '/admin/orders', t.users.admin)).body.data as { id: string; note: string; status: string }[];
    expect(list.find((o) => o.id === first.orderId)).toMatchObject({ status: 'review', note: 'The amount paid does not match the order.' });
    expect(list.find((o) => o.id === third!.id)).toMatchObject({ status: 'review', note: 'This was already paid another way.' });
    expect((await booking(id)).paidAmount).toBe(Number(second.fields.amount));
    await api('post', `/admin/orders/${first.orderId}/close`, t.users.agent).send({ note: 'Refunded' }).expect(403);
    await api('post', `/admin/orders/${first.orderId}/close`, t.users.admin).send({ note: 'Refunded' }).expect(204);

    // A chargeback on a paid order also needs a person.
    await notify(second.orderId, second.fields.amount, '-3').expect(200);
    expect((await api('get', `/payments/orders/${second.orderId}`, t.users.customerA)).body.data.status).toBe('review');
  });

  it('only the gateway can settle an order', async () => {
    const sql = `select id from public.settle_payment_order('00000000-0000-0000-0000-000000000000'::uuid, 1, 'LKR', 'x')`;
    await expect(t.db.as({ kind: 'user', userId: t.users.admin }, (tx) => tx.rows(sql))).rejects.toMatchObject({ status: 403 });
    await expect(t.db.as({ kind: 'anon' }, (tx) => tx.rows(sql))).rejects.toMatchObject({ status: 403 });
    await expect(
      t.db.as({ kind: 'user', userId: t.users.customerA }, (tx) => tx.rows(`update public.payment_orders set status = 'paid' returning id`)),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('bank transfers', () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
  it('go to the agent with a private slip, who confirms or refuses them', async () => {
    const id = await acceptedBooking();
    const send = (slip?: string) => api('post', '/payments/transfers', t.users.customerA).send({ bookingId: id, reference: 'NIMALI 42', slip });
    expect((await send()).body.error.code).toBe('bank_not_set_up');
    await save({ bank_name: 'Bank of Ceylon', bank_account_name: 'Weddings', bank_account_number: '0001234567' }).expect(200);
    expect((await api('get', '/payments/options', t.users.customerA)).body.data.bank).toEqual({ name: 'Bank of Ceylon', branch: null, accountName: 'Weddings', accountNumber: '0001234567' });

    const upload = (body: Buffer) => api('post', '/payments/slips', t.users.customerA).set('Content-Type', 'image/png').send(body);
    expect((await upload(Buffer.from('<svg onload=alert(1)>       '))).status).toBe(400);
    const { slip } = (await upload(PNG)).body.data;
    expect((await send('../../etc/passwd')).status).toBe(400);
    const order = (await send(slip)).body.data;
    expect((await send()).body.error.code).toBe('transfer_being_checked');

    expect((await t.inbox(t.users.agent))[0]).toBe('Bank transfer to check');
    expect((await booking(id, t.users.agent)).openTransfer).toMatchObject({ id: order.id, reference: 'NIMALI 42' });
    expect((await booking(id, t.users.vendorOwner)).openTransfer).toBeNull();

    // The couple and the team may open the slip. Nobody else, and not from the public folder.
    await api('get', `/payments/orders/${order.id}/slip`, t.users.agent).expect(200).expect('Cache-Control', 'private, no-store');
    for (const user of [t.users.customerB, t.users.vendorOwner]) await api('get', `/payments/orders/${order.id}/slip`, user).expect(404);
    await request(t.app).get(`/api/v1/media/${slip}`).expect(404);

    const review = (orderId: string, body: object, user = t.users.agent) => api('post', `/payments/transfers/${orderId}/review`, user).send(body);
    await review(order.id, { received: true }, t.users.customerA).expect(403);
    await review(order.id, { received: true }, await t.addUser('agent')).expect(404);
    await review(order.id, { received: false, reason: 'Not in the account yet' }).expect(200);
    expect(await t.inbox(t.users.customerA)).toContain('We could not find your bank transfer');

    const again = (await send()).body.data;
    await review(again.id, { received: true }).expect(200);
    expect((await review(again.id, { received: true })).body.error.code).toBe('transfer_already_checked');
    expect(await booking(id)).toMatchObject({ status: 'confirmed', openTransfer: null });
  });
});

describe('messages by email and WhatsApp', () => {
  const drain = async () => {
    while ((await t.services.deliveries.run(100)) > 0);
  };
  const tell = async (userId: string, title: string, href = '/plan') =>
    (await t.db.as(OWNER, (tx) => tx.one<{ id: string }>('insert into public.notifications (user_id, title, body, href) values ($1::uuid, $2, $3, $4) returning id', [userId, title, 'Two\nlines <b>', href])))!.id;
  const addPerson = async (email: string) => {
    const id = await t.addUser('customer', 'Ruwan Perera');
    await t.db.as(OWNER, (tx) => tx.rows('update auth.users set email = $2 where id = $1::uuid returning id', [id, email]));
    return id;
  };
  const deliveriesOf = (notification: string) =>
    t.db.as(OWNER, (tx) => tx.rows<{ channel: string; status: string; attempts: number; error: string | null }>('select channel, status, attempts, error from public.deliveries where notification_id = $1::uuid order by channel', [notification]));

  it('emails a notification once, escaped, with a link to this site only', async () => {
    await drain();
    mail.mockClear();
    const person = await addPerson('ruwan@example.org');
    const id = await tell(person, 'Hall <script>\r\nBcc: x@example.org', '//evil.example/x');
    await drain();
    await drain();
    expect(mail).toHaveBeenCalledOnce();
    const sent = mail.mock.calls[0]![0];
    expect(sent.to).toBe('ruwan@example.org');
    expect(sent.subject).not.toMatch(/[\r\n]/);
    expect(sent.html).not.toMatch(/<script>|evil\.example/);
    expect(sent.html).toContain('Hello Ruwan,');
    expect(await deliveriesOf(id)).toMatchObject([{ channel: 'email', status: 'sent', attempts: 1 }]);
  });

  it('tries again later when the mail server is down', async () => {
    const id = await tell(await addPerson('late@example.org'), 'Hello');
    mail.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    await drain();
    expect(await deliveriesOf(id)).toMatchObject([{ status: 'queued', attempts: 1, error: 'connect ECONNREFUSED' }]);
    await t.db.as(OWNER, (tx) => tx.rows('update public.deliveries set next_attempt_at = now() where notification_id = $1::uuid returning id', [id]));
    await drain();
    expect(await deliveriesOf(id)).toMatchObject([{ status: 'sent', attempts: 2 }]);
  });

  it('follows what people chose, and only uses WhatsApp when asked to', async () => {
    const person = await addPerson('quiet@example.org');
    await api('patch', '/me', person).send({ notifyEmail: false, notifyWhatsapp: true, phone: '077 123 4567' }).expect(200);
    const before = await tell(person, 'Before setup');
    await drain();
    expect(await deliveriesOf(before)).toMatchObject([{ channel: 'whatsapp', status: 'skipped' }]);

    await save({ whatsapp_phone_number_id: '10555', whatsapp_token: 'token-token-token', whatsapp_template: 'booking_update' }).expect(200);
    await tell(person, 'Your hall is confirmed');
    await drain();
    expect(mail).not.toHaveBeenCalled();
    expect(graph).toHaveBeenCalledOnce();
    const [url, init] = graph.mock.calls[0]!;
    expect(url).toBe('https://graph.facebook.com/v25.0/10555/messages');
    const body = JSON.parse(String(init!.body));
    expect(body).toMatchObject({ messaging_product: 'whatsapp', to: '94771234567', type: 'template', template: { name: 'booking_update', language: { code: 'en' } } });
    expect(body.template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual(['Ruwan', 'Your hall is confirmed. Two lines <b>', 'https://wedding.example.org/plan']);

    // Refused for good: no second try.
    graph.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Template name does not exist' } }), { status: 404 }));
    const refused = await tell(person, 'Another');
    await drain();
    expect(await deliveriesOf(refused)).toMatchObject([{ status: 'failed', attempts: 1, error: 'WhatsApp said: Template name does not exist' }]);
  });

  it('shows the provider’s own words when a test fails', async () => {
    mail.mockRejectedValueOnce(new Error('535 Authentication failed'));
    const res = await api('post', '/admin/settings/test/email', t.users.admin).send({ to: 'me@example.org' });
    expect(res.body.error.message).toBe('535 Authentication failed');
    await api('post', '/admin/settings/test/email', t.users.admin).send({ to: 'me@example.org' }).expect(200);
  });
});

describe('account safety', () => {
  const PASSWORD = 'correct horse';
  const post = (path: string, body: object, token?: string) => {
    const r = request(t.realTokensApp).post(`/api/v1${path}`);
    return (token ? r.set('Authorization', `Bearer ${token}`) : r).send(body);
  };
  const newAccount = async () => {
    const email = `safe-${Math.random().toString(36).slice(2)}@example.org`;
    const session = (await post('/auth/signup', { email, password: PASSWORD, fullName: 'Safe Person' })).body.data;
    return { email, session, login: (password = PASSWORD) => post('/auth/login', { email, password }) };
  };

  it('two-step sign-in asks for a code, and each code works once', async () => {
    const { session, login } = await newAccount();
    const { secret, qr } = (await post('/me/two-step/start', {}, session.accessToken)).body.data;
    expect(qr).toContain('<svg');
    // Not on until a code proves the phone has it.
    expect((await login()).body.data.accessToken).toBeTruthy();
    expect((await post('/me/two-step/confirm', { code: '000000' }, session.accessToken)).status).toBe(400);
    const step = Math.floor(Date.now() / 30_000);
    const { recoveryCodes } = (await post('/me/two-step/confirm', { code: totpAt(secret, step) }, session.accessToken)).body.data;
    expect(recoveryCodes).toHaveLength(8);

    const { challenge, accessToken } = (await login()).body.data;
    expect(accessToken).toBeUndefined();
    const answer = (code: string) => post('/auth/login/code', { challenge, code });
    // The challenge is not a session, and the code from setting up is used.
    expect((await request(t.realTokensApp).get('/api/v1/me').set('Authorization', `Bearer ${challenge}`)).status).toBe(401);
    expect((await answer(totpAt(secret, step))).status).toBe(400);
    expect((await answer(totpAt(secret, step + 1))).body.data.accessToken).toBeTruthy();
    expect((await answer(recoveryCodes[0].toUpperCase())).body.data.accessToken).toBeTruthy();
    expect((await answer(recoveryCodes[0])).status).toBe(400);

    expect((await post('/me/two-step/stop', { password: 'wrong' }, session.accessToken)).status).toBe(400);
    expect((await post('/me/two-step/stop', { password: PASSWORD }, session.accessToken)).status).toBe(204);
    expect((await login()).body.data.accessToken).toBeTruthy();
  });

  it('stops code guessing', async () => {
    const { session, login } = await newAccount();
    const { secret } = (await post('/me/two-step/start', {}, session.accessToken)).body.data;
    await post('/me/two-step/confirm', { code: totpAt(secret, Math.floor(Date.now() / 30_000)) }, session.accessToken);
    const { challenge } = (await login()).body.data;
    let status = 0;
    for (let i = 0; i < 11; i++) status = (await post('/auth/login/code', { challenge, code: '123456' })).status;
    expect(status).toBe(429);
  });

  it('signs out every other device', async () => {
    const { session, login } = await newAccount();
    const phone = (await login()).body.data;
    const kept = (await post('/auth/sign-out-everywhere', {}, session.accessToken)).body.data;
    for (const old of [phone, session]) expect((await post('/auth/refresh', { refreshToken: old.refreshToken })).status).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: kept.refreshToken })).status).toBe(200);
  });

  it('resets a password with a link that works once and says nothing about who has an account', async () => {
    const { email, session, login } = await newAccount();
    const forgot = (address: string) => post('/auth/forgot', { email: address });
    const [known, unknown] = [await forgot(email), await forgot('nobody-here@example.org')];
    expect(known.status).toBe(202);
    expect(unknown.body).toEqual(known.body);
    await vi.waitFor(() => expect(mail).toHaveBeenCalledOnce());
    const token = /reset-password#([\w-]+)/.exec(mail.mock.calls[0]![0].text)![1]!;
    const stored = await t.db.as(OWNER, (tx) => tx.rows<{ token_hash: string }>('select token_hash from public.password_resets'));
    expect(JSON.stringify(stored)).not.toContain(token);

    const reset = () => post('/auth/reset', { token, password: 'a brand new one' });
    expect((await reset()).status).toBe(204);
    expect((await reset()).body.error.code).toBe('reset_link_expired');
    expect((await login()).status).toBe(401);
    expect((await login('a brand new one')).status).toBe(200);
    expect((await post('/auth/refresh', { refreshToken: session.refreshToken })).status).toBe(401);
  });

  it('limits requests per visitor', async () => {
    const from = (ip: string) => request(t.realTokensApp).post('/api/v1/auth/forgot').set('X-Forwarded-For', ip).send({ email: 'a@example.org' });
    for (let i = 0; i < 5; i++) expect((await from('203.0.113.9')).status).toBe(202);
    const blocked = await from('203.0.113.9');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    // A made-up address in front does not help: only the last one counts.
    expect((await from('1.2.3.4, 203.0.113.9')).status).toBe(429);
    expect((await from('203.0.113.10')).status).toBe(202);
  });

  it('keeps a log that only admins read, without secrets', async () => {
    await save({ contact_whatsapp: '0771234567' }).expect(200);
    await vi.waitFor(async () => {
      const log = (await api('get', '/admin/activity', t.users.admin)).body.data as { action: string; detail: string }[];
      expect(log).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'Changed connection settings', detail: 'contact_whatsapp set' }), expect.objectContaining({ action: 'Signed in' })]));
      expect(JSON.stringify(log)).not.toMatch(/hunter2|0771234567|correct horse/);
    });
    await api('get', '/admin/activity', t.users.agent).expect(403);
    expect(await t.db.as({ kind: 'user', userId: t.users.agent }, (tx) => tx.rows('select id from public.audit_log'))).toEqual([]);
  });
});

describe('site assistant', () => {
  const ask = async (...said: string[]) => {
    const messages = said.flatMap((text, i) => [...(i ? [{ role: 'assistant', text: 'Yes?' }] : []), { role: 'user', text }]);
    const res = await api('post', '/chat').send({ messages });
    expect(res.status).toBe(200);
    return res.text.trim().split('\n').map((l) => JSON.parse(l) as ChatEvent);
  };
  const text = (events: ChatEvent[]) => events.flatMap((e) => (e.type === 'text' ? [e.text] : [])).join('');
  const vendors = (events: ChatEvent[]) => events.flatMap((e) => (e.type === 'vendors' ? e.vendors : []));

  it('finds real vendors without any key', async () => {
    const cars = await ask('show me wedding cars');
    expect(vendors(cars).length).toBeGreaterThan(0);
    expect(cars.at(-1)).toEqual({ type: 'done' });
    // The date from the next message narrows down the last search.
    const free = await ask('wedding cars please', `on ${WEDDING_DAY}`);
    expect(text(free)).toContain('Friday, 14 February 2031');
    expect(vendors(await ask('wedding cars under 1000'))).not.toHaveLength(0);
    expect(text(await ask('How do I pay the photographer?'))).toContain('advance');
    expect(vendors(await ask('hello'))).toHaveLength(0);
  });

  it('refuses long or empty input', async () => {
    await api('post', '/chat').send({ messages: [{ role: 'user', text: 'x'.repeat(601) }] }).expect(400);
    await api('post', '/chat').send({ messages: [] }).expect(400);
  });

  it('uses the model with a key, and falls back when it fails or the day’s limit is reached', async () => {
    expect((await api('get', '/catalog/meta')).body.data.chatUsesModel).toBe(false);
    await save({ assistant_key: 'key-key-key-key', assistant_daily_limit: '2' }).expect(200);
    expect((await api('get', '/catalog/meta')).body.data).toMatchObject({ chatUsesModel: true, contact: { whatsapp: '94771234567' } });
    model.mockImplementationOnce(async (_o, _m, emit) => emit({ type: 'text', text: 'From the model' }));
    expect(text(await ask('wedding cars'))).toBe('From the model');
    model.mockRejectedValueOnce(new Error('down'));
    expect(vendors(await ask('wedding cars')).length).toBeGreaterThan(0);
    model.mockClear();
    expect(vendors(await ask('wedding cars')).length).toBeGreaterThan(0);
    expect(model).not.toHaveBeenCalled();
  });
});
