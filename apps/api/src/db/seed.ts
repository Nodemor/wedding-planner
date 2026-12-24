import type { VendorCategory } from '@wedding/shared';
import { hashPassword } from '../auth/service';
import type { Database } from './client';
import { DEMO_VENDORS } from './demo-data';

/** Every demo account uses this password. They only ever exist in the embedded dev database. */
export const DEMO_PASSWORD = 'wedding-demo';

const PER_GUEST = new Set<VendorCategory>(['venue_hotel']);
const PER_UNIT = new Set<VendorCategory>(['cake_food']);
const KIND: Partial<Record<VendorCategory, string>> = {
  venue_hotel: 'hall', photography_video: 'photographer', planner_decor: 'decor', wedding_car: 'car',
  cake_food: 'menu', astrologer: 'reading', dance_music: 'group',
};

const photo = (name: string) => `/media/photos/${name}.webp`;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
/** The first Saturday at least `n` days away. */
function saturdayIn(n: number): string {
  const d = inDays(n);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  return iso(d);
}
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export async function isDemo(db: Database): Promise<boolean> {
  return db.as({ kind: 'owner' }, async (tx) => (await tx.one(`select key from app_meta.settings where key = 'demo'`)) !== null)
    // Supabase projects have no app_meta schema, and never hold demo data.
    .catch(() => false);
}

/**
 * Fills an empty database with demo vendors, accounts and a few weddings at different stages.
 * Bookings go through the real booking functions as the right person, so they follow every rule.
 * Returns false, changing nothing, when there are already users.
 */
