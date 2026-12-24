import type {
  AdminOverview,
  AdminReview,
  AdminUser,
  AuditEntry,
  AvailabilityRow,
  Booking,
  CalendarDay,
  CatalogVendor,
  CategoryInfo,
  CustomRequest,
  Gig,
  Listing,
  ListingDetail,
  ListingMedia,
  Message,
  Notification,
  Page,
  Payment,
  PaymentOrder,
  PortfolioEdit,
  Profile,
  PublicReview,
  Task,
  TimelineItem,
  UserRole,
  Vendor,
  VendorDetail,
  VendorResult,
  Wedding,
  WeddingPackage,
  schemas,
} from '@wedding/shared';
import type { z } from 'zod';
import type { Caller, Database, Tx } from '../db/client';
import { camelize, escapeLike, snakeify } from '../lib/case';
import { HttpError } from '../lib/errors';

type Body<K extends keyof typeof schemas> = (typeof schemas)[K] extends z.ZodType ? z.output<(typeof schemas)[K]> : never;

// ---------------------------------------------------------------- column lists

const VENDOR_SUMMARY = ['id', 'slug', 'business_name', 'category', 'area', 'cover_image_url', 'rating_avg', 'rating_count', 'verification_status', 'featured_until'];
const VENDOR = [...VENDOR_SUMMARY, 'owner_id', 'tagline', 'description', 'phone', 'email', 'website', 'attributes', 'advance_percent', 'commission_percent', 'cancellation_policy', 'verification_notes', 'portfolio_managed', 'portfolio_manager_id', 'created_at'];
const LISTING = ['id', 'vendor_id', 'title', 'kind', 'description', 'capacity', 'base_price', 'pricing', 'price_unit', 'currency', 'attributes', 'is_active', 'created_at'];
const GIG = ['id', 'title', 'description', 'price', 'currency', 'inclusions', 'duration_hours', 'is_active'];
const MEDIA = ['id', 'url', 'media_type', 'caption', 'sort_order'];
const WEDDING = ['id', 'customer_id', 'title', 'wedding_date', 'area', 'budget', 'currency', 'guest_count', 'assigned_agent_id', 'package_id', 'status', 'notes', 'created_at'];
const BOOKING = ['id', 'wedding_id', 'listing_id', 'gig_id', 'vendor_id', 'customer_id', 'event_date', 'status', 'quantity', 'unit_price', 'price', 'advance_amount', 'currency', 'respond_by', 'responded_at', 'status_reason', 'replaces_booking_id', 'cancellation_policy', 'created_at'];
const PAYMENT = ['id', 'booking_id', 'kind', 'amount', 'currency', 'status', 'method', 'provider_ref', 'paid_at', 'created_at'];

const CUSTOM_REQUEST = 'id, wedding_id, title, category, details, budget, status, vendor_name, vendor_phone, price, agent_note, created_at';

const cols = (names: string[], alias?: string) => names.map((c) => (alias ? `${alias}.${c}` : c)).join(', ');
const obj = (names: string[], alias: string) => `json_build_object(${names.map((c) => `'${c}', ${alias}.${c}`).join(', ')})`;
const person = (alias: string) => `case when ${alias}.id is not null then ${obj(['id', 'full_name', 'phone'], alias)} end`;

const LISTING_DETAIL = `${cols(LISTING, 'l')},
  coalesce((select json_agg(${obj(MEDIA, 'm')} order by m.sort_order, m.created_at) from public.listing_media m where m.listing_id = l.id), '[]') as media,
  coalesce((select json_agg(${obj(GIG, 'g')} order by g.price) from public.gigs g where g.listing_id = l.id), '[]') as gigs`;

const WEDDING_SELECT = `
  select ${cols(WEDDING, 'w')}, ${person('c')} as customer, ${person('a')} as agent,
    (select count(*) from public.bookings b where b.wedding_id = w.id and b.status in ('requested', 'pending_vendor', 'accepted', 'confirmed', 'completed'))::int as booking_count,
    (select count(*) from public.bookings b where b.wedding_id = w.id and b.status in ('confirmed', 'completed'))::int as confirmed_count,
    (select count(*) from public.custom_requests r where r.wedding_id = w.id and r.status = 'open')::int as open_request_count
  from public.weddings w
  left join public.profiles c on c.id = w.customer_id
  left join public.profiles a on a.id = w.assigned_agent_id`;

