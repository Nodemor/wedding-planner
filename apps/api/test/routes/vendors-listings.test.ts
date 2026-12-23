import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { bearer, buildTestApp, WEDDING_DAY } from '../helpers/test-app';

describe('vendors', () => {
  it('lists only verified vendors to the public', async () => {
    const t = await buildTestApp();
    const res = await request(t.app).get('/api/v1/vendors?limit=100');
    expect(res.status).toBe(200);
    const ids = res.body.data.map((v: { id: string }) => v.id);
    expect(ids).toContain(t.vendor);
    expect(ids).not.toContain(t.pendingVendor);
  });

  it('hides the moderation queue from non-staff', async () => {
    const t = await buildTestApp();
    expect((await request(t.app).get('/api/v1/vendors?verificationStatus=pending')).status).toBe(403);
    const res = await request(t.app).get('/api/v1/vendors?verificationStatus=pending&limit=100').set(bearer(t.users.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.map((v: { id: string }) => v.id)).toContain(t.pendingVendor);
  });

  it('rejects unknown categories', async () => {
    const t = await buildTestApp();
    const res = await request(t.app).get('/api/v1/vendors?category=fireworks');
    expect(res.status).toBe(400);
  });

  it('lets a vendor register a business, which starts unverified', async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post('/api/v1/vendors')
      .set(bearer(t.users.vendorOwner))
      .send({ businessName: 'Ruhunu Kandyan Dancers', category: 'dance_music' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      businessName: 'Ruhunu Kandyan Dancers',
      area: 'Matara',
      verificationStatus: 'pending',
    });
    expect(res.body.data.slug).toMatch(/^ruhunu-kandyan-dancers-[0-9a-f]{6}$/);
  });

  it('does not let customers register vendors', async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post('/api/v1/vendors')
      .set(bearer(t.users.customerA))
      .send({ businessName: 'Sneaky Cakes', category: 'cake_food' });
    expect(res.status).toBe(403);
  });

  it('only admins verify vendors', async () => {
    const t = await buildTestApp();
    const path = `/api/v1/vendors/${t.pendingVendor}/verification`;
    expect((await request(t.app).patch(path).set(bearer(t.users.otherVendorOwner)).send({ status: 'verified' })).status).toBe(403);
    const res = await request(t.app).patch(path).set(bearer(t.users.admin)).send({ status: 'verified' });
    expect(res.status).toBe(200);
    expect(res.body.data.verificationStatus).toBe('verified');
  });

  it("does not let a vendor add listings to someone else's business", async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post(`/api/v1/vendors/${t.vendor}/listings`)
      .set(bearer(t.users.otherVendorOwner))
      .send({ title: 'Hijacked car', kind: 'car' });
    expect(res.status).toBe(403);
  });

  it('lets the owner add a listing', async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post(`/api/v1/vendors/${t.vendor}/listings`)
      .set(bearer(t.users.vendorOwner))
      .send({ title: 'White Mercedes E-Class', kind: 'car', capacity: 3, basePrice: 45000 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ vendorId: t.vendor, title: 'White Mercedes E-Class' });
  });
});

describe('listings & availability', () => {
  it('returns 404 for a missing listing', async () => {
    const t = await buildTestApp();
    const res = await request(t.app).get('/api/v1/listings/00000000-0000-4000-8000-000000000000');
    expect(res.status).toBe(404);
  });

  it('shows a held date on the calendar once someone requests it', async () => {
    const t = await buildTestApp();
    await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .send({ weddingId: t.weddings.weddingA, listingId: t.listing })
      .expect(201);

    const res = await request(t.app).get(
      `/api/v1/listings/${t.listing}/availability?from=2031-02-13&to=2031-02-15`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { date: '2031-02-13', status: 'available' },
      { date: WEDDING_DAY, status: 'held' },
      { date: '2031-02-15', status: 'available' },
    ]);
  });

  it('rejects inverted calendar ranges', async () => {
    const t = await buildTestApp();
    const res = await request(t.app).get(`/api/v1/listings/${t.listing}/availability?from=2027-03-01&to=2027-02-01`);
    expect(res.status).toBe(400);
  });

  it('lets the owner block dates but not mark them booked', async () => {
    const t = await buildTestApp();
    const url = `/api/v1/listings/${t.listing}/availability`;

    const blocked = await request(t.app)
      .put(url)
      .set(bearer(t.users.vendorOwner))
      .send({ dates: [{ date: '2027-04-10', status: 'blocked', note: 'Poya day' }] });
    expect(blocked.status).toBe(200);

    const booked = await request(t.app)
      .put(url)
      .set(bearer(t.users.vendorOwner))
      .send({ dates: [{ date: '2027-04-11', status: 'booked' }] });
    expect(booked.status).toBe(400);

    const stranger = await request(t.app)
      .put(url)
      .set(bearer(t.users.otherVendorOwner))
      .send({ dates: [{ date: '2027-04-12', status: 'blocked' }] });
    expect(stranger.status).toBe(403);
  });
});

describe('plumbing', () => {
  it('reports health', async () => {
    const t = await buildTestApp();
    expect((await request(t.app).get('/api/health')).body).toEqual({ ok: true });
  });

  it('returns JSON 404s for unknown routes', async () => {
    const t = await buildTestApp();
    const res = await request(t.app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('route_not_found');
  });

  it('returns 400 for malformed JSON', async () => {
    const t = await buildTestApp();
    const res = await request(t.app)
      .post('/api/v1/bookings')
      .set(bearer(t.users.customerA))
      .set('Content-Type', 'application/json')
      .send('{"weddingId":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });
});
