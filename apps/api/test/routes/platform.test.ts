import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bearer, buildTestApp, WEDDING_DAY, type TestApp } from '../helpers/test-app';

// The flows the web app is built on: accounts, pricing, packages, payments, admin.
let t: TestApp;
beforeAll(async () => {
  t = await buildTestApp();
});
const api = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, user?: string) => {
  const r = request(t.app)[method](`/api/v1${path}`);
  return user ? r.set(bearer(user)) : r;
};

describe('accounts', () => {
  const email = `couple-${Date.now()}@example.test`;
  const post = (path: string, body: object) => request(t.realTokensApp).post(`/api/v1/auth${path}`).send(body);

  it('signs up, signs in, refreshes and reads the profile with real tokens', async () => {
    const up = await post('/signup', { email, password: 'correct horse', fullName: 'Ama Silva' });
    expect(up.status).toBe(201);
    expect((await post('/signup', { email, password: 'correct horse', fullName: 'Ama Silva' })).body.error.code).toBe('email_taken');

    const session = (await post('/login', { email: email.toUpperCase(), password: 'correct horse' })).body.data;
    const me = await request(t.realTokensApp).get('/api/v1/me').set('Authorization', `Bearer ${session.accessToken}`);
    expect(me.body.data).toMatchObject({ email, fullName: 'Ama Silva', role: 'customer', unread: 0 });

    expect((await post('/refresh', { refreshToken: session.refreshToken })).status).toBe(200);
    // One kind of token can't stand in for the other.
    expect((await post('/refresh', { refreshToken: session.accessToken })).status).toBe(401);
    expect((await request(t.realTokensApp).get('/api/v1/me').set('Authorization', `Bearer ${session.refreshToken}`)).status).toBe(401);
  });

  it('changing the password ends other sessions', async () => {
    const other = (await post('/login', { email, password: 'correct horse' })).body.data;
    const change = (currentPassword: string) =>
      request(t.realTokensApp).post('/api/v1/auth/password').set('Authorization', `Bearer ${other.accessToken}`).send({ currentPassword, newPassword: 'battery staple' });
    expect((await change('wrong one')).status).toBe(400);
    const changed = await change('correct horse');
    expect(changed.status).toBe(200);
    // This device keeps working with the session it gets back.
    expect((await post('/refresh', { refreshToken: changed.body.data.refreshToken })).status).toBe(200);
    expect((await post('/refresh', { refreshToken: other.refreshToken })).status).toBe(401);
    expect((await post('/login', { email, password: 'battery staple' })).status).toBe(200);
  });

  it('cannot sign up as staff, and slows down password guessing', async () => {
    expect((await post('/signup', { email: 'x@example.test', password: 'long enough', fullName: 'Xx', role: 'admin' })).status).toBe(400);
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await post('/login', { email: 'nobody@example.test', password: 'guess' })).status;
    expect(last).toBe(429);
  });
});

describe('pricing', () => {
  it('multiplies per-guest prices by the guest list and respects capacity', async () => {
    const vendor = await t.addVendor(t.users.vendorOwner, 'Big Hall', 'verified', 'venue_hotel');
    const hall = await t.addListing(vendor, { price: 4800, pricing: 'per_guest', capacity: 250 });
    const small = await t.addListing(vendor, { price: 4800, pricing: 'per_guest', capacity: 80 });
    const book = (listingId: string, weddingId = t.weddings.weddingA, user = t.users.customerA) =>
      api('post', '/bookings', user).send({ weddingId, listingId });

    expect((await book(small)).body.error.code).toBe('over_capacity');
    expect((await book(hall, t.weddings.weddingBLater, t.users.customerB)).body.error.code).toBe('guest_count_required');
    expect((await book(hall)).body.data).toMatchObject({ quantity: 200, unitPrice: 4800, price: 960_000, advanceAmount: 240_000 });
  });

  it('asks for a quantity when something is sold by the unit', async () => {
    const vendor = await t.addVendor(t.users.vendorOwner, 'Cakes', 'verified', 'cake_food');
    const listingId = await t.addListing(vendor, { price: 3500, pricing: 'per_unit' });
    const body = { weddingId: t.weddings.weddingA, listingId };
    expect((await api('post', '/bookings', t.users.customerA).send(body)).body.error.code).toBe('quantity_required');
    expect((await api('post', '/bookings', t.users.customerA).send({ ...body, quantity: 5 })).body.data.price).toBe(17_500);
  });
});