export async function seedDemo(db: Database): Promise<boolean> {
  const password = await hashPassword(DEMO_PASSWORD);
  const owner = { kind: 'owner' } as const;
  const as = (userId: string) => ({ kind: 'user', userId }) as const;

  const seeded = await db.as(owner, async (tx) => {
    if (await tx.one('select id from auth.users limit 1')) return null;

    const user = async (email: string, fullName: string, role: string, phone = '077 000 0000') => {
      const row = await tx.one<{ id: string }>(
        `insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3::jsonb) returning id`,
        [email, password, JSON.stringify({ role, full_name: fullName, phone })],
      );
      // Signup never grants staff roles; the owner connection may.
      await tx.rows(`update public.profiles set role = $2::public.user_role, area = 'Matara' where id = $1::uuid returning id`, [row!.id, role]);
      return row!.id;
    };

    const admin = await user('admin@wedding.test', 'Ishara Admin', 'admin');
    const agent = await user('agent@wedding.test', 'Sanduni Perera', 'agent', '077 111 2222');
    const agent2 = await user('agent2@wedding.test', 'Ruwan Jayasuriya', 'agent', '077 111 3333');
    const couple = await user('couple@wedding.test', 'Nimali Fernando', 'customer', '077 222 3333');
    const couple2 = await user('couple2@wedding.test', 'Dinuka Silva', 'customer', '077 222 4444');
    const couple3 = await user('couple3@wedding.test', 'Hasini Weerasinghe', 'customer', '077 222 5555');

    const listings: Record<string, { id: string; gigId: string; owner: string; vendorId: string }> = {};
    for (const [i, v] of DEMO_VENDORS.entries()) {
      const ownerId = i === 0
        ? await user('vendor@wedding.test', 'Palm Shore Banquets', 'vendor', '041 222 0000')
        : await user(`${v.slug}@wedding.test`, v.businessName, 'vendor');
      const vendor = await tx.one<{ id: string }>(
        `insert into public.vendors (owner_id, business_name, slug, category, area, tagline, description, attributes, cover_image_url,
           advance_percent, cancellation_policy, verification_status, verified_by, verified_at, featured_until, portfolio_managed)
         values ($1::uuid, $2, $3, $4::public.vendor_category, $5, $6, $7, $8::jsonb, $9, $10::numeric, $11, 'verified', $12::uuid, now(),
           case when $13::boolean then now() + interval '90 days' end, $14::boolean) returning id`,
        [ownerId, v.businessName, v.slug, v.category, v.area, v.tagline, v.description, JSON.stringify(v.facts), photo(v.cover),
          v.advancePercent, v.cancellationPolicy, admin, v.featured, v.managedPortfolio],
      );
      for (const l of v.listings) {
        const { capacity, ...facts } = l.facts;
        const pricing = PER_GUEST.has(v.category) || l.priceUnit === 'per head' ? 'per_guest' : PER_UNIT.has(v.category) ? 'per_unit' : 'flat';
        const listing = await tx.one<{ id: string }>(
          `insert into public.listings (vendor_id, title, kind, description, capacity, base_price, pricing, price_unit, attributes)
           values ($1::uuid, $2, $3, $4, $5::int, $6::numeric, $7::public.pricing_model, $8, $9::jsonb) returning id`,
          [vendor!.id, l.title, KIND[v.category] ?? 'service', l.summary, typeof capacity === 'number' ? capacity : null, l.basePrice,
            pricing, l.priceUnit ?? null, JSON.stringify(facts)],
        );
        await tx.rows(
          `insert into public.listing_media (listing_id, url, sort_order)
           select $1::uuid, x.url, x.n - 1 from jsonb_array_elements_text($2::jsonb) with ordinality x (url, n) returning id`,
          [listing!.id, JSON.stringify(l.photos.map(photo))],
        );
        let gigId = '';
        for (const g of l.gigs) {
          const gig = await tx.one<{ id: string }>(
            `insert into public.gigs (listing_id, title, price, inclusions, duration_hours)
             values ($1::uuid, $2, $3::numeric, array(select jsonb_array_elements_text($4::jsonb)), $5::numeric) returning id`,
            [listing!.id, g.title, g.price, JSON.stringify(g.inclusions), g.durationHours ?? null],
          );
          gigId ||= gig!.id;
        }
        listings[l.key] = { id: listing!.id, gigId, owner: ownerId, vendorId: vendor!.id };

        // Days each vendor keeps free for themselves, busier at weekends.
        const blocked: string[] = [];
        for (let d = 1; d <= 365; d++) {
          const day = inDays(d);
          const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
          if (hash(`${l.key}|${iso(day)}`) % 100 < (weekend ? 34 : 12)) blocked.push(iso(day));
        }
        await tx.rows(
          `insert into public.availability (listing_id, date, status)
           select $1::uuid, x::date, 'blocked' from jsonb_array_elements_text($2::jsonb) x returning id`,
          [listing!.id, JSON.stringify(blocked)],
        );
      }
    }

    // Two businesses waiting for the team to check them. The second still needs a cancellation policy.
    for (const [slug, name, category, area, tagline, policy] of [
      ['mirissa-bloom-decor', 'Mirissa Bloom Decor', 'planner_decor', 'Mirissa', 'Orchid arches and beach aisles.', 'Full refund of the advance up to 45 days before the wedding. No refund after that.'],
      ['nilwala-strings', 'Nilwala Strings', 'dance_music', 'Matara', 'A violin and cello duo for the ceremony.', null],
    ] as const) {
      const ownerId = await user(`${slug}@wedding.test`, name, 'vendor');
      const vendor = await tx.one<{ id: string }>(
        `insert into public.vendors (owner_id, business_name, slug, category, area, tagline, cancellation_policy)
         values ($1::uuid, $2, $3, $4::public.vendor_category, $5, $6, $7) returning id`,
        [ownerId, name, slug, category, area, tagline, policy],
      );
      await tx.rows(
        `insert into public.listings (vendor_id, title, kind, description, base_price) values ($1::uuid, $2, $3, $4, $5::numeric) returning id`,
        [vendor!.id, category === 'dance_music' ? 'String duo' : 'Orchid arch', KIND[category] ?? 'service', tagline, 65000],
      );
    }

    // Packages. Prices are the sum of their items for 200 guests.
    const pkg = async (title: string, slug: string, description: string, items: { key: string; quantity?: number; total: number }[]) => {
      const row = await tx.one<{ id: string }>(
        `insert into public.packages (title, slug, description, area, price, is_published, created_by)
         values ($1, $2, $3, 'Matara', $4::numeric, true, $5::uuid) returning id`,
        [title, slug, description, items.reduce((s, i) => s + i.total, 0), admin],
      );
      for (const [n, item] of items.entries()) {
        await tx.rows(
          `insert into public.package_items (package_id, listing_id, gig_id, quantity, sort_order) values ($1::uuid, $2::uuid, $3::uuid, $4::int, $5::int) returning id`,
          [row!.id, listings[item.key]!.id, listings[item.key]!.gigId, item.quantity ?? 1, n],
        );
      }
    };
    const price = (key: string, n = 1) =>
      n * DEMO_VENDORS.flatMap((v) => v.listings).find((l) => l.key === key)!.gigs[0]!.price;
    const cake = Object.keys(listings).find((k) => DEMO_VENDORS.find((v) => v.category === 'cake_food')!.listings[0]!.key === k)!;
    const nekath = DEMO_VENDORS.find((v) => v.category === 'astrologer')!.listings[0]!.key;
    await pkg('Matara Classic', 'matara-classic',
      'A hotel hall, a photographer, a decorated car, a cake and your Nekath consultation. Priced for 200 guests.', [
        { key: 'l-palm-ocean', total: price('l-palm-ocean', 200) },
        { key: 'l-ff-dilan', total: price('l-ff-dilan') },
        { key: 'l-sv-saloon', total: price('l-sv-saloon') },
        { key: cake, quantity: 5, total: price(cake, 5) },
        { key: nekath, total: price(nekath) },
      ]);
    await pkg('Beachside Poruwa', 'beachside-poruwa',
      'An outdoor Poruwa ceremony by the sea, with dancers and Gatha singers. Priced for 150 guests.', [
        { key: 'l-coral-lawn', total: price('l-coral-lawn', 150) },
        { key: 'l-te-beach', total: price('l-te-beach') },
        { key: 'l-rk-ves', total: price('l-rk-ves') },
        { key: 'l-rk-gatha', total: price('l-rk-gatha') },
        { key: 'l-sl-nadeesha', total: price('l-sl-nadeesha') },
        { key: nekath, total: price(nekath) },
      ]);

    // A wedding last month, so there is something to review.
    const past = await tx.one<{ id: string }>(
      `insert into public.weddings (customer_id, title, wedding_date, guest_count, budget, assigned_agent_id, status)
       values ($1::uuid, 'Dinuka & Maheshi', $2::date, 160, 1800000, $3::uuid, 'completed') returning id`,
      [couple2, iso(inDays(-30)), agent2],
    );
    for (const [key, unit, qty] of [['l-palm-garden', 4200, 160], ['l-ff-tharushi', 120000, 1]] as const) {
      const total = unit * qty;
      const b = await tx.one<{ id: string }>(
        `insert into public.bookings (wedding_id, listing_id, gig_id, vendor_id, customer_id, event_date, status, quantity, unit_price, price, advance_amount, created_by)
         values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::date, 'completed', $7::int, $8::numeric, $9::numeric, $10::numeric, $5::uuid) returning id`,
        [past!.id, listings[key]!.id, listings[key]!.gigId, listings[key]!.vendorId, couple2, iso(inDays(-30)), qty, unit, total, total * 0.3],
      );
      await tx.rows(
        `insert into public.payments (booking_id, kind, amount, status, method, paid_at, recorded_by)
         values ($1::uuid, 'advance', $2::numeric, 'succeeded', 'bank_transfer', now() - interval '80 days', $4::uuid),
                ($1::uuid, 'balance', $3::numeric, 'succeeded', 'cash', now() - interval '29 days', $4::uuid),
                ($1::uuid, 'commission', $5::numeric, 'succeeded', 'platform', now() - interval '28 days', $4::uuid) returning id`,
        [b!.id, total * 0.3, total * 0.7, agent2, total * 0.1],
      );
    }

    // The dates used below must be free whatever the random blocks say.
    const dates = [saturdayIn(80), saturdayIn(130), saturdayIn(200)];
    await tx.rows('delete from public.availability where date = any(select x::date from jsonb_array_elements_text($1::jsonb) x) returning id', [JSON.stringify(dates)]);
    await tx.rows(`insert into app_meta.settings (key, value) values ('demo', 'true') returning key`);
    return { admin, agent, couple, couple2, couple3, listings, dates };
  });
  if (!seeded) return false;

  const { agent, couple, couple2, couple3, listings, dates } = seeded;
  const wedding = async (userId: string, title: string, date: string, guests: number, budget: number) =>
    (await db.as(as(userId), (tx) =>
      tx.one<{ id: string }>(
        `insert into public.weddings (title, wedding_date, guest_count, budget) values ($1, $2::date, $3::int, $4::numeric) returning id`,
        [title, date, guests, budget],
      ),
    ))!.id;
  const book = async (userId: string, weddingId: string, key: string) =>
    (await db.as(as(userId), (tx) =>
      tx.one<{ id: string }>('select id from public.request_booking($1::uuid, $2::uuid, $3::uuid)', [weddingId, listings[key]!.id, listings[key]!.gigId]),
    ))!.id;
  const respond = (key: string, bookingId: string, accept: boolean, reason?: string) =>
    db.as(as(listings[key]!.owner), (tx) => tx.one('select id from public.respond_to_booking($1::uuid, $2::boolean, $3)', [bookingId, accept, reason ?? null]));
  const payAdvance = (bookingId: string) =>
    db.as(as(agent), async (tx) => {
      const b = await tx.one<{ advance_amount: number }>('select advance_amount from public.bookings where id = $1::uuid', [bookingId]);
      await tx.one(`select id from public.record_payment($1::uuid, 'advance', $2::numeric, 'bank_transfer')`, [bookingId, b!.advance_amount]);
    });
  const nekath = DEMO_VENDORS.find((v) => v.category === 'astrologer')!.listings[0]!.key;

  // Nimali's wedding: some confirmed, one waiting, one accepted, one declined.
  const main = await wedding(couple, 'Nimali & Kasun', dates[0]!, 180, 2500000);
  await db.as(as(agent), (tx) => tx.one('select id from public.assign_agent($1::uuid)', [main]));
  for (const [key, step] of [
    [nekath, 'paid'], ['l-coral-hall', 'paid'], ['l-ff-dilan', 'accepted'], ['l-pp-classic', 'pending'], ['l-sv-morris', 'declined'],
  ] as const) {
    const id = await book(couple, main, key);
    if (step === 'pending') continue;
    await respond(key, id, step !== 'declined', step === 'declined' ? 'The car is in the workshop that week.' : undefined);
    if (step === 'paid') await payAdvance(id);
  }
  await db.as(as(agent), async (tx) => {
    await tx.rows(
      `insert into public.tasks (wedding_id, title, due_date, status) values
        ($1::uuid, 'Collect the Nekath times from the astrologer', current_date + 14, 'done'),
        ($1::uuid, 'Choose the buffet menu with the hotel', current_date + 30, 'todo'),
        ($1::uuid, 'Send the guest list for the seating plan', current_date + 45, 'todo') returning id`,
      [main],
    );
    await tx.rows(
      `insert into public.timeline_items (wedding_id, title, location, starts_at, is_nekath) values
        ($1::uuid, 'Couple leaves for the hotel', 'Matara', ($2::date + time '08:10') at time zone 'Asia/Colombo', true),
        ($1::uuid, 'Poruwa ceremony', 'Bay Hall', ($2::date + time '09:42') at time zone 'Asia/Colombo', true),
        ($1::uuid, 'Lighting the oil lamp', 'Bay Hall', ($2::date + time '10:18') at time zone 'Asia/Colombo', true),
        ($1::uuid, 'Lunch is served', 'Bay Hall', ($2::date + time '12:30') at time zone 'Asia/Colombo', false) returning id`,
      [main, dates[0]],
    );
    await tx.rows(`insert into public.messages (wedding_id, body) values ($1::uuid, 'Hello Nimali, I am your agent. I am looking for another car for the morning and will send you options tomorrow.') returning id`, [main]);
  });

  // Someone who is not on the platform, still to be found, and one the agent has arranged.
  await db.as(as(couple), (tx) =>
    tx.rows(
      `insert into public.custom_requests (wedding_id, title, category, details, budget) values
        ($1::uuid, 'Saree designer for the going-away outfit', null, 'We follow a designer from Galle and would love them if they travel.', 90000),
        ($1::uuid, 'Sound system for the homecoming', 'dance_music', 'For about 80 people in our garden.', 40000) returning id`,
      [main],
    ),
  );
  await db.as(as(agent), (tx) =>
    tx.rows(
      `update public.custom_requests set status = 'arranged', vendor_name = 'Ruhuna Sound Hire', vendor_phone = '071 000 0000', price = 35000,
         agent_note = 'They set up at 3 pm and stay until the end.'
       where wedding_id = $1::uuid and category = 'dance_music' returning id`,
      [main],
    ),
  );

  // Two plans nobody has picked up yet.
  const second = await wedding(couple3, 'Hasini & Tharindu', dates[1]!, 220, 3200000);
  await book(couple3, second, 'l-palm-ocean');
  await wedding(couple2, 'Homecoming for Dinuka', dates[2]!, 80, 600000);
  return true;
}
