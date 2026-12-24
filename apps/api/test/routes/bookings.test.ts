import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, buildTestApp, WEDDING_DAY, type TestApp } from '../helpers/test-app';

describe('POST /api/v1/bookings', () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await buildTestApp();
  });

  const book = (userId: string, weddingId: string, listingId = t.listing) =>
    request(t.app).post('/api/v1/bookings').set(bearer(userId)).send({ weddingId, listingId });

  it('requires a signed-in user', async () => {
    const res = await request(t.app)
      .post('/api/v1/bookings')
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('authentication_required');
  });

  it('rejects an invalid token', async () => {
    const res = await request(t.app)
      .post('/api/v1/bookings')
      .set('Authorization', 'Bearer not-a-real-token')
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_token');
  });

  it('does not let vendors book', async () => {
    const res = await book(t.users.vendorOwner, t.weddings.weddingA);
    expect(res.status).toBe(403);
  });

  it('validates the body', async () => {
    const res = await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: 'not-a-uuid' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(
      expect.arrayContaining(['weddingId', 'listingId']),
    );
  });

  it('creates a requested booking that holds the date', async () => {
    const res = await book(t.users.customerA, t.weddings.weddingA);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      listingId: t.listing,
      eventDate: WEDDING_DAY,
      status: 'requested',
      price: 75_000,
      advanceAmount: 18_750,
    });
    expect(res.headers.location).toBe(`/api/v1/bookings/${res.body.data.id}`);
  });

  it('stops a second customer booking the same listing on the same date', async () => {
    expect((await book(t.users.customerA, t.weddings.weddingA)).status).toBe(201);

    const res = await book(t.users.customerB, t.weddings.weddingB);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('listing_already_booked');
    expect(await t.bookingsFor(t.listing)).toHaveLength(1);
  });

  it('lets exactly one of two simultaneous requests win', async () => {
    const results = await Promise.all([
      book(t.users.customerA, t.weddings.weddingA),
      book(t.users.customerB, t.weddings.weddingB),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await t.bookingsFor(t.listing)).toHaveLength(1);
  });

  it('allows the same listing on a different date', async () => {
    expect((await book(t.users.customerA, t.weddings.weddingA)).status).toBe(201);
    expect((await book(t.users.customerB, t.weddings.weddingBLater)).status).toBe(201);
  });

  it("does not let a customer book into someone else's wedding", async () => {
    const res = await book(t.users.customerB, t.weddings.weddingA);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('wedding_not_found');
  });

  it('notifies the vendor straight away when the wedding already has an agent', async () => {
    await t.assign(t.weddings.weddingA);
    const res = await book(t.users.customerA, t.weddings.weddingA);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending_vendor');
    expect(await t.inbox(t.users.vendorOwner)).toEqual(['New request for Vintage Benz']);
  });
});

describe('booking flow after the request', () => {
  it('assigning an agent sends requested bookings to the vendor', async () => {
    const t = await buildTestApp();
    await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing })
      .expect(201);

    const res = await request(t.app)
      .post(`/api/v1/weddings/${t.weddings.weddingA}/assign-agent`)
      .set(bearer(t.users.agent))
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.assignedAgentId).toBe(t.users.agent);
    expect((await t.bookingsFor(t.listing))[0]?.status).toBe('pending_vendor');
    expect(await t.inbox(t.users.vendorOwner)).toEqual(['New request for Vintage Benz']);
  });

  it('customers cannot assign agents', async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post(`/api/v1/weddings/${t.weddings.weddingA}/assign-agent`)
      .set(bearer(t.users.customerA))
      .send({});
    expect(res.status).toBe(403);
  });

  it('the vendor accepts, and must give a reason to decline', async () => {
    const t = await buildTestApp();
    await t.assign(t.weddings.weddingA);
    await t.assign(t.weddings.weddingB);
    const created = await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing })
      .expect(201);
    const id = created.body.data.id as string;

    const noReason = await request(t.app)
      .post(`/api/v1/bookings/${id}/respond`)
      .set(bearer(t.users.vendorOwner))
      .send({ accept: false });
    expect(noReason.status).toBe(400);

    const notMine = await request(t.app)
      .post(`/api/v1/bookings/${id}/respond`)
      .set(bearer(t.users.otherVendorOwner))
      .send({ accept: true });
    expect(notMine.status).toBe(404);

    const accepted = await request(t.app)
      .post(`/api/v1/bookings/${id}/respond`)
      .set(bearer(t.users.vendorOwner))
      .send({ accept: true });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('accepted');
    expect((await t.inbox(t.users.customerA))[0]).toMatch(/Matara Wedding Cars/);

    const again = await request(t.app)
      .post(`/api/v1/bookings/${id}/respond`)
      .set(bearer(t.users.vendorOwner))
      .send({ accept: true });
    expect(again.status).toBe(409);
  });

  it('a declined booking frees the date for another couple', async () => {
    const t = await buildTestApp();
    await t.assign(t.weddings.weddingA);
    const first = await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing })
      .expect(201);

    await request(t.app)
      .post(`/api/v1/bookings/${first.body.data.id}/respond`)
      .set(bearer(t.users.vendorOwner))
      .send({ accept: false, reason: 'Car is in for repairs that week' })
      .expect(200);

    await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerB))
      .send({ weddingId: t.weddings.weddingB, listingId: t.listing })
      .expect(201);
  });
});

describe('GET /api/v1/bookings', () => {
  it("only shows a customer their own bookings", async () => {
    const t = await buildTestApp();
    await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing })
      .expect(201);

    const mine = await request(t.app).get('/api/v1/bookings').set(bearer(t.users.customerA));
    const theirs = await request(t.app).get('/api/v1/bookings').set(bearer(t.users.customerB));
    expect(mine.body.total).toBe(1);
    expect(theirs.body.total).toBe(0);
  });
});