describe('from request to review', () => {
  it('runs the whole booking: assign, accept, pay, commission, notifications', async () => {
    const f = await buildTestApp();
    const call = (m: 'get' | 'post', p: string, u: string) => request(f.app)[m](`/api/v1${p}`).set(bearer(u));
    const { customerA, vendorOwner, agent, admin } = f.users;

    const booking = (await call('post', '/bookings', customerA).send({ weddingId: f.weddings.weddingA, listingId: f.listing })).body.data;
    await call('post', `/weddings/${f.weddings.weddingA}/assign-agent`, agent).send({}).expect(200);

    const inbox = (await call('get', '/me/notifications', vendorOwner)).body.data;
    expect(inbox[0]).toMatchObject({ title: 'New request for Vintage Benz', href: '/studio/bookings' });

    const pay = (amount: number) => call('post', `/bookings/${booking.id}/payments`, agent).send({ kind: 'advance', amount, method: 'cash' });
    expect((await pay(100)).body.error.code).toBe('booking_not_accepted');
    await call('post', `/bookings/${booking.id}/respond`, vendorOwner).send({ accept: true }).expect(200);

    await pay(10_000).expect(201);
    expect((await call('get', `/bookings/${booking.id}`, customerA)).body.data).toMatchObject({ status: 'accepted', paidAmount: 10_000 });
    await pay(8_750).expect(201);
    expect((await call('get', `/bookings/${booking.id}`, vendorOwner)).body.data).toMatchObject({
      status: 'confirmed', paidAmount: 18_750, customer: { fullName: 'Nimali Fernando' },
    });

    const commission = (await call('get', '/admin/payments', admin)).body.data.find(
      (p: { kind: string; bookingId: string }) => p.kind === 'commission' && p.bookingId === booking.id,
    );
    expect(commission).toMatchObject({ amount: 7_500, status: 'pending' });
    expect((await call('post', `/admin/payments/${commission.id}/settle`, agent)).status).toBe(403);
    await call('post', `/admin/payments/${commission.id}/settle`, admin).expect(200);

    expect((await call('post', `/bookings/${booking.id}/complete`, agent)).body.error.code).toBe('event_not_happened_yet');
    expect((await call('post', `/bookings/${booking.id}/review`, customerA).send({ rating: 5 })).status).toBe(409);
  });
});

describe('custom requests', () => {
  it('a couple asks, the agent arranges, and nobody else sees it', async () => {
    const { customerA, customerB, admin, vendorOwner } = t.users;
    const path = `/weddings/${t.weddings.weddingA}/custom-requests`;
    const asked = await api('post', path, customerA).send({ title: 'A saree designer from Galle', budget: 90000 });
    expect(asked.status).toBe(201);
    expect(asked.body.data).toMatchObject({ status: 'open', vendorName: null, budget: 90000 });

    const one = `/weddings/custom-requests/${asked.body.data.id}`;
    // Couples describe what they want; who was found and for how much is the agent's to say.
    const cheat = await api('patch', one, customerA).send({ status: 'arranged', vendorName: 'My cousin', price: 1 });
    expect(cheat.body.error.code).toBe('only_the_agent_can_arrange');
    expect((await api('patch', one, admin).send({ status: 'arranged' })).status).toBeGreaterThanOrEqual(400);

    const arranged = await api('patch', one, admin).send({ status: 'arranged', vendorName: 'Galle Saree Studio', vendorPhone: '0710000000', price: 85000 });
    expect(arranged.body.data).toMatchObject({ status: 'arranged', vendorName: 'Galle Saree Studio', price: 85000 });
    const bell = await api('get', '/me/notifications', customerA);
    expect(JSON.stringify(bell.body)).toContain('Galle Saree Studio is arranged');

    expect((await api('get', path, customerB)).body.data).toEqual([]);
    expect((await api('patch', one, customerB).send({ title: 'Mine now' })).status).toBe(404);
    expect((await api('get', path, vendorOwner)).body.data).toEqual([]);
    expect((await api('post', path, customerB).send({ title: 'Sneaking in' })).status).toBe(403);
  });
});

