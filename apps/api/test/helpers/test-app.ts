import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { UserRole } from '@wedding/shared';
import { vi } from 'vitest';
import { createApp } from '../../src/app';
import { localAuth } from '../../src/auth/service';
import type { Database } from '../../src/db/client';
import { repoFactory } from '../../src/repos';
import type { Notifier } from '../../src/services/notifier';
import { createTestDb, OWNER } from './test-db';

export const WEDDING_DAY = '2031-02-14';
export const OTHER_DAY = '2031-03-01';
export const POLICY = 'Full refund of the advance up to 30 days before the wedding.';

let shared: Promise<Database> | undefined;

/** The real app on a real database, with a small Matara cast of its own each time. */
export async function buildTestApp() {
  shared ??= createTestDb();
  const db = await shared;
  const auth = await localAuth(db);

  const addUser = async (role: UserRole, name = role as string) => {
    const row = await db.as(OWNER, async (tx) => {
      const u = await tx.one<{ id: string }>(
        `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
        [`${randomUUID()}@example.test`, JSON.stringify({ full_name: name })],
      );
      await tx.rows('update public.profiles set role = $2::public.user_role where id = $1::uuid returning id', [u!.id, role]);
      return u!;
    });
    return row.id;
  };
  const insert = (sql: string, params: unknown[]) =>
    db.as(OWNER, async (tx) => (await tx.one<{ id: string }>(`${sql} returning id`, params))!.id);

  const customerA = await addUser('customer', 'Nimali Fernando');
  const customerB = await addUser('customer');
  const vendorOwner = await addUser('vendor');
  const otherVendorOwner = await addUser('vendor');
  const agent = await addUser('agent');
  const admin = await addUser('admin');

  const addVendor = (owner: string, name: string, status: string, category = 'wedding_car') =>
    insert(
      `insert into public.vendors (owner_id, business_name, slug, category, verification_status, cancellation_policy, phone)
       values ($1::uuid, $2, $3, $4::public.vendor_category, $5::public.verification_status, $6, '0770000000')`,
      [owner, name, `v-${randomUUID()}`, category, status, POLICY],
    );
  const addListing = (vendorId: string, extra: { price?: number; pricing?: string; capacity?: number } = {}) =>
    insert(
      `insert into public.listings (vendor_id, title, kind, base_price, pricing, capacity)
       values ($1::uuid, 'Vintage Benz', 'car', $2::numeric, $3::public.pricing_model, $4::int)`,
      [vendorId, extra.price ?? 75_000, extra.pricing ?? 'flat', extra.capacity ?? null],
    );
  const addWedding = (customer: string, day: string, guests: number | null = null) =>
    insert('insert into public.weddings (customer_id, wedding_date, guest_count) values ($1::uuid, $2::date, $3::int)', [customer, day, guests]);

  const vendor = await addVendor(vendorOwner, 'Matara Wedding Cars', 'verified');
  const listing = await addListing(vendor);
  const pendingVendor = await addVendor(otherVendorOwner, 'Not Checked Yet', 'pending');
  const weddingA = await addWedding(customerA, WEDDING_DAY, 200);
  const weddingB = await addWedding(customerB, WEDDING_DAY);
  const weddingBLater = await addWedding(customerB, OTHER_DAY);

  const notifier = {
    vendorActionRequired: vi.fn<Notifier['vendorActionRequired']>(async () => {}),
    bookingResponded: vi.fn<Notifier['bookingResponded']>(async () => {}),
  };

  const app = createApp({
    repoFactory: repoFactory(db),
    // In tests the bearer token is simply the user id. Real tokens are covered in auth.test.ts.
    auth: {
      ...auth,
      verify: async (token) => {
        if (!/^[0-9a-f-]{36}$/.test(token)) throw new Error('unknown token');
        return { userId: token };
      },
    },
    notifier,
    corsOrigins: [],
    uploadsDir: mkdtempSync(path.join(tmpdir(), 'wedding-uploads-')),
    exposeInternals: true,
  });
  const realTokensApp = createApp({ repoFactory: repoFactory(db), auth, notifier, corsOrigins: [], uploadsDir: tmpdir() });

  return {
    app, realTokensApp, db, notifier, addVendor, addListing, addWedding, addUser,
    users: { customerA, customerB, vendorOwner, otherVendorOwner, agent, admin },
    vendor, pendingVendor, listing,
    weddings: { weddingA, weddingB, weddingBLater },
    bookingsFor: (listingId: string) =>
      db.as(OWNER, (tx) => tx.rows<{ id: string; status: string }>('select id, status from public.bookings where listing_id = $1::uuid order by created_at', [listingId])),
    assign: (weddingId: string) =>
      db.as(OWNER, (tx) => tx.rows('update public.weddings set assigned_agent_id = $2::uuid where id = $1::uuid returning id', [weddingId, agent])),
  };
}
export type TestApp = Awaited<ReturnType<typeof buildTestApp>>;

export const bearer = (userId: string) => ({ Authorization: `Bearer ${userId}` });