const BOOKING_SELECT = `
  select ${cols(BOOKING, 'b')},
    case when l.id is not null then ${obj(['id', 'title', 'kind', 'price_unit', 'pricing'], 'l')} end as listing,
    g.title as gig_title,
    case when v.id is not null then ${obj(VENDOR_SUMMARY, 'v')} end as vendor,
    ${person('c')} as customer,
    w.title as wedding_title,
    coalesce((select sum(case p.kind when 'refund' then -p.amount else p.amount end) from public.payments p
              where p.booking_id = b.id and p.status = 'succeeded' and p.kind <> 'commission'), 0) as paid_amount,
    (select r.rating from public.reviews r where r.booking_id = b.id) as review_rating,
    (select json_build_object('id', o.id, 'amount', o.amount, 'reference', o.reference, 'slip', o.slip, 'created_at', o.created_at)
     from public.payment_orders o where o.booking_id = b.id and o.provider = 'bank_transfer' and o.status = 'pending') as open_transfer
  from public.bookings b
  left join public.listings l on l.id = b.listing_id
  left join public.gigs g on g.id = b.gig_id
  left join public.vendors v on v.id = b.vendor_id
  left join public.profiles c on c.id = b.customer_id
  left join public.weddings w on w.id = b.wedding_id`;

const PAYMENT_SELECT = `
  select ${cols(PAYMENT, 'p')}, v.business_name as vendor_name, l.title as listing_title, b.event_date
  from public.payments p
  join public.bookings b on b.id = p.booking_id
  left join public.vendors v on v.id = b.vendor_id
  left join public.listings l on l.id = b.listing_id`;

const ORDER_SELECT = `
  select o.id, o.booking_id, o.provider, o.kind, o.amount, o.currency, o.status, o.provider_payment_id, o.method, o.reference, o.slip, o.note, o.created_at,
    v.business_name as vendor_name, l.title as listing_title, c.full_name as customer_name
  from public.payment_orders o
  join public.bookings b on b.id = o.booking_id
  left join public.vendors v on v.id = b.vendor_id
  left join public.listings l on l.id = b.listing_id
  left join public.profiles c on c.id = o.customer_id`;

const PACKAGE_SELECT = `
  select p.id, p.slug, p.title, p.description, p.area, p.price, p.is_published,
    coalesce((
      select json_agg(json_build_object(
        'id', i.id, 'listing_id', i.listing_id, 'gig_id', i.gig_id, 'category', coalesce(i.category, v.category),
        'quantity', i.quantity, 'price', i.price, 'notes', i.notes,
        'listing_title', l.title, 'vendor_name', v.business_name, 'vendor_slug', v.slug) order by i.sort_order)
      from public.package_items i
      left join public.listings l on l.id = i.listing_id
      left join public.vendors v on v.id = l.vendor_id
      where i.package_id = p.id), '[]') as items
  from public.packages p`;

// ---------------------------------------------------------------- generic writes

/** Inserts the given columns. jsonb_populate_record casts every value to its column's type. */
function insertSql(table: string, keys: string[], returning: string): string {
  const list = keys.join(', ');
  return `insert into public.${table} (${list}) select ${list} from jsonb_populate_record(null::public.${table}, $1::jsonb) returning ${returning}`;
}

/** Drops undefined values and converts keys to snake_case. Keys come from Zod schemas, never raw input. */
const toRow = (input: object) => snakeify(input as Record<string, unknown>);

/**
 * All data access for one caller. Every call is a transaction that first switches to the
 * caller's Postgres role, so row-level security and the guard triggers decide what happens.
 */