describe('packages', () => {
  it('requests every free vendor and turns busy ones into tasks', async () => {
    const f = await buildTestApp();
    const second = await f.addListing(f.vendor, { price: 20_000 });
    // Someone else already has the first listing that day.
    await request(f.app).post('/api/v1/bookings').set(bearer(f.users.customerB)).send({ weddingId: f.weddings.weddingB, listingId: f.listing }).expect(201);

    const pkg = await request(f.app).post('/api/v1/packages').set(bearer(f.users.admin)).send({
      title: 'Small and sweet', isPublished: true, price: 90_000,
      items: [{ listingId: f.listing }, { listingId: second }, { category: 'astrologer', notes: 'Nekath consultation' }],
    });
    expect(pkg.status).toBe(201);
    expect(pkg.body.data.items).toHaveLength(3);

    const path = `/api/v1/weddings/${f.weddings.weddingA}`;
    const res = await request(f.app).post(`${path}/package`).set(bearer(f.users.customerA)).send({ packageId: pkg.body.data.id });
    expect(res.body.data).toEqual({ requested: 1, tasks: 2 });
    expect((await request(f.app).get(`${path}/tasks`).set(bearer(f.users.customerA))).body.data).toHaveLength(2);
    // Not theirs to touch.
    expect((await request(f.app).post(`${path}/package`).set(bearer(f.users.customerB)).send({ packageId: pkg.body.data.id })).status).toBe(404);
  });

  it('keeps drafts private and only admins can write', async () => {
    const draft = (await api('post', '/packages', t.users.admin).send({ title: 'Draft', items: [{ category: 'cake_food' }] })).body.data;
    expect((await api('get', `/packages/${draft.id}`)).status).toBe(404);
    expect((await api('get', `/packages/${draft.slug}`, t.users.admin)).status).toBe(200);
    expect((await api('put', `/packages/${draft.id}`, t.users.agent).send({ title: 'Mine', items: [{ category: 'cake_food' }] })).status).toBe(403);
    expect((await api('delete', `/packages/${draft.id}`, t.users.admin)).status).toBe(204);
  });
});

describe('catalogue', () => {
  it('finds vendors by date and hides contact details', async () => {
    const f = await buildTestApp();
    const find = async (query: string) =>
      (await request(f.app).get(`/api/v1/catalog/vendors?${query}`)).body.data.find((v: { id: string }) => v.id === f.vendor);
    const found = await find('category=wedding_car');
    expect(found).toMatchObject({ fromPrice: 75_000, listingCount: 1, freeListingCount: null });
    expect(await find(`date=${WEDDING_DAY}`)).toMatchObject({ freeListingCount: 1 });
    expect(await find('maxPrice=1000')).toBeUndefined();

    await request(f.app).post('/api/v1/bookings').set(bearer(f.users.customerA)).send({ weddingId: f.weddings.weddingA, listingId: f.listing }).expect(201);
    expect(await find(`date=${WEDDING_DAY}`)).toBeUndefined();

    const page = (await request(f.app).get(`/api/v1/catalog/vendors/${found.slug}`)).body.data;
    expect(page.listings).toHaveLength(1);
    expect(page).not.toHaveProperty('phone');
    expect(page).not.toHaveProperty('ownerId');
  });

  it('opening a category shows it to the public', async () => {
    const isOpen = async () =>
      (await api('get', '/catalog/categories')).body.data.find((c: { category: string }) => c.category === 'invitations').isOpen;
    expect(await isOpen()).toBe(false);
    expect((await api('patch', '/admin/categories/invitations', t.users.agent).send({ isOpen: true })).status).toBe(403);
    await api('patch', '/admin/categories/invitations', t.users.admin).send({ isOpen: true }).expect(200);
    expect(await isOpen()).toBe(true);
    await api('patch', '/admin/categories/invitations', t.users.admin).send({ isOpen: false }).expect(200);
  });
});

