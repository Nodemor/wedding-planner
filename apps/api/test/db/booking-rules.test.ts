import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../src/db/client';
import { createTestDb, OWNER } from '../helpers/test-db';

const POLICY = 'Full refund of the advance up to 30 days before the wedding.';

/** The real migrations' RLS policies, triggers and booking functions, called directly in SQL. */
describe('database booking rules', () => {
  let db: Database;
  // Runs as the database owner, bypassing RLS, to set up and inspect.
  const query = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => ({
    rows: await db.as(OWNER, (tx) => tx.rows<T>(sql, params)),
  });
  /** Runs SQL the way the API does for a signed-in user: role `authenticated` plus their id. */
  const asUser = <T = Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) =>
    db.as({ kind: 'user', userId }, (tx) => tx.rows<T>(sql, params));

  const ids = {
    customerA: randomUUID(),
    customerB: randomUUID(),
    vendorOwner: randomUUID(),
    agent: randomUUID(),
    vendor: randomUUID(),
    listing: randomUUID(),
    spareListing: randomUUID(),
    weddingA: randomUUID(),
    weddingB: randomUUID(),
  };
  const day = '2030-06-15';

  const requestBooking = (userId: string, weddingId: string) =>
    asUser<{ id: string; status: string }>(userId, 'select * from public.request_booking($1, $2)', [
      weddingId,
      ids.listing,
    ]);

  beforeAll(async () => {
    db = await createTestDb();

    // Creating auth users fires the signup trigger, which creates profiles.
    await query(
      `insert into auth.users (id, email, aud, role, raw_user_meta_data)
       values ($1, $2, 'authenticated', 'authenticated', '{"role":"customer"}'),
              ($3, $4, 'authenticated', 'authenticated', '{"role":"customer"}'),
              ($5, $6, 'authenticated', 'authenticated', '{"role":"vendor"}'),
              ($7, $8, 'authenticated', 'authenticated', '{"role":"admin"}') returning 1 as ok`,
      [
        ids.customerA, `a-${ids.customerA}@example.test`,
        ids.customerB, `b-${ids.customerB}@example.test`,
        ids.vendorOwner, `v-${ids.vendorOwner}@example.test`,
        ids.agent, `g-${ids.agent}@example.test`,
      ],
    );
    // The agent signed up asking to be an admin; the signup trigger must have ignored that.
    const { rows } = await query<{ role: string }>('select role from public.profiles where id = $1', [ids.agent]);
    signupRoleOfWouldBeAdmin = rows[0]?.role;
    // Promote them to agent, as an admin would.
    await query(`update public.profiles set role = 'agent' where id = $1 returning 1 as ok`, [ids.agent]);

    await query(
      `insert into public.vendors (id, owner_id, business_name, slug, category, verification_status, cancellation_policy, portfolio_managed)
       values ($1, $2, 'Test Cars', $3, 'wedding_car', 'verified', $4, true) returning 1 as ok`,
      [ids.vendor, ids.vendorOwner, `test-cars-${ids.vendor.slice(0, 8)}`, POLICY],
    );
    await query(
      `insert into public.listings (id, vendor_id, title, kind, base_price)
       values ($1, $2, 'Vintage Benz', 'car', 60000), ($3, $2, 'Spare car', 'car', 30000) returning 1 as ok`,
      [ids.listing, ids.vendor, ids.spareListing],
    );
    await query(
      `insert into public.weddings (id, customer_id, wedding_date) values ($1, $2, $4), ($3, $5, $4) returning 1 as ok`,
      [ids.weddingA, ids.customerA, ids.weddingB, day, ids.customerB],
    );
  });

  afterAll(async () => {
    await query('delete from public.weddings where id = any($1::uuid[]) returning id', [[ids.weddingA, ids.weddingB]]);
    await query('delete from public.vendors where id = $1 returning id', [ids.vendor]);
    await query('delete from auth.users where id = any($1::uuid[]) returning id', [[ids.customerA, ids.customerB, ids.vendorOwner, ids.agent]]);
    await db.close();
  });

  let signupRoleOfWouldBeAdmin: string | undefined;
  let winner: { userId: string; weddingId: string; bookingId: string };
  let loser: { userId: string; weddingId: string };

  it('signup cannot self-assign a staff role', () => {
    expect(signupRoleOfWouldBeAdmin).toBe('customer');
  });

  it('two customers cannot hold the same listing on the same date, even at the same instant', async () => {
    const results = await Promise.allSettled([
      requestBooking(ids.customerA, ids.weddingA),
      requestBooking(ids.customerB, ids.weddingB),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toMatchObject({ status: 409, code: 'listing_already_booked' });

    const aWon = results[0].status === 'fulfilled';
    const booking = (fulfilled[0] as PromiseFulfilledResult<Array<{ id: string; status: string }>>).value[0]!;
    expect(booking.status).toBe('requested');
    winner = {
      userId: aWon ? ids.customerA : ids.customerB,
      weddingId: aWon ? ids.weddingA : ids.weddingB,
      bookingId: booking.id,
    };
    loser = { userId: aWon ? ids.customerB : ids.customerA, weddingId: aWon ? ids.weddingB : ids.weddingA };

    const { rows } = await query(
      `select count(*)::int as n from public.bookings
       where listing_id = $1 and event_date = $2 and status <> 'cancelled'`,
      [ids.listing, day],
    );
    expect(rows[0]!.n).toBe(1);
  });

  it("customers cannot see each other's bookings", async () => {
    expect(await asUser(winner.userId, 'select id from public.bookings')).toHaveLength(1);
    expect(await asUser(loser.userId, 'select id from public.bookings')).toHaveLength(0);
  });

  it('shows the date as held on the public calendar without revealing who holds it', async () => {
    const rows = await asUser<{ day: string; state: string }>(
      loser.userId,
      'select day::text, state from public.listing_calendar($1, $2, $2)',
      [ids.listing, day],
    );
    expect(rows).toEqual([{ day, state: 'held' }]);
  });

  // Regression: with no agent assigned, `assigned_agent_id = uid` is NULL, which once let this through.
  it("a customer cannot book a free listing into another couple's wedding", async () => {
    await expect(
      asUser(loser.userId, 'select * from public.request_booking($1, $2)', [winner.weddingId, ids.spareListing]),
    ).rejects.toMatchObject({ status: 404, code: 'wedding_not_found' });
  });

  it('customers cannot write bookings directly, bypassing the booking functions', async () => {
    await expect(
      asUser(
        loser.userId,
        `insert into public.bookings (wedding_id, listing_id, vendor_id, customer_id, event_date, status, price)
         values ($1, $2, $3, $4, '2030-07-01', 'confirmed', 1) returning 1 as ok`,
        [loser.weddingId, ids.listing, ids.vendor, loser.userId],
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('vendors cannot change their own verification status or commission', async () => {
    await expect(
      asUser(ids.vendorOwner, `update public.vendors set verification_status = 'pending' where id = $1 returning 1 as ok`, [ids.vendor]),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      asUser(ids.vendorOwner, `update public.vendors set commission_percent = 0 where id = $1 returning 1 as ok`, [ids.vendor]),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('vendors cannot feature themselves or switch on the managed portfolio service', async () => {
    await expect(
      asUser(ids.vendorOwner, `update public.vendors set featured_until = now() + interval '30 days' where id = $1 returning 1 as ok`, [ids.vendor]),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      asUser(ids.vendorOwner, `update public.vendors set portfolio_managed = false where id = $1 returning 1 as ok`, [ids.vendor]),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('vendors cannot sign up in a phase 2 category before it opens', async () => {
    await expect(
      asUser(
        ids.vendorOwner,
        `insert into public.vendors (owner_id, business_name, slug, category) values ($1, 'Saree Studio', $2, 'bridal_wear') returning 1 as ok`,
        [ids.vendorOwner, `saree-${ids.vendor.slice(0, 8)}`],
      ),
    ).rejects.toMatchObject({ status: 409, code: 'category_not_open' });
  });

  it('a verified vendor cannot remove their cancellation policy, and bookings keep a copy', async () => {
    await expect(
      asUser(ids.vendorOwner, `update public.vendors set cancellation_policy = null where id = $1 returning 1 as ok`, [ids.vendor]),
    ).rejects.toMatchObject({ status: 409, code: 'cancellation_policy_required' });
    const { rows } = await query('select cancellation_policy from public.bookings where listing_id = $1', [ids.listing]);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.cancellation_policy).toBe(POLICY);
  });

  it("vendors' own portfolio edits go live and are logged", async () => {
    await asUser(ids.vendorOwner, `update public.vendors set description = 'Classic cars for Matara weddings' where id = $1 returning 1 as ok`, [
      ids.vendor,
    ]);
    const { rows } = await query(
      `select editor_id, target, status, changes from public.portfolio_edits where vendor_id = $1`,
      [ids.vendor],
    );
    expect(rows).toEqual([
      {
        editor_id: ids.vendorOwner,
        target: 'vendor',
        status: 'approved',
        changes: { description: 'Classic cars for Matara weddings' },
      },
    ]);
  });

  it("an agent's portfolio edit stays pending until the vendor approves it", async () => {
    const [edit] = await asUser<{ id: string; status: string }>(
      ids.agent,
      `insert into public.portfolio_edits (vendor_id, target, changes)
       values ($1, 'vendor', '{"business_name":"Test Cars (Matara)"}') returning id, status`,
      [ids.vendor],
    );
    expect(edit!.status).toBe('pending');
    const before = await query('select business_name from public.vendors where id = $1', [ids.vendor]);
    expect(before.rows[0]!.business_name).toBe('Test Cars');

    await asUser(ids.vendorOwner, `update public.portfolio_edits set status = 'approved' where id = $1 returning 1 as ok`, [edit!.id]);
    const after = await query('select business_name from public.vendors where id = $1', [ids.vendor]);
    expect(after.rows[0]!.business_name).toBe('Test Cars (Matara)');
  });

  it('customers cannot make themselves admins', async () => {
    await expect(
      asUser(loser.userId, `update public.profiles set role = 'admin' where id = $1 returning 1 as ok`, [loser.userId]),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('reviews are refused until the booking is completed', async () => {
    await expect(
      asUser(winner.userId, `insert into public.reviews (booking_id, rating) values ($1, 5) returning 1 as ok`, [winner.bookingId]),
    ).rejects.toMatchObject({ status: 409, code: 'reviews_require_completed_booking' });
  });

  it('after the agent is assigned and the vendor declines, the other couple can book the date', async () => {
    const [wedding] = await asUser<{ assigned_agent_id: string }>(
      ids.agent,
      'select * from public.assign_agent($1)',
      [winner.weddingId],
    );
    expect(wedding!.assigned_agent_id).toBe(ids.agent);

    const [pending] = await asUser<{ status: string; respond_by: string }>(
      winner.userId,
      'select status, respond_by from public.bookings where id = $1',
      [winner.bookingId],
    );
    expect(pending!.status).toBe('pending_vendor');
    expect(Date.parse(pending!.respond_by)).toBeGreaterThan(Date.now() + 23 * 3_600_000);

    // The loser still can't book while it's pending.
    await expect(requestBooking(loser.userId, loser.weddingId)).rejects.toMatchObject({ status: 409 });

    const [declined] = await asUser<{ status: string }>(
      ids.vendorOwner,
      'select * from public.respond_to_booking($1, false, $2)',
      [winner.bookingId, 'Car booked for another event'],
    );
    expect(declined!.status).toBe('declined');

    const [booking] = await requestBooking(loser.userId, loser.weddingId);
    expect(booking!.status).toBe('requested');
  });

  it('once the vendor accepts, the date is locked in availability', async () => {
    const [w] = await asUser<{ id: string }>(ids.agent, 'select * from public.assign_agent($1)', [loser.weddingId]);
    const [b] = await asUser<{ id: string }>(
      loser.userId,
      `select id from public.bookings where wedding_id = $1 and status = 'pending_vendor'`,
      [w!.id],
    );
    await asUser(ids.vendorOwner, 'select * from public.respond_to_booking($1, true)', [b!.id]);

    const { rows } = await query(
      'select status, booking_id from public.availability where listing_id = $1 and date = $2',
      [ids.listing, day],
    );
    expect(rows).toEqual([{ status: 'booked', booking_id: b!.id }]);

    // ...and the vendor can't quietly unblock it.
    await expect(
      asUser(ids.vendorOwner, `update public.availability set status = 'available' where listing_id = $1 returning 1 as ok`, [
        ids.listing,
      ]),
    ).resolves.toEqual([]); // RLS hides booked rows from vendor updates: 0 rows changed
    const after = await query('select status from public.availability where listing_id = $1 and date = $2', [
      ids.listing,
      day,
    ]);
    expect(after.rows[0]!.status).toBe('booked');
  });
});