export function createRepos(db: Database, caller: Caller) {
  const run = <T>(fn: (tx: Tx) => Promise<T>) => db.as(caller, fn);
  const many = <T>(sql: string, params?: unknown[]) => run(async (tx) => camelize(await tx.rows(sql, params)) as T[]);
  const one = <T>(sql: string, params?: unknown[]) => run(async (tx) => camelize(await tx.one(sql, params)) as T | null);

  const insert = async <T>(table: string, input: object, returning: string): Promise<T> => {
    const row = toRow(input);
    return (await one<T>(insertSql(table, Object.keys(row), returning), [JSON.stringify(row)]))!;
  };
  const update = <T>(table: string, id: string, input: object, returning: string, where = ''): Promise<T | null> => {
    const row = toRow(input);
    const sets = Object.keys(row).map((k) => `${k} = r.${k}`);
    return one<T>(
      `update public.${table} t set ${sets.join(', ')} from jsonb_populate_record(null::public.${table}, $1::jsonb) r
       where t.id = $2::uuid ${where} returning ${returning.split(', ').map((c) => `t.${c}`).join(', ')}`,
      [JSON.stringify(row), id],
    );
  };
  const remove = async (table: string, id: string, where = ''): Promise<boolean> =>
    (await one(`delete from public.${table} where id = $1::uuid ${where} returning id`, [id])) !== null;

  /** Adds a parameter and returns its placeholder. */
  const binder = () => {
    const params: unknown[] = [];
    return { params, bind: (value: unknown, cast = 'text') => `$${params.push(value)}::${cast}` };
  };

  async function page<T>(select: string, from: string, where: string[], order: string, params: unknown[], q: { page: number; limit: number }): Promise<Page<T>> {
    const filter = where.length ? ` where ${where.join(' and ')}` : '';
    return run(async (tx) => {
      const total = (await tx.one<{ n: number }>(`select count(*)::int as n ${from}${filter}`, params))!.n;
      const data = await tx.rows(`${select}${filter} order by ${order} limit ${q.limit} offset ${(q.page - 1) * q.limit}`, params);
      return { data: camelize(data) as T[], page: q.page, limit: q.limit, total };
    });
  }

  const bookingById = (id: string) => one<Booking>(`${BOOKING_SELECT} where b.id = $1::uuid`, [id]);
  /** Runs a booking function and returns the booking as the caller sees it. */
  const bookingCall = async (sql: string, params: unknown[]): Promise<Booking> => {
    const row = await one<{ id: string }>(sql, params);
    return (await bookingById(row!.id))!;
  };
  const weddingById = (id: string) => one<Wedding>(`${WEDDING_SELECT} where w.id = $1::uuid`, [id]);
  const packageBy = (column: 'id' | 'slug', value: string) =>
    one<WeddingPackage>(`${PACKAGE_SELECT} where p.${column}::text = $1`, [value]);

  return {
    // ------------------------------------------------------------ online payments and transfers
    payments: {
      order: (id: string) => one<PaymentOrder>(`${ORDER_SELECT} where o.id = $1::uuid`, [id]),
      start: async (bookingId: string, provider: PaymentOrder['provider'], reference: string | null = null, slip: string | null = null) =>
        (await one<{ id: string }>('select id from public.start_payment_order($1::uuid, $2::public.payment_provider, $3, $4)', [bookingId, provider, reference, slip]))!,
      reviewTransfer: (id: string, received: boolean, reason: string | null) =>
        one<{ id: string }>('select id from public.review_transfer($1::uuid, $2::boolean, $3)', [id, received, reason]),
      /** Transfers to check, and payments that did not match their booking. */
      toCheck: () =>
        many<PaymentOrder>(`${ORDER_SELECT} where o.status = 'review' or (o.provider = 'bank_transfer' and o.status = 'pending') order by o.created_at limit 200`),
      closeReview: (id: string, note: string) => one<{ id: string }>('select id from public.close_payment_review($1::uuid, $2)', [id, note]),
    },

    // ------------------------------------------------------------ profiles and accounts
    profiles: {
      getRole: async (userId: string): Promise<UserRole | null> =>
        (await one<{ role: UserRole }>('select role from public.profiles where id = $1::uuid', [userId]))?.role ?? null,
      get: (userId: string) =>
        one<Profile>('select id, role, full_name, phone, area, notify_email, notify_whatsapp from public.profiles where id = $1::uuid', [userId]),
      update: (userId: string, patch: Body<'UpdateProfileBody'>) =>
        update<Profile>('profiles', userId, patch, 'id, role, full_name, phone, area, notify_email, notify_whatsapp'),
      setRole: (userId: string, role: UserRole) =>
        update<Profile>('profiles', userId, { role }, 'id, role, full_name, phone, area'),
      agents: () => many<Profile>(`select id, role, full_name, phone, area from public.profiles where role = 'agent' order by full_name`),
      listUsers: (q: Body<'UserListQuery'>) =>
        many<AdminUser>('select * from public.admin_list_users($1::text, $2::public.user_role) limit 200', [q.q ?? null, q.role ?? null]),
    },

    // ------------------------------------------------------------ public catalogue
    catalog: {
      categories: (date?: string) =>
        many<CategoryInfo>(
          `select c.category, c.launch_phase, c.is_open,
             (count(distinct v.id) filter (where l.id is not null))::int as vendor_count,
             case when $1::date is null then null else (count(distinct v.id) filter (where f.id is not null))::int end as free_count
           from public.vendor_categories c
           left join public.vendors v on v.category = c.category and v.verification_status = 'verified'
           left join public.listings l on l.vendor_id = v.id and l.is_active
           left join (select x as id from public.listing_ids_available_on(coalesce($1::date, current_date)) x) f on f.id = l.id
           group by c.category, c.launch_phase, c.is_open
           order by c.launch_phase, c.category`,
          [date ?? null],
        ),

      search(q: Body<'CatalogQuery'>): Promise<VendorResult[]> {
        const { params, bind } = binder();
        const date = bind(q.date ?? null, 'date');
        const max = bind(q.maxPrice ?? null, 'numeric');
        const where = [`v.verification_status = 'verified'`];
        if (q.category) where.push(`v.category = ${bind(q.category, 'public.vendor_category')}`);
        if (q.area) where.push(`lower(v.area) = lower(${bind(q.area)})`);
        if (q.q) where.push(`(v.business_name || ' ' || coalesce(v.tagline, '')) ilike ${bind(`%${escapeLike(q.q)}%`)}`);
        return many<VendorResult>(
          `select ${cols(VENDOR_SUMMARY, 'v')}, v.tagline, coalesce(v.featured_until > now(), false) as featured,
             x.from_price, x.pricing, x.price_unit, x.listing_count,
             case when ${date} is null then null else x.free_count end as free_listing_count
           from public.vendors v
           join public.vendor_categories c on c.category = v.category and c.is_open
           cross join lateral (
             select count(*)::int as listing_count,
               (count(*) filter (where s.fits))::int as fit_count,
               (count(*) filter (where s.fits and s.free))::int as free_count,
               min(s.base_price) filter (where s.fits) as from_price,
               (array_agg(s.pricing order by s.base_price) filter (where s.fits))[1] as pricing,
               (array_agg(s.price_unit order by s.base_price) filter (where s.fits))[1] as price_unit
             from (
               select l.*, (${max} is null or l.base_price <= ${max}) as fits,
                 (${date} is not null and l.id in (select public.listing_ids_available_on(${date}))) as free
               from public.listings l where l.vendor_id = v.id and l.is_active
             ) s
           ) x
           where ${where.join(' and ')} and x.fit_count > 0 and (${date} is null or x.free_count > 0)
           order by featured desc, v.rating_avg desc, v.business_name`,
          params,
        );
      },

      vendor: (slug: string) =>
        run(async (tx): Promise<CatalogVendor | null> => {
          const vendor = await tx.one<{ id: string }>(
            `select ${cols(VENDOR_SUMMARY, 'v')}, v.tagline, v.description, v.attributes, v.advance_percent, v.cancellation_policy,
               v.portfolio_managed, coalesce(v.featured_until > now(), false) as featured
             from public.vendors v join public.vendor_categories c on c.category = v.category and c.is_open
             where v.slug = $1 and v.verification_status = 'verified'`,
            [slug],
          );
          if (!vendor) return null;
          const listings = await tx.rows(
            `select ${LISTING_DETAIL} from public.listings l where l.vendor_id = $1::uuid and l.is_active order by l.created_at, l.title`,
            [vendor.id],
          );
          const reviews = await tx.rows<PublicReview>('select * from public.vendor_reviews($1::uuid)', [vendor.id]);
          const full = camelize({ ...vendor, listings, reviews }) as CatalogVendor;
          for (const l of full.listings) l.gigs = l.gigs.filter((g) => g.isActive);
          return full;
        }),
    },

    // ------------------------------------------------------------ vendors
    vendors: {
      list(q: Body<'VendorListQuery'>): Promise<Page<Vendor>> {
        const { params, bind } = binder();
        const where = [`v.verification_status = ${bind(q.verificationStatus ?? 'verified', 'public.verification_status')}`];
        if (q.category) where.push(`v.category = ${bind(q.category, 'public.vendor_category')}`);
        if (q.area) where.push(`lower(v.area) = lower(${bind(q.area)})`);
        if (q.q) where.push(`v.business_name ilike ${bind(`%${escapeLike(q.q)}%`)}`);
        return page<Vendor>(
          `select ${cols(VENDOR, 'v')} from public.vendors v`, 'from public.vendors v', where,
          // Featured (paid) placements first; the expiry job clears lapsed ones.
          'v.featured_until desc nulls last, v.rating_avg desc, v.business_name', params, q,
        );
      },
      /** Every vendor in any state, for the team. RLS limits everyone else to what they may see. */
      listAll: () =>
        many<Vendor & { listingCount: number }>(
          `select ${cols(VENDOR, 'v')}, (select count(*) from public.listings l where l.vendor_id = v.id)::int as listing_count
           from public.vendors v order by (v.verification_status = 'pending') desc, v.business_name`,
        ),
      listOwned: (ownerId: string) =>
        many<Vendor>(`select ${cols(VENDOR)} from public.vendors where owner_id = $1::uuid order by created_at`, [ownerId]),
      get: (id: string) => one<Vendor>(`select ${cols(VENDOR)} from public.vendors where id = $1::uuid`, [id]),
      detail: (id: string) =>
        one<VendorDetail>(
          `select ${cols(VENDOR, 'v')},
             coalesce((select json_agg(x order by x.created_at, x.title) from (select ${LISTING_DETAIL} from public.listings l where l.vendor_id = v.id) x), '[]') as listings
           from public.vendors v where v.id = $1::uuid`,
          [id],
        ),
      create: (input: Body<'CreateVendorBody'> & { ownerId: string; slug: string }) => insert<Vendor>('vendors', input, cols(VENDOR)),
      update: (id: string, patch: Body<'UpdateVendorBody'>) => update<Vendor>('vendors', id, patch, cols(VENDOR)),
      setAdminFields: (id: string, patch: Body<'VendorAdminBody'>) => update<Vendor>('vendors', id, patch, cols(VENDOR)),
      setVerification: (id: string, input: Body<'VendorVerificationBody'> & { verifiedBy: string }) =>
        update<Vendor>('vendors', id, {
          verificationStatus: input.status,
          verificationNotes: input.notes ?? null,
          verifiedBy: input.status === 'verified' ? input.verifiedBy : null,
          verifiedAt: input.status === 'verified' ? new Date().toISOString() : null,
        }, cols(VENDOR)),
      reviews: () =>
        many<AdminReview>(
          `select r.id, r.rating, r.comment, r.created_at, p.full_name as reviewer, v.id as vendor_id, v.business_name as vendor_name, l.title as listing_title
           from public.reviews r join public.vendors v on v.id = r.vendor_id join public.listings l on l.id = r.listing_id
           left join public.profiles p on p.id = r.reviewer_id order by r.created_at desc limit 200`,
        ),
    },

    // ------------------------------------------------------------ portfolio edits
    edits: {
      list: (vendorId: string) =>
        many<PortfolioEdit>(
          `select e.id, e.vendor_id, e.listing_id, e.target, e.changes, e.previous, e.note, e.status, e.created_at, e.reviewed_at,
             p.full_name as editor_name, l.title as listing_title
           from public.portfolio_edits e
           left join public.profiles p on p.id = e.editor_id
           left join public.listings l on l.id = e.listing_id
           where e.vendor_id = $1::uuid order by (e.status = 'pending') desc, e.created_at desc limit 50`,
          [vendorId],
        ),
      propose: (vendorId: string, input: Body<'ProposeEditBody'>) =>
        insert<{ id: string; status: string }>('portfolio_edits', { vendorId, ...input }, 'id, status'),
      review: (id: string, approve: boolean) =>
        update<{ id: string; status: string }>('portfolio_edits', id, { status: approve ? 'approved' : 'rejected' }, 'id, status'),
    },

    // ------------------------------------------------------------ listings
    listings: {
      list(q: Body<'ListingListQuery'>): Promise<Page<Listing>> {
        const { params, bind } = binder();
        const where = ['l.is_active', `v.verification_status = 'verified'`];
        if (q.date) where.push(`l.id in (select public.listing_ids_available_on(${bind(q.date, 'date')}))`);
        if (q.vendorId) where.push(`l.vendor_id = ${bind(q.vendorId, 'uuid')}`);
        if (q.category) where.push(`v.category = ${bind(q.category, 'public.vendor_category')}`);
        if (q.area) where.push(`lower(v.area) = lower(${bind(q.area)})`);
        const from = 'from public.listings l join public.vendors v on v.id = l.vendor_id';
        return page<Listing>(`select ${cols(LISTING, 'l')}, ${obj(VENDOR_SUMMARY, 'v')} as vendor ${from}`, from, where, 'v.business_name, l.title', params, q);
      },
      get: (id: string) =>
        one<ListingDetail>(
          `select ${LISTING_DETAIL}, ${obj(VENDOR_SUMMARY, 'v')} as vendor
           from public.listings l join public.vendors v on v.id = l.vendor_id where l.id = $1::uuid`,
          [id],
        ),
      create: (vendorId: string, input: Body<'CreateListingBody'>) => insert<Listing>('listings', { vendorId, ...input }, cols(LISTING)),
      update: (id: string, patch: Body<'UpdateListingBody'>) => update<Listing>('listings', id, patch, cols(LISTING)),
      remove: (id: string) => remove('listings', id),
      addMedia: (listingId: string, input: Body<'CreateMediaBody'>) => insert<ListingMedia>('listing_media', { listingId, ...input }, cols(MEDIA)),
      removeMedia: (id: string) => remove('listing_media', id),
      addGig: (listingId: string, input: Body<'CreateGigBody'>) => insert<Gig>('gigs', { listingId, ...input }, cols(GIG)),
      updateGig: (id: string, patch: Body<'UpdateGigBody'>) => update<Gig>('gigs', id, patch, cols(GIG)),
      removeGig: (id: string) => remove('gigs', id),
    },

    // ------------------------------------------------------------ availability
    availability: {
      calendar: (listingId: string, from: string, to: string) =>
        many<CalendarDay>('select day as date, state as status from public.listing_calendar($1::uuid, $2::date, $3::date)', [listingId, from, to]),

      set: (listingId: string, dates: Body<'SetAvailabilityBody'>['dates']) =>
        run(async (tx) => {
          const json = JSON.stringify(dates.map((d) => ({ ...d, note: d.note ?? null })));
          // Booked dates are owned by the booking flow; say so clearly instead of a bare RLS 403.
          const booked = await tx.rows<{ date: string }>(
            `select a.date from public.availability a join jsonb_to_recordset($2::jsonb) d(date date) on d.date = a.date
             where a.listing_id = $1::uuid and a.status = 'booked'`,
            [listingId, json],
          );
          if (booked.length > 0) {
            throw new HttpError(409, 'dates_already_booked', 'Some dates already have a confirmed booking.', { dates: booked.map((b) => b.date) });
          }
          const rows = await tx.rows(
            `insert into public.availability (listing_id, date, status, note)
             select $1::uuid, d.date, d.status, d.note from jsonb_to_recordset($2::jsonb) d(date date, status public.availability_status, note text)
             on conflict (listing_id, date) do update set status = excluded.status, note = excluded.note
             returning listing_id, date, status, note`,
            [listingId, json],
          );
          return camelize(rows) as AvailabilityRow[];
        }),
    },

    // ------------------------------------------------------------ weddings
    weddings: {
      create: async (input: Body<'CreateWeddingBody'>): Promise<Wedding> => {
        const row = await insert<{ id: string }>('weddings', input, 'id');
        return (await weddingById(row.id))!;
      },
      list: () => many<Wedding>(`${WEDDING_SELECT} order by w.wedding_date`),
      get: weddingById,
      update: async (id: string, patch: Body<'UpdateWeddingBody'>): Promise<Wedding | null> =>
        (await update('weddings', id, patch, 'id')) ? weddingById(id) : null,
      assignAgent: async (id: string, agentId?: string): Promise<Wedding> => {
        await one('select id from public.assign_agent($1::uuid, $2::uuid)', [id, agentId ?? null]);
        return (await weddingById(id))!;
      },
      requestPackage: async (id: string, packageId: string) =>
        (await one<{ r: { requested: number; tasks: number } }>('select public.request_package($1::uuid, $2::uuid) as r', [id, packageId]))!.r,

      tasks: (weddingId: string) =>
        many<Task>(`select id, wedding_id, title, description, due_date, status from public.tasks where wedding_id = $1::uuid
                    order by (status = 'done'), due_date nulls last, created_at`, [weddingId]),
      addTask: (weddingId: string, input: Body<'CreateTaskBody'>) =>
        insert<Task>('tasks', { weddingId, ...input }, 'id, wedding_id, title, description, due_date, status'),
      updateTask: (id: string, patch: Body<'UpdateTaskBody'>) =>
        update<Task>('tasks', id, patch, 'id, wedding_id, title, description, due_date, status'),
      removeTask: (id: string) => remove('tasks', id),

      customRequests: (weddingId: string) =>
        many<CustomRequest>(`select ${CUSTOM_REQUEST} from public.custom_requests where wedding_id = $1::uuid order by created_at`, [weddingId]),
      addCustomRequest: (weddingId: string, input: Body<'CreateCustomRequestBody'>) =>
        insert<CustomRequest>('custom_requests', { weddingId, ...input }, CUSTOM_REQUEST),
      updateCustomRequest: (id: string, patch: Body<'UpdateCustomRequestBody'>) =>
        update<CustomRequest>('custom_requests', id, patch, CUSTOM_REQUEST),

      timeline: (weddingId: string) =>
        many<TimelineItem>(`select id, wedding_id, title, description, location, starts_at, is_nekath from public.timeline_items
                            where wedding_id = $1::uuid order by starts_at, sort_order`, [weddingId]),
      addTimelineItem: (weddingId: string, input: Body<'CreateTimelineBody'>) =>
        insert<TimelineItem>('timeline_items', { weddingId, ...input }, 'id, wedding_id, title, description, location, starts_at, is_nekath'),
      removeTimelineItem: (id: string) => remove('timeline_items', id),

      messages: (weddingId: string, bookingId?: string) =>
        many<Message>(
          `select m.id, m.wedding_id, m.booking_id, m.sender_id, p.full_name as sender_name, p.role as sender_role, m.body, m.created_at
           from public.messages m left join public.profiles p on p.id = m.sender_id
           where m.wedding_id = $1::uuid and m.booking_id is not distinct from $2::uuid order by m.created_at limit 500`,
          [weddingId, bookingId ?? null],
        ),
      sendMessage: (weddingId: string, input: Body<'SendMessageBody'>) =>
        insert<Message>('messages', { weddingId, ...input }, 'id, wedding_id, booking_id, sender_id, body, created_at'),
    },

    // ------------------------------------------------------------ bookings
    bookings: {
      list(q: Body<'BookingListQuery'>): Promise<Page<Booking>> {
        const { params, bind } = binder();
        const where: string[] = [];
        if (q.weddingId) where.push(`b.wedding_id = ${bind(q.weddingId, 'uuid')}`);
        if (q.status) where.push(`b.status = ${bind(q.status, 'public.booking_status')}`);
        return page<Booking>(BOOKING_SELECT, 'from public.bookings b', where, 'b.created_at desc', params, q);
      },
      get: bookingById,
      request: (input: Body<'CreateBookingBody'>) =>
        bookingCall('select id from public.request_booking($1::uuid, $2::uuid, $3::uuid, $4::int)', [
          input.weddingId, input.listingId, input.gigId ?? null, input.quantity ?? null,
        ]),
      respond: (id: string, accept: boolean, reason?: string) =>
        bookingCall('select id from public.respond_to_booking($1::uuid, $2::boolean, $3::text)', [id, accept, reason ?? null]),
      swap: (id: string, input: Body<'SwapBookingBody'>) =>
        bookingCall('select id from public.swap_booking($1::uuid, $2::uuid, $3::uuid, $4::numeric, $5::int)', [
          id, input.listingId, input.gigId ?? null, input.price ?? null, input.quantity ?? null,
        ]),
      cancel: (id: string, reason?: string) => bookingCall('select id from public.cancel_booking($1::uuid, $2::text)', [id, reason ?? null]),
      complete: (id: string) => bookingCall('select id from public.complete_booking($1::uuid)', [id]),
      payments: (id: string) => many<Payment>(`${PAYMENT_SELECT} where p.booking_id = $1::uuid order by p.created_at`, [id]),
      recordPayment: (id: string, input: Body<'RecordPaymentBody'>) =>
        one<Payment>(
          `select ${cols(PAYMENT)} from public.record_payment($1::uuid, $2::public.payment_kind, $3::numeric, $4::text, $5::text)`,
          [id, input.kind, input.amount, input.method, input.reference ?? null],
        ),
      review: (id: string, input: Body<'CreateReviewBody'>) =>
        insert<{ id: string; rating: number }>('reviews', { bookingId: id, ...input }, 'id, rating'),
    },

    // ------------------------------------------------------------ packages
    packages: {
      list: () => many<WeddingPackage>(`${PACKAGE_SELECT} order by p.is_published desc, p.price nulls last`),
      get: (id: string) => packageBy('id', id),
      getBySlug: (slug: string) => packageBy('slug', slug),
      save: (id: string | null, slug: string | null, { items, ...pkg }: Body<'SavePackageBody'>) =>
        run(async (tx) => {
          const row = toRow(id ? pkg : { ...pkg, slug });
          const keys = Object.keys(row);
          const saved = id
            ? await tx.one<{ id: string }>(
                `update public.packages t set ${keys.map((k) => `${k} = r.${k}`).join(', ')}
                 from jsonb_populate_record(null::public.packages, $1::jsonb) r where t.id = $2::uuid returning t.id`,
                [JSON.stringify(row), id],
              )
            : await tx.one<{ id: string }>(insertSql('packages', keys, 'id'), [JSON.stringify(row)]);
          if (!saved) return null;
          await tx.rows('delete from public.package_items where package_id = $1::uuid returning id', [saved.id]);
          await tx.rows(
            `insert into public.package_items (package_id, listing_id, gig_id, category, quantity, price, notes, sort_order)
             select $1::uuid, i."listingId", i."gigId", i.category, i.quantity, i.price, i.notes, i.n::int
             from rows from (jsonb_to_recordset($2::jsonb) as ("listingId" uuid, "gigId" uuid, category public.vendor_category, quantity int, price numeric, notes text))
               with ordinality i("listingId", "gigId", category, quantity, price, notes, n)
             returning id`,
            [saved.id, JSON.stringify(items)],
          );
          return camelize(await tx.one(`${PACKAGE_SELECT} where p.id = $1::uuid`, [saved.id])) as WeddingPackage;
        }),
      remove: (id: string) => remove('packages', id),
    },

    // ------------------------------------------------------------ notifications
    notifications: {
      list: () => many<Notification>('select id, title, body, href, read_at, created_at from public.notifications order by created_at desc limit 30'),
      unread: async () =>
        (await one<{ n: number }>('select count(*)::int as n from public.notifications where read_at is null'))!.n,
      markAllRead: async () => {
        await many('update public.notifications set read_at = now() where read_at is null returning id');
      },
    },

    // ------------------------------------------------------------ admin
    admin: {
      overview: async (): Promise<AdminOverview> =>
        (await one<AdminOverview>(`
          select
            (select count(*) from public.vendors where verification_status = 'pending')::int as vendors_pending,
            (select count(*) from public.vendors where verification_status = 'verified')::int as vendors_verified,
            (select count(*) from public.weddings where status in ('planning', 'booked'))::int as weddings_open,
            (select count(*) from public.weddings where status in ('planning', 'booked') and assigned_agent_id is null)::int as weddings_unassigned,
            (select count(*) from public.bookings where status = 'pending_vendor')::int as bookings_awaiting_vendor,
            (select count(*) from public.bookings b where b.status in ('declined', 'expired')
               and not exists (select 1 from public.bookings n where n.replaces_booking_id = b.id))::int as bookings_need_backup,
            (select count(*) from public.bookings where status = 'accepted')::int as bookings_advance_due,
            (select count(*) from public.custom_requests where status = 'open')::int as custom_requests_open,
            (select count(*) from public.payment_orders where status = 'review' or (provider = 'bank_transfer' and status = 'pending'))::int as payments_to_check,
            (select coalesce(sum(amount), 0) from public.payments where kind = 'commission' and status = 'pending') as commission_pending,
            (select coalesce(sum(amount), 0) from public.payments where kind = 'commission' and status = 'succeeded') as commission_collected,
            (select coalesce(sum(price), 0) from public.bookings where status in ('confirmed', 'completed')) as confirmed_value,
            (select json_agg(json_build_object('month', to_char(m, 'YYYY-MM'), 'weddings',
                (select count(*) from public.weddings w where w.status <> 'cancelled' and date_trunc('month', w.wedding_date) = m)) order by m)
             from generate_series(date_trunc('month', current_date), date_trunc('month', current_date) + interval '11 months', interval '1 month') m) as weddings_by_month,
            coalesce((select json_agg(s order by s.count desc) from (select status, count(*)::int as count from public.bookings group by status) s), '[]') as bookings_by_status`))!,
      setCategory: (category: string, isOpen: boolean) =>
        one<{ category: string; isOpen: boolean }>(
          'update public.vendor_categories set is_open = $2::boolean where category = $1::public.vendor_category returning category, is_open',
          [category, isOpen],
        ),
      payments: () => many<Payment>(`${PAYMENT_SELECT} order by p.created_at desc limit 300`),
      settleCommission: (id: string) =>
        one<Payment>(`select ${cols(PAYMENT)} from public.settle_commission($1::uuid)`, [id]),
      removeReview: (id: string) => remove('reviews', id),
      activity: () =>
        many<AuditEntry>(`select a.id, a.at, a.action, a.detail, a.ip, p.full_name as actor_name
          from public.audit_log a left join public.profiles p on p.id = a.actor_id order by a.at desc limit 200`),
    },
  };
}

export type Repos = ReturnType<typeof createRepos>;

/** Builds repos for a caller; no user = anonymous. */
export type RepoFactory = (userId?: string) => Repos;
export const repoFactory =
  (db: Database): RepoFactory =>
  (userId) =>
    createRepos(db, userId ? { kind: 'user', userId } : { kind: 'anon' });

/** Privileged operations for background jobs (service role, bypasses RLS). */
export interface SystemRepo {
  expireStaleBookings(): Promise<number>;
  expireFeaturedVendors(): Promise<number>;
  purgeOldRecords(): Promise<number>;
}
export function createSystemRepo(db: Database): SystemRepo {
  const call = async (fn: string) =>
    (await db.as({ kind: 'service' }, (tx) => tx.one<{ n: number }>(`select public.${fn}() as n`)))!.n;
  return {
    expireStaleBookings: () => call('expire_stale_bookings'),
    expireFeaturedVendors: () => call('expire_featured_vendors'),
    purgeOldRecords: () => call('purge_old_records'),
  };
}