describe('admin', () => {
  it('is closed to everyone else', async () => {
    for (const path of ['/admin/overview', '/admin/users', '/admin/payments', '/admin/reviews']) {
      expect((await api('get', path)).status).toBe(401);
      for (const user of [t.users.customerA, t.users.vendorOwner, t.users.agent]) expect((await api('get', path, user)).status).toBe(403);
      expect((await api('get', path, t.users.admin)).status).toBe(200);
    }
  });

  it('summarises the business and lists users with their email', async () => {
    const o = (await api('get', '/admin/overview', t.users.admin)).body.data;
    expect(o.weddingsByMonth).toHaveLength(12);
    expect(o.vendorsPending).toBeGreaterThan(0);
    const users = (await api('get', '/admin/users?role=agent', t.users.admin)).body.data;
    expect(users.every((u: { role: string; email: string }) => u.role === 'agent' && u.email.includes('@'))).toBe(true);
  });

  it('changes roles, but not your own, and frees a former agent’s weddings', async () => {
    const f = await buildTestApp();
    await f.assign(f.weddings.weddingA);
    const setRole = (id: string, role: string) => request(f.app).patch(`/api/v1/admin/users/${id}/role`).set(bearer(f.users.admin)).send({ role });
    expect((await setRole(f.users.admin, 'customer')).body.error.code).toBe('own_role');
    expect((await setRole(f.users.agent, 'customer')).status).toBe(200);
    const w = await request(f.app).get(`/api/v1/weddings/${f.weddings.weddingA}`).set(bearer(f.users.customerA));
    expect(w.body.data.assignedAgentId).toBeNull();
  });

  it('proposed edits wait for the vendor', async () => {
    const id = (await api('post', `/vendors/${t.vendor}/edits`, t.users.admin).send({ target: 'vendor', changes: { tagline: 'Classic cars' } })).body.data.id;
    const review = (user: string) => api('post', `/portfolio-edits/${id}/review`, user).send({ approve: true });
    expect((await review(t.users.admin)).status).toBe(403);
    expect((await review(t.users.vendorOwner)).body.data.status).toBe('approved');
    expect((await api('get', `/vendors/${t.vendor}/detail`, t.users.vendorOwner)).body.data.tagline).toBe('Classic cars');
  });
});

describe('studio', () => {
  it('lets the owner manage photos and packages, and nobody else', async () => {
    const path = `/listings/${t.listing}`;
    expect((await api('post', `${path}/gigs`, t.users.otherVendorOwner).send({ title: 'Hijack', price: 1 })).status).toBe(403);
    const gig = (await api('post', `${path}/gigs`, t.users.vendorOwner).send({ title: 'Full day', price: 90_000, inclusions: ['Driver', 'Flowers'] })).body.data;
    expect(gig.inclusions).toEqual(['Driver', 'Flowers']);
    expect((await api('patch', `/listings/gigs/${gig.id}`, t.users.vendorOwner).send({ price: 95_000 })).body.data.price).toBe(95_000);
    expect((await api('patch', `/listings/gigs/${gig.id}`, t.users.otherVendorOwner).send({ price: 1 })).status).toBe(404);

    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    const up = await api('post', '/uploads', t.users.vendorOwner).set('Content-Type', 'image/png').send(png);
    expect(up.body.data.url).toMatch(/^\/media\/u\/[\w-]+\.png$/);
    expect((await api('get', up.body.data.url.replace('/media/u/', '/media/'))).status).toBe(200);
    const fake = await api('post', '/uploads', t.users.vendorOwner).set('Content-Type', 'image/png').send(Buffer.from('<svg onload=alert(1)></svg>'));
    expect(fake.body.error.code).toBe('not_an_image');
    expect((await api('post', `${path}/media`, t.users.vendorOwner).send({ url: up.body.data.url })).status).toBe(201);
    expect((await api('post', `${path}/media`, t.users.vendorOwner).send({ url: 'javascript:alert(1)' })).status).toBe(400);
  });
});
