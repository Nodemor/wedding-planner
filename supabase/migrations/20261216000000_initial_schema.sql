-- =====================================================================================
-- Wedding platform - initial schema, row-level security, and booking-flow functions
-- =====================================================================================
--
-- Design notes
-- ------------
-- * Roles live in public.profiles.role (customer | vendor | agent | admin). Policies read
--   it through SECURITY DEFINER helpers in the non-exposed `private` schema, so policies
--   on profiles never recurse.
-- * Double booking is impossible at the database level: a partial UNIQUE index on
--   bookings(listing_id, event_date) covers every status that occupies a date
--   (requested, pending_vendor, accepted, confirmed, completed). Declined, expired and
--   cancelled bookings drop out of the index, so the date frees up for the backup.
--   (A plain UNIQUE constraint would keep a declined booking blocking the date forever.)
-- * Bookings and payments are written only through the SECURITY DEFINER functions at
--   the bottom (request_booking, assign_agent, respond_to_booking, swap_booking, ...).
--   There are deliberately no INSERT/UPDATE policies on those tables for clients, so the
--   state machine cannot be bypassed with a direct PostgREST call.
-- * Guard triggers enforce column-level rules RLS can't express (e.g. vendors can't
--   verify themselves, users can't change their own role). They only apply to direct
--   client writes (current_user = authenticated/anon); trusted functions and the
--   service role pass through.
-- * Errors raised with SQLSTATE 'PTxxx' are mapped to HTTP status xxx by PostgREST and
--   by our API. The message is a stable machine-readable code (e.g. listing_unavailable).
-- =====================================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- -------------------------------------------------------------------------------------
-- Enums (mirrored in packages/shared/src/domain.ts)
-- -------------------------------------------------------------------------------------
create type public.user_role as enum ('customer', 'vendor', 'agent', 'admin');

create type public.vendor_category as enum (
  'venue_hotel',        -- venues and hotels
  'photography_video',  -- photography and video
  'planner_decor',      -- planners and decor
  'wedding_car',        -- wedding cars
  'cake_food',          -- cakes and food
  'astrologer',         -- astrologers (Nekath)
  'dance_music'         -- dancers and music
);

create type public.verification_status as enum ('pending', 'verified', 'rejected', 'suspended');
create type public.availability_status as enum ('available', 'blocked', 'booked');
create type public.wedding_status as enum ('planning', 'booked', 'completed', 'cancelled');
create type public.booking_status as enum (
  'requested', 'pending_vendor', 'accepted', 'confirmed', 'completed', 'declined', 'expired', 'cancelled'
);
create type public.payment_kind as enum ('advance', 'balance', 'refund', 'commission');
create type public.payment_status as enum ('pending', 'succeeded', 'failed');
create type public.task_status as enum ('todo', 'in_progress', 'done');
create type public.media_type as enum ('image', 'video');
create type public.portfolio_edit_status as enum ('pending', 'approved', 'rejected');
create type public.portfolio_edit_target as enum ('vendor', 'listing', 'listing_media_add', 'listing_media_remove');

-- -------------------------------------------------------------------------------------
-- Generic helpers
-- -------------------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- True when the current request was made with the service-role key.
create function private.is_service_role()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
$$;

-- =====================================================================================
-- Tables
-- =====================================================================================

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null default 'customer',
  full_name   text,
  phone       text,
  area        text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'One row per auth user. role drives every RLS policy.';
create index profiles_role_idx on public.profiles (role);

-- Role helpers (SECURITY DEFINER so policies on profiles don't recurse).
create function private.user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.user_role()) = 'admin', false)
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.user_role()) in ('agent', 'admin'), false)
$$;

-- ---------------------------------------------------------------- vendors
create table public.vendors (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null references public.profiles (id) on delete restrict,
  business_name        text not null check (length(business_name) between 2 and 120),
  slug                 text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category             public.vendor_category not null,
  area                 text not null default 'Matara',
  description          text,
  phone                text,
  email                text,
  website              text,
  cover_image_url      text,
  advance_percent      numeric(5,2) not null default 25 check (advance_percent between 0 and 100),
  commission_percent   numeric(5,2) not null default 10 check (commission_percent between 0 and 100),
  verification_status  public.verification_status not null default 'pending',
  verification_notes   text,
  verified_by          uuid references public.profiles (id) on delete set null,
  verified_at          timestamptz,
  rating_avg           numeric(3,2) not null default 0,
  rating_count         integer not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on table public.vendors is 'A business (hotel, studio, car hire, troupe...). Bookable things live in listings.';
create index vendors_owner_idx on public.vendors (owner_id);
create index vendors_browse_idx on public.vendors (category, area) where verification_status = 'verified';

-- ---------------------------------------------------------------- listings
create table public.listings (
  id           uuid primary key default gen_random_uuid(),
  vendor_id    uuid not null references public.vendors (id) on delete cascade,
  title        text not null check (length(title) between 2 and 120),
  kind         text not null,                 -- e.g. hall, car, photographer, troupe, cake
  description  text,
  capacity     integer check (capacity > 0),  -- guests for a hall, seats for a car, members of a troupe
  base_price   numeric(12,2) check (base_price >= 0),
  currency     char(3) not null default 'LKR',
  attributes   jsonb not null default '{}'::jsonb,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.listings is 'One bookable unit under a vendor: each car, each photographer, each hall, each troupe.';
create index listings_vendor_idx on public.listings (vendor_id);

-- ---------------------------------------------------------------- listing_media
create table public.listing_media (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings (id) on delete cascade,
  url         text not null,
  media_type  public.media_type not null default 'image',
  caption     text,
  sort_order  integer not null default 0,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index listing_media_listing_idx on public.listing_media (listing_id, sort_order);

-- ---------------------------------------------------------------- gigs
create table public.gigs (
  id              uuid primary key default gen_random_uuid(),
  listing_id      uuid not null references public.listings (id) on delete cascade,
  title           text not null check (length(title) between 2 and 120),
  description     text,
  price           numeric(12,2) not null check (price >= 0),
  currency        char(3) not null default 'LKR',
  inclusions      text[] not null default '{}',
  duration_hours  numeric(4,1) check (duration_hours > 0),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.gigs is 'A priced service offered by a listing, e.g. "Full-day coverage + album", with inclusions.';
create index gigs_listing_idx on public.gigs (listing_id);

-- ---------------------------------------------------------------- availability
create table public.availability (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings (id) on delete cascade,
  date        date not null,
  status      public.availability_status not null default 'available',
  booking_id  uuid,  -- FK added after bookings exists
  note        text,
  updated_at  timestamptz not null default now(),
  constraint availability_listing_date_key unique (listing_id, date),
  constraint availability_booked_has_booking check ((status = 'booked') = (booking_id is not null))
);
comment on table public.availability is
  'Per-listing, per-date overrides. No row = available. Vendors set available/blocked; booked is set by respond_to_booking().';

-- ---------------------------------------------------------------- packages
create table public.packages (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description   text,
  area          text not null default 'Matara',
  price         numeric(12,2) check (price >= 0),
  currency      char(3) not null default 'LKR',
  is_published  boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.package_items (
  id          uuid primary key default gen_random_uuid(),
  package_id  uuid not null references public.packages (id) on delete cascade,
  listing_id  uuid references public.listings (id) on delete restrict,
  gig_id      uuid references public.gigs (id) on delete restrict,
  category    public.vendor_category,  -- placeholder item: "any verified photographer"
  quantity    integer not null default 1 check (quantity > 0),
  price       numeric(12,2) check (price >= 0),
  notes       text,
  sort_order  integer not null default 0,
  constraint package_items_has_target check (listing_id is not null or category is not null)
);
create index package_items_package_idx on public.package_items (package_id, sort_order);

-- ---------------------------------------------------------------- weddings
create table public.weddings (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references public.profiles (id) on delete restrict default auth.uid(),
  title              text,  -- e.g. "Nimali & Kasun"
  wedding_date       date not null,
  area               text not null default 'Matara',
  budget             numeric(12,2) check (budget >= 0),
  currency           char(3) not null default 'LKR',
  guest_count        integer check (guest_count > 0),
  assigned_agent_id  uuid references public.profiles (id) on delete set null,
  package_id         uuid references public.packages (id) on delete set null,
  status             public.wedding_status not null default 'planning',
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index weddings_customer_idx on public.weddings (customer_id);
create index weddings_agent_idx on public.weddings (assigned_agent_id);
create index weddings_unassigned_idx on public.weddings (area, wedding_date) where assigned_agent_id is null;

-- ---------------------------------------------------------------- bookings
create table public.bookings (
  id                   uuid primary key default gen_random_uuid(),
  wedding_id           uuid not null references public.weddings (id) on delete cascade,
  listing_id           uuid not null references public.listings (id) on delete restrict,
  gig_id               uuid references public.gigs (id) on delete set null,
  vendor_id            uuid not null references public.vendors (id) on delete restrict,   -- denormalised for RLS
  customer_id          uuid not null references public.profiles (id) on delete restrict,  -- denormalised for RLS
  event_date           date not null,
  status               public.booking_status not null default 'requested',
  price                numeric(12,2) not null check (price >= 0),
  advance_amount       numeric(12,2) not null default 0 check (advance_amount >= 0),
  currency             char(3) not null default 'LKR',
  respond_by           timestamptz,  -- vendor must accept/decline before this (24h after being notified)
  responded_at         timestamptz,
  status_reason        text,         -- decline / cancel / expiry reason
  replaces_booking_id  uuid references public.bookings (id) on delete set null,  -- backup swapped in by the agent
  created_by           uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint bookings_advance_le_price check (advance_amount <= price),
  constraint bookings_pending_has_deadline check (status <> 'pending_vendor' or respond_by is not null)
);

-- THE double-booking guard. Concurrent inserts for the same listing+date serialise on this
-- index; the loser gets unique_violation (23505), surfaced as HTTP 409.
create unique index bookings_one_active_per_listing_date
  on public.bookings (listing_id, event_date)
  where status in ('requested', 'pending_vendor', 'accepted', 'confirmed', 'completed');

create index bookings_wedding_idx on public.bookings (wedding_id);
create index bookings_vendor_idx on public.bookings (vendor_id, status);
create index bookings_customer_idx on public.bookings (customer_id);
create index bookings_awaiting_vendor_idx on public.bookings (respond_by) where status = 'pending_vendor';

alter table public.availability
  add constraint availability_booking_fk foreign key (booking_id) references public.bookings (id) on delete cascade;

-- ---------------------------------------------------------------- payments
create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references public.bookings (id) on delete restrict,
  kind          public.payment_kind not null,
  amount        numeric(12,2) not null check (amount > 0),
  currency      char(3) not null default 'LKR',
  status        public.payment_status not null default 'pending',
  method        text,          -- card, bank_transfer, cash, ...
  provider_ref  text unique,   -- gateway transaction id
  paid_at       timestamptz,
  recorded_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
comment on column public.payments.kind is
  'advance/balance: customer -> platform; refund: platform -> customer; commission: platform share of the booking.';
create index payments_booking_idx on public.payments (booking_id);

-- ---------------------------------------------------------------- tasks
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  title        text not null,
  description  text,
  due_date     date,
  status       public.task_status not null default 'todo',
  assigned_to  uuid references public.profiles (id) on delete set null,
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_wedding_idx on public.tasks (wedding_id, due_date);

-- ---------------------------------------------------------------- timeline_items
create table public.timeline_items (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  booking_id   uuid references public.bookings (id) on delete set null,
  title        text not null,        -- e.g. "Poruwa ceremony"
  description  text,
  location     text,
  starts_at    timestamptz not null,
  ends_at      timestamptz,
  is_nekath    boolean not null default false,  -- auspicious time set by the astrologer
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint timeline_items_order check (ends_at is null or ends_at >= starts_at)
);
create index timeline_items_wedding_idx on public.timeline_items (wedding_id, starts_at);

-- ---------------------------------------------------------------- messages
-- booking_id null  => wedding thread (couple + agent)
-- booking_id set   => booking thread (couple + agent + that vendor)
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.weddings (id) on delete cascade,
  booking_id  uuid references public.bookings (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  body        text not null check (length(body) between 1 and 4000),
  created_at  timestamptz not null default now()
);
create index messages_wedding_idx on public.messages (wedding_id, created_at);
create index messages_booking_idx on public.messages (booking_id, created_at) where booking_id is not null;

-- ---------------------------------------------------------------- reviews
create table public.reviews (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null unique references public.bookings (id) on delete cascade,
  reviewer_id  uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  vendor_id    uuid not null references public.vendors (id) on delete cascade,   -- set by trigger
  listing_id   uuid not null references public.listings (id) on delete cascade,  -- set by trigger
  rating       smallint not null check (rating between 1 and 5),
  comment      text check (length(comment) <= 4000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index reviews_vendor_idx on public.reviews (vendor_id);

-- ---------------------------------------------------------------- portfolio_edits
-- Every change to a vendor's public portfolio is logged here.
--  * Changes proposed by someone else (agent/admin) start as `pending` and only go live
--    when the vendor approves them (the approval trigger applies them).
--  * Changes the vendor owner makes directly are logged as already-approved.
create table public.portfolio_edits (
  id           uuid primary key default gen_random_uuid(),
  vendor_id    uuid not null references public.vendors (id) on delete cascade,
  listing_id   uuid references public.listings (id) on delete cascade,
  editor_id    uuid references public.profiles (id) on delete set null default auth.uid(),
  target       public.portfolio_edit_target not null,
  changes      jsonb not null check (jsonb_typeof(changes) = 'object'),
  previous     jsonb,
  note         text,
  status       public.portfolio_edit_status not null default 'pending',
  reviewed_by  uuid references public.profiles (id) on delete set null,
  reviewed_at  timestamptz,
  applied_at   timestamptz,
  created_at   timestamptz not null default now(),
  constraint portfolio_edits_listing_required check (target = 'vendor' or listing_id is not null)
);
create index portfolio_edits_vendor_idx on public.portfolio_edits (vendor_id, status, created_at desc);

-- updated_at triggers
create trigger set_updated_at before update on public.profiles       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.vendors        for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.listings       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.gigs           for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.availability   for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.packages       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.weddings       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.bookings       for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.tasks          for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.timeline_items for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.reviews        for each row execute function private.set_updated_at();

-- =====================================================================================
-- Access helpers (defined after the tables because SQL function bodies are checked)
-- =====================================================================================
create function private.owns_vendor(p_vendor_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.vendors v
    where v.id = p_vendor_id and v.owner_id = (select auth.uid())
  )
$$;

create function private.vendor_is_public(p_vendor_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.vendors v
    where v.id = p_vendor_id and v.verification_status = 'verified'
  )
$$;

-- Visible = active listing of a verified vendor, or you own it, or you're staff.
create function private.can_see_listing(p_listing_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.listings l
    join public.vendors v on v.id = l.vendor_id
    where l.id = p_listing_id
      and (
        (l.is_active and v.verification_status = 'verified')
        or v.owner_id = (select auth.uid())
        or (select private.is_staff())
      )
  )
$$;

create function private.can_manage_listing(p_listing_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select private.is_admin()) or exists (
    select 1
    from public.listings l
    join public.vendors v on v.id = l.vendor_id
    where l.id = p_listing_id and v.owner_id = (select auth.uid())
  )
$$;

-- Couple, assigned agent, or admin.
create function private.can_access_wedding(p_wedding_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select private.is_admin()) or exists (
    select 1 from public.weddings w
    where w.id = p_wedding_id
      and (w.customer_id = (select auth.uid()) or w.assigned_agent_id = (select auth.uid()))
  )
$$;

create function private.is_wedding_agent(p_wedding_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.weddings w
    where w.id = p_wedding_id and w.assigned_agent_id = (select auth.uid())
  )
$$;

-- A vendor with a live booking in this wedding (lets them see the day's timeline).
create function private.vendor_in_wedding(p_wedding_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.bookings b
    join public.vendors v on v.id = b.vendor_id
    where b.wedding_id = p_wedding_id
      and v.owner_id = (select auth.uid())
      and b.status in ('pending_vendor', 'accepted', 'confirmed', 'completed')
  )
$$;

-- Couple, the vendor, the wedding's agent, or admin.
create function private.can_access_booking(p_booking_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select private.is_admin()) or exists (
    select 1
    from public.bookings b
    join public.weddings w on w.id = b.wedding_id
    join public.vendors v on v.id = b.vendor_id
    where b.id = p_booking_id
      and (
        b.customer_id = (select auth.uid())
        or w.assigned_agent_id = (select auth.uid())
        or v.owner_id = (select auth.uid())
      )
  )
$$;

-- Lets couples and vendors see each other's names/phones once they share a booking.
create function private.shares_booking_with(p_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.bookings b
    join public.vendors v on v.id = b.vendor_id
    where (b.customer_id = (select auth.uid()) and v.owner_id = p_profile_id)
       or (v.owner_id = (select auth.uid()) and b.customer_id = p_profile_id)
  )
$$;

-- =====================================================================================
-- Triggers: signup, guards, reviews, messages, portfolio log
-- =====================================================================================

-- New auth user -> profile. Users may self-select customer or vendor only;
-- agent/admin are granted by an admin.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'role' = 'vendor' then 'vendor'::public.user_role
         else 'customer'::public.user_role end,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(nullif(new.phone, ''), nullif(new.raw_user_meta_data ->> 'phone', ''))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- profiles: only admins change roles.
create function private.guard_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and new.role is distinct from old.role
     and not private.is_admin() then
    raise exception 'only_admins_can_change_roles' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
create trigger guard_profile before update on public.profiles
  for each row execute function private.guard_profile();

-- vendors: owners can't verify themselves, rate themselves, or change commission.
create function private.guard_vendor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') or private.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verification_status := 'pending';
    new.verification_notes  := null;
    new.verified_by         := null;
    new.verified_at         := null;
    new.rating_avg          := 0;
    new.rating_count        := 0;
    new.commission_percent  := 10;
  elsif new.owner_id            is distinct from old.owner_id
     or new.verification_status is distinct from old.verification_status
     or new.verification_notes  is distinct from old.verification_notes
     or new.verified_by         is distinct from old.verified_by
     or new.verified_at         is distinct from old.verified_at
     or new.rating_avg          is distinct from old.rating_avg
     or new.rating_count        is distinct from old.rating_count
     or new.commission_percent  is distinct from old.commission_percent then
    raise exception 'admin_only_vendor_fields' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
create trigger guard_vendor before insert or update on public.vendors
  for each row execute function private.guard_vendor();

-- weddings: the couple can't pick their own agent or re-date a wedding that has bookings.
create function private.guard_wedding()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') or private.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.customer_id       := auth.uid();
    new.assigned_agent_id := null;
    new.status            := 'planning';
  elsif new.customer_id is distinct from old.customer_id
     or new.assigned_agent_id is distinct from old.assigned_agent_id then
    raise exception 'use_assign_agent' using errcode = 'PT403';
  elsif new.wedding_date is distinct from old.wedding_date and exists (
      select 1 from public.bookings b
      where b.wedding_id = new.id
        and b.status in ('requested', 'pending_vendor', 'accepted', 'confirmed', 'completed')
  ) then
    raise exception 'wedding_date_locked_by_bookings' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger guard_wedding before insert or update on public.weddings
  for each row execute function private.guard_wedding();

-- reviews: only for completed bookings, only by that booking's customer.
create function private.prepare_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  if tg_op = 'UPDATE' and new.booking_id is distinct from old.booking_id then
    raise exception 'review_booking_is_immutable' using errcode = 'PT400';
  end if;

  select * into v_booking from public.bookings where id = new.booking_id;
  if not found then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;
  if v_booking.status <> 'completed' then
    raise exception 'reviews_require_completed_booking' using errcode = 'PT409';
  end if;
  if auth.uid() is not null and new.reviewer_id is distinct from v_booking.customer_id then
    raise exception 'only_the_customer_can_review' using errcode = 'PT403';
  end if;

  new.vendor_id  := v_booking.vendor_id;
  new.listing_id := v_booking.listing_id;
  return new;
end;
$$;
create trigger prepare_review before insert or update on public.reviews
  for each row execute function private.prepare_review();

create function private.refresh_vendor_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vendor_id uuid;
begin
  if tg_op = 'DELETE' then
    v_vendor_id := old.vendor_id;
  else
    v_vendor_id := new.vendor_id;
  end if;

  update public.vendors v
     set rating_avg   = coalesce(s.avg_rating, 0),
         rating_count = s.n
    from (
      select round(avg(r.rating)::numeric, 2) as avg_rating, count(*)::int as n
      from public.reviews r
      where r.vendor_id = v_vendor_id
    ) s
   where v.id = v_vendor_id;
  return null;
end;
$$;
create trigger refresh_vendor_rating after insert or update or delete on public.reviews
  for each row execute function private.refresh_vendor_rating();

-- messages: a booking thread always belongs to that booking's wedding.
create function private.prepare_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.booking_id is not null then
    select b.wedding_id into new.wedding_id from public.bookings b where b.id = new.booking_id;
  end if;
  return new;
end;
$$;
create trigger prepare_message before insert on public.messages
  for each row execute function private.prepare_message();

-- portfolio_edits: validate proposals.
create function private.validate_portfolio_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.listing_id is not null and not exists (
    select 1 from public.listings l where l.id = new.listing_id and l.vendor_id = new.vendor_id
  ) then
    raise exception 'listing_not_in_vendor' using errcode = 'PT400';
  end if;

  if current_user in ('authenticated', 'anon') then
    new.editor_id   := auth.uid();
    new.status      := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.applied_at  := null;
  end if;
  return new;
end;
$$;
create trigger validate_portfolio_edit before insert on public.portfolio_edits
  for each row execute function private.validate_portfolio_edit();

-- portfolio_edits: when the vendor approves, apply the change. Only whitelisted fields.
create function private.apply_portfolio_edit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := new.changes;
begin
  if old.status <> 'pending' then
    raise exception 'portfolio_edit_already_reviewed' using errcode = 'PT409';
  end if;
  if new.changes    is distinct from old.changes
     or new.vendor_id  is distinct from old.vendor_id
     or new.listing_id is distinct from old.listing_id
     or new.target     is distinct from old.target
     or new.editor_id  is distinct from old.editor_id then
    raise exception 'portfolio_edit_is_immutable' using errcode = 'PT400';
  end if;
  if new.status = 'pending' then
    return new;
  end if;
  if new.status = 'approved' and auth.uid() is not null and not private.owns_vendor(new.vendor_id) then
    raise exception 'only_the_vendor_can_approve' using errcode = 'PT403';
  end if;

  new.reviewed_by := auth.uid();
  new.reviewed_at := now();

  if new.status = 'approved' then
    perform set_config('app.applying_portfolio_edit', 'on', true);

    if new.target = 'vendor' then
      update public.vendors set
        business_name   = coalesce(c ->> 'business_name', business_name),
        description     = coalesce(c ->> 'description', description),
        phone           = coalesce(c ->> 'phone', phone),
        email           = coalesce(c ->> 'email', email),
        website         = coalesce(c ->> 'website', website),
        cover_image_url = coalesce(c ->> 'cover_image_url', cover_image_url)
      where id = new.vendor_id;

    elsif new.target = 'listing' then
      update public.listings set
        title       = coalesce(c ->> 'title', title),
        kind        = coalesce(c ->> 'kind', kind),
        description = coalesce(c ->> 'description', description),
        capacity    = coalesce((c ->> 'capacity')::integer, capacity),
        base_price  = coalesce((c ->> 'base_price')::numeric, base_price),
        attributes  = coalesce(c -> 'attributes', attributes)
      where id = new.listing_id and vendor_id = new.vendor_id;

    elsif new.target = 'listing_media_add' then
      insert into public.listing_media (listing_id, url, media_type, caption, created_by)
      values (
        new.listing_id,
        c ->> 'url',
        coalesce((c ->> 'media_type')::public.media_type, 'image'),
        c ->> 'caption',
        new.editor_id
      );

    elsif new.target = 'listing_media_remove' then
      delete from public.listing_media
      where id = (c ->> 'media_id')::uuid and listing_id = new.listing_id;
    end if;

    new.applied_at := now();
    perform set_config('app.applying_portfolio_edit', 'off', true);
  end if;

  return new;
end;
$$;
create trigger apply_portfolio_edit before update on public.portfolio_edits
  for each row execute function private.apply_portfolio_edit();

-- vendors/listings: log direct edits (by the owner or an admin) as already-approved entries.
create function private.log_portfolio_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     jsonb := to_jsonb(old);
  v_new     jsonb := to_jsonb(new);
  v_keys    text[];
  v_changes jsonb := '{}'::jsonb;
  v_prev    jsonb := '{}'::jsonb;
  k         text;
begin
  -- Skip system writes (service role, rating refresh) and edits being applied from a proposal.
  if auth.uid() is null or coalesce(current_setting('app.applying_portfolio_edit', true), 'off') = 'on' then
    return null;
  end if;

  if tg_table_name = 'vendors' then
    v_keys := array['business_name', 'description', 'phone', 'email', 'website', 'cover_image_url'];
  else
    v_keys := array['title', 'kind', 'description', 'capacity', 'base_price', 'attributes', 'is_active'];
  end if;

  foreach k in array v_keys loop
    if v_new -> k is distinct from v_old -> k then
      v_changes := v_changes || jsonb_build_object(k, v_new -> k);
      v_prev    := v_prev    || jsonb_build_object(k, v_old -> k);
    end if;
  end loop;

  if v_changes = '{}'::jsonb then
    return null;
  end if;

  insert into public.portfolio_edits
    (vendor_id, listing_id, editor_id, target, changes, previous, status, reviewed_by, reviewed_at, applied_at)
  values (
    coalesce((v_new ->> 'vendor_id')::uuid, (v_new ->> 'id')::uuid),
    case when tg_table_name = 'listings' then (v_new ->> 'id')::uuid end,
    auth.uid(),
    case when tg_table_name = 'vendors' then 'vendor'::public.portfolio_edit_target
         else 'listing'::public.portfolio_edit_target end,
    v_changes, v_prev, 'approved', auth.uid(), now(), now()
  );
  return null;
end;
$$;
create trigger log_portfolio_change after update on public.vendors
  for each row execute function private.log_portfolio_change();
create trigger log_portfolio_change after update on public.listings
  for each row execute function private.log_portfolio_change();

-- =====================================================================================
-- Booking flow functions (the only way to write bookings and payments)
-- =====================================================================================

-- Internal: insert one booking for a wedding. Callers have already checked permissions.
create function private.create_booking_row(
  p_wedding      public.weddings,
  p_listing_id   uuid,
  p_gig_id       uuid,
  p_price        numeric,
  p_replaces_id  uuid,
  p_actor_id     uuid
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing      public.listings;
  v_vendor       public.vendors;
  v_gig          public.gigs;
  v_price        numeric(12,2);
  v_status       public.booking_status;
  v_availability public.availability_status;
  v_booking      public.bookings;
begin
  select * into v_listing from public.listings where id = p_listing_id;
  if not found or not v_listing.is_active then
    raise exception 'listing_not_found' using errcode = 'PT404';
  end if;

  select * into v_vendor from public.vendors where id = v_listing.vendor_id;
  if v_vendor.verification_status <> 'verified' then
    raise exception 'vendor_not_verified' using errcode = 'PT409';
  end if;

  if p_gig_id is not null then
    select * into v_gig from public.gigs where id = p_gig_id and listing_id = p_listing_id and is_active;
    if not found then
      raise exception 'gig_not_found' using errcode = 'PT404';
    end if;
  end if;

  v_price := coalesce(p_price, v_gig.price, v_listing.base_price);
  if v_price is null then
    raise exception 'price_required' using errcode = 'PT400';
  end if;

  select a.status into v_availability
  from public.availability a
  where a.listing_id = p_listing_id and a.date = p_wedding.wedding_date;
  if v_availability in ('blocked', 'booked') then
    raise exception 'listing_unavailable' using errcode = 'PT409';
  end if;

  -- With an agent already on the wedding the vendor is notified straight away.
  v_status := case when p_wedding.assigned_agent_id is null then 'requested' else 'pending_vendor' end;

  begin
    insert into public.bookings (
      wedding_id, listing_id, gig_id, vendor_id, customer_id, event_date, status,
      price, advance_amount, currency, respond_by, replaces_booking_id, created_by
    )
    values (
      p_wedding.id, p_listing_id, p_gig_id, v_vendor.id, p_wedding.customer_id, p_wedding.wedding_date, v_status,
      v_price, round(v_price * v_vendor.advance_percent / 100, 2), v_listing.currency,
      case when v_status = 'pending_vendor' then now() + interval '24 hours' end,
      p_replaces_id, p_actor_id
    )
    returning * into v_booking;
  exception when unique_violation then
    raise exception 'listing_already_booked'
      using errcode = '23505',
            detail  = format('Listing %s is already taken on %s', p_listing_id, p_wedding.wedding_date);
  end;

  return v_booking;
end;
$$;

-- Internal: move a booking out of the active set and free its date.
create function private.release_booking(p_booking_id uuid, p_status public.booking_status, p_reason text)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  update public.bookings
     set status = p_status, status_reason = coalesce(p_reason, status_reason)
   where id = p_booking_id
  returning * into v_booking;

  delete from public.availability where booking_id = p_booking_id;
  return v_booking;
end;
$$;

-- Couple (or their agent/admin) adds a listing to their wedding.
create function public.request_booking(p_wedding_id uuid, p_listing_id uuid, p_gig_id uuid default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_wedding public.weddings;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;

  select * into v_wedding from public.weddings where id = p_wedding_id;
  -- `is not distinct from`: assigned_agent_id may be NULL, and NULL must count as "no", not "unknown".
  if not found or not (
    v_wedding.customer_id = v_uid
    or v_wedding.assigned_agent_id is not distinct from v_uid
    or private.is_admin()
  ) then
    raise exception 'wedding_not_found' using errcode = 'PT404';
  end if;
  if v_wedding.status in ('completed', 'cancelled') then
    raise exception 'wedding_closed' using errcode = 'PT409';
  end if;
  if v_wedding.wedding_date < current_date then
    raise exception 'wedding_date_in_past' using errcode = 'PT400';
  end if;

  return private.create_booking_row(v_wedding, p_listing_id, p_gig_id, null, null, v_uid);
end;
$$;

-- Admin assigns an agent (or auto-assigns the least busy one); an agent can claim an unassigned wedding.
-- Any `requested` bookings move to `pending_vendor` and the 24h clock starts.
create function public.assign_agent(p_wedding_id uuid, p_agent_id uuid default null)
returns public.weddings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_role    public.user_role := private.user_role();
  v_agent   uuid := p_agent_id;
  v_wedding public.weddings;
begin
  if v_role is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;

  select * into v_wedding from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'wedding_not_found' using errcode = 'PT404';
  end if;

  if v_role = 'agent' then
    if v_agent is not null and v_agent <> v_uid then
      raise exception 'agents_can_only_claim_for_themselves' using errcode = 'PT403';
    end if;
    if v_wedding.assigned_agent_id is not null and v_wedding.assigned_agent_id <> v_uid then
      raise exception 'wedding_already_assigned' using errcode = 'PT409';
    end if;
    v_agent := v_uid;
  elsif v_role = 'admin' then
    if v_agent is null then
      -- Prefer agents in the wedding's area, then the fewest open weddings.
      select p.id into v_agent
      from public.profiles p
      left join public.weddings w
        on w.assigned_agent_id = p.id and w.status in ('planning', 'booked')
      where p.role = 'agent'
      group by p.id
      order by (p.area is not distinct from v_wedding.area) desc, count(w.id) asc, p.created_at asc
      limit 1;
      if v_agent is null then
        raise exception 'no_agents_available' using errcode = 'PT409';
      end if;
    elsif not exists (select 1 from public.profiles where id = v_agent and role = 'agent') then
      raise exception 'not_an_agent' using errcode = 'PT400';
    end if;
  else
    raise exception 'forbidden' using errcode = 'PT403';
  end if;

  update public.weddings set assigned_agent_id = v_agent where id = p_wedding_id
  returning * into v_wedding;

  update public.bookings
     set status = 'pending_vendor', respond_by = now() + interval '24 hours'
   where wedding_id = p_wedding_id and status = 'requested';

  return v_wedding;
end;
$$;

-- Vendor accepts (date locks) or declines (date frees up for the agent's backup).
create function public.respond_to_booking(p_booking_id uuid, p_accept boolean, p_reason text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or not (private.owns_vendor(v_booking.vendor_id) or private.is_admin()) then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;
  if v_booking.status <> 'pending_vendor' then
    raise exception 'booking_not_awaiting_response' using errcode = 'PT409';
  end if;
  if v_booking.respond_by < now() then
    raise exception 'response_window_closed' using errcode = 'PT409';
  end if;

  if p_accept then
    update public.bookings
       set status = 'accepted', responded_at = now()
     where id = p_booking_id
    returning * into v_booking;

    insert into public.availability (listing_id, date, status, booking_id)
    values (v_booking.listing_id, v_booking.event_date, 'booked', v_booking.id)
    on conflict (listing_id, date)
      do update set status = 'booked', booking_id = excluded.booking_id, note = null;
  else
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'decline_reason_required' using errcode = 'PT400';
    end if;
    update public.bookings
       set status = 'declined', responded_at = now(), status_reason = p_reason
     where id = p_booking_id
    returning * into v_booking;
  end if;

  return v_booking;
end;
$$;

-- Agent replaces a declined/expired (or still-pending) booking with a backup listing.
create function public.swap_booking(
  p_booking_id uuid,
  p_listing_id uuid,
  p_gig_id     uuid default null,
  p_price      numeric default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_old     public.bookings;
  v_wedding public.weddings;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;

  select * into v_old from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;

  select * into v_wedding from public.weddings where id = v_old.wedding_id;
  if not (v_wedding.assigned_agent_id is not distinct from v_uid or private.is_admin()) then
    raise exception 'only_the_assigned_agent_can_swap' using errcode = 'PT403';
  end if;
  if v_old.status in ('confirmed', 'completed') then
    raise exception 'booking_not_swappable' using errcode = 'PT409';
  end if;
  if v_wedding.assigned_agent_id is null then
    raise exception 'assign_an_agent_first' using errcode = 'PT409';
  end if;

  if v_old.status in ('requested', 'pending_vendor', 'accepted') then
    perform private.release_booking(v_old.id, 'cancelled', 'Replaced by agent');
  end if;

  return private.create_booking_row(v_wedding, p_listing_id, p_gig_id, p_price, v_old.id, v_uid);
end;
$$;

-- Couple, their agent or an admin cancels before money has moved. Paid bookings: admin only (refund flow).
create function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_booking public.bookings;
  v_admin   boolean := private.is_admin();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'PT401';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or not (v_booking.customer_id = v_uid or private.is_wedding_agent(v_booking.wedding_id) or v_admin) then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;

  if v_booking.status in ('requested', 'pending_vendor', 'accepted')
     or (v_booking.status = 'confirmed' and v_admin) then
    return private.release_booking(p_booking_id, 'cancelled', p_reason);
  end if;

  raise exception 'booking_not_cancellable' using errcode = 'PT409';
end;
$$;

-- Agent/admin marks a paid booking done after the event. Unlocks reviews.
create function public.complete_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or not (private.is_wedding_agent(v_booking.wedding_id) or private.is_admin()) then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'booking_not_confirmed' using errcode = 'PT409';
  end if;
  if v_booking.event_date > current_date then
    raise exception 'event_not_happened_yet' using errcode = 'PT409';
  end if;

  update public.bookings set status = 'completed' where id = p_booking_id returning * into v_booking;
  return v_booking;
end;
$$;

-- Records a payment. Called by the payment-gateway webhook (service role) or by
-- the wedding's agent / an admin for cash and bank transfers.
-- When the advance is fully paid on an accepted booking it becomes `confirmed` and
-- the platform's commission is recorded.
create function public.record_payment(
  p_booking_id    uuid,
  p_kind          public.payment_kind,
  p_amount        numeric,
  p_method        text default null,
  p_provider_ref  text default null
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking  public.bookings;
  v_vendor   public.vendors;
  v_payment  public.payments;
  v_paid     numeric(12,2);
  v_trusted  boolean := private.is_service_role() or private.is_admin();
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;
  if not (v_trusted or private.is_wedding_agent(v_booking.wedding_id)) then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  if p_kind in ('refund', 'commission') and not v_trusted then
    raise exception 'admin_only_payment_kind' using errcode = 'PT403';
  end if;
  if p_kind in ('advance', 'balance') and v_booking.status not in ('accepted', 'confirmed', 'completed') then
    raise exception 'booking_not_accepted' using errcode = 'PT409';
  end if;

  insert into public.payments (booking_id, kind, amount, currency, status, method, provider_ref, paid_at, recorded_by)
  values (p_booking_id, p_kind, p_amount, v_booking.currency, 'succeeded', p_method, p_provider_ref, now(), auth.uid())
  returning * into v_payment;

  if p_kind = 'advance' and v_booking.status = 'accepted' then
    select coalesce(sum(amount), 0) into v_paid
    from public.payments
    where booking_id = p_booking_id and kind = 'advance' and status = 'succeeded';

    if v_paid >= v_booking.advance_amount then
      update public.bookings set status = 'confirmed' where id = p_booking_id;

      select * into v_vendor from public.vendors where id = v_booking.vendor_id;
      if v_vendor.commission_percent > 0 and not exists (
        select 1 from public.payments where booking_id = p_booking_id and kind = 'commission'
      ) then
        insert into public.payments (booking_id, kind, amount, currency, status, method)
        values (p_booking_id, 'commission', round(v_booking.price * v_vendor.commission_percent / 100, 2),
                v_booking.currency, 'pending', 'platform');
      end if;
    end if;
  end if;

  return v_payment;
end;
$$;

-- Expires bookings the vendor didn't answer within 24h. Run on a schedule:
--   * by the API (ENABLE_JOBS=true), or
--   * with pg_cron:  select cron.schedule('expire-bookings', '*/5 * * * *', 'select public.expire_stale_bookings()');
create function public.expire_stale_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.bookings
     set status = 'expired', status_reason = 'Vendor did not respond within 24 hours'
   where status = 'pending_vendor' and respond_by < now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Public calendar for a listing that reveals only the state of each date, never who booked it.
create function public.listing_calendar(p_listing_id uuid, p_from date, p_to date)
returns table (day date, state text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid_range' using errcode = 'PT400';
  end if;
  if not private.can_see_listing(p_listing_id) then
    raise exception 'listing_not_found' using errcode = 'PT404';
  end if;

  return query
  select
    d::date,
    case
      when a.status = 'booked' or b.status in ('accepted', 'confirmed', 'completed') then 'booked'
      when b.status in ('requested', 'pending_vendor') then 'held'
      when a.status = 'blocked' then 'blocked'
      else 'available'
    end
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
  left join public.availability a
    on a.listing_id = p_listing_id and a.date = d::date
  left join public.bookings b
    on b.listing_id = p_listing_id and b.event_date = d::date
   and b.status in ('requested', 'pending_vendor', 'accepted', 'confirmed', 'completed')
  order by d;
end;
$$;

-- Ids of public listings free on a date (no live booking, not blocked/booked).
-- Lets search filter by date without exposing other couples' bookings.
create function public.listing_ids_available_on(p_date date)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id
  from public.listings l
  join public.vendors v on v.id = l.vendor_id
  where l.is_active
    and v.verification_status = 'verified'
    and not exists (
      select 1 from public.availability a
      where a.listing_id = l.id and a.date = p_date and a.status in ('blocked', 'booked')
    )
    and not exists (
      select 1 from public.bookings b
      where b.listing_id = l.id and b.event_date = p_date
        and b.status in ('requested', 'pending_vendor', 'accepted', 'confirmed', 'completed')
    )
$$;

-- =====================================================================================
-- Row-level security
-- =====================================================================================
alter table public.profiles        enable row level security;
alter table public.vendors         enable row level security;
alter table public.listings        enable row level security;
alter table public.listing_media   enable row level security;
alter table public.gigs            enable row level security;
alter table public.availability    enable row level security;
alter table public.packages        enable row level security;
alter table public.package_items   enable row level security;
alter table public.weddings        enable row level security;
alter table public.bookings        enable row level security;
alter table public.payments        enable row level security;
alter table public.tasks           enable row level security;
alter table public.timeline_items  enable row level security;
alter table public.messages        enable row level security;
alter table public.reviews         enable row level security;
alter table public.portfolio_edits enable row level security;

-- ---------------------------------------------------------------- profiles
create policy "profiles: read own, staff, counterparts" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or role = 'agent'  -- couples need to see their agent's name and phone
    or (select private.is_staff())
    or private.shares_booking_with(id)
  );

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));
-- Inserts come from the auth trigger; deletes cascade from auth.users.

-- ---------------------------------------------------------------- vendors
create policy "vendors: public reads verified" on public.vendors
  for select to anon, authenticated
  using (
    verification_status = 'verified'
    or owner_id = (select auth.uid())
    or (select private.is_staff())
  );

create policy "vendors: vendor creates own" on public.vendors
  for insert to authenticated
  with check (
    (owner_id = (select auth.uid()) and (select private.user_role()) = 'vendor')
    or (select private.is_admin())
  );

create policy "vendors: owner or admin updates" on public.vendors
  for update to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_admin()))
  with check (owner_id = (select auth.uid()) or (select private.is_admin()));

create policy "vendors: admin deletes" on public.vendors
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------- listings
create policy "listings: public reads live" on public.listings
  for select to anon, authenticated
  using (
    (is_active and private.vendor_is_public(vendor_id))
    or private.owns_vendor(vendor_id)
    or (select private.is_staff())
  );

create policy "listings: owner or admin inserts" on public.listings
  for insert to authenticated
  with check (private.owns_vendor(vendor_id) or (select private.is_admin()));

create policy "listings: owner or admin updates" on public.listings
  for update to authenticated
  using (private.owns_vendor(vendor_id) or (select private.is_admin()))
  with check (private.owns_vendor(vendor_id) or (select private.is_admin()));

create policy "listings: owner or admin deletes" on public.listings
  for delete to authenticated
  using (private.owns_vendor(vendor_id) or (select private.is_admin()));

-- ---------------------------------------------------------------- listing_media
create policy "listing_media: read with listing" on public.listing_media
  for select to anon, authenticated
  using (private.can_see_listing(listing_id));

create policy "listing_media: owner or admin writes" on public.listing_media
  for all to authenticated
  using (private.can_manage_listing(listing_id))
  with check (private.can_manage_listing(listing_id));

-- ---------------------------------------------------------------- gigs
create policy "gigs: read with listing" on public.gigs
  for select to anon, authenticated
  using ((is_active or private.can_manage_listing(listing_id)) and private.can_see_listing(listing_id));

create policy "gigs: owner or admin writes" on public.gigs
  for all to authenticated
  using (private.can_manage_listing(listing_id))
  with check (private.can_manage_listing(listing_id));

-- ---------------------------------------------------------------- availability
create policy "availability: read with listing" on public.availability
  for select to anon, authenticated
  using (private.can_see_listing(listing_id));

-- Vendors open/block dates; they can never write or remove a `booked` row.
create policy "availability: owner inserts" on public.availability
  for insert to authenticated
  with check (private.can_manage_listing(listing_id) and status <> 'booked');

create policy "availability: owner updates" on public.availability
  for update to authenticated
  using (private.can_manage_listing(listing_id) and status <> 'booked')
  with check (private.can_manage_listing(listing_id) and status <> 'booked');

create policy "availability: owner deletes" on public.availability
  for delete to authenticated
  using (private.can_manage_listing(listing_id) and status <> 'booked');

-- ---------------------------------------------------------------- packages
create policy "packages: public reads published" on public.packages
  for select to anon, authenticated
  using (is_published or (select private.is_staff()));

create policy "packages: staff writes" on public.packages
  for all to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "package_items: read with package" on public.package_items
  for select to anon, authenticated
  using (
    (select private.is_staff())
    or exists (select 1 from public.packages p where p.id = package_id and p.is_published)
  );

create policy "package_items: staff writes" on public.package_items
  for all to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- ---------------------------------------------------------------- weddings
-- Vendors don't read weddings (that would expose the couple's budget); bookings carry the date.
create policy "weddings: couple, agent, admin read" on public.weddings
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or assigned_agent_id = (select auth.uid())
    or (select private.is_admin())
    or (assigned_agent_id is null and (select private.user_role()) = 'agent')  -- so agents can claim
  );

create policy "weddings: customers create" on public.weddings
  for insert to authenticated
  with check (
    (customer_id = (select auth.uid()) and (select private.user_role()) = 'customer')
    or (select private.is_admin())
  );

create policy "weddings: couple, agent, admin update" on public.weddings
  for update to authenticated
  using (
    customer_id = (select auth.uid())
    or assigned_agent_id = (select auth.uid())
    or (select private.is_admin())
  )
  with check (
    customer_id = (select auth.uid())
    or assigned_agent_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy "weddings: admin deletes" on public.weddings
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------- bookings (read only; writes via functions)
create policy "bookings: parties read" on public.bookings
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or private.owns_vendor(vendor_id)
    or private.is_wedding_agent(wedding_id)
    or (select private.is_admin())
  );

-- ---------------------------------------------------------------- payments (read only; writes via record_payment)
create policy "payments: parties read" on public.payments
  for select to authenticated
  using (private.can_access_booking(booking_id));

-- ---------------------------------------------------------------- tasks
create policy "tasks: wedding team" on public.tasks
  for all to authenticated
  using (private.can_access_wedding(wedding_id))
  with check (private.can_access_wedding(wedding_id));

-- ---------------------------------------------------------------- timeline_items
create policy "timeline: wedding team and booked vendors read" on public.timeline_items
  for select to authenticated
  using (private.can_access_wedding(wedding_id) or private.vendor_in_wedding(wedding_id));

create policy "timeline: wedding team writes" on public.timeline_items
  for insert to authenticated
  with check (private.can_access_wedding(wedding_id));

create policy "timeline: wedding team updates" on public.timeline_items
  for update to authenticated
  using (private.can_access_wedding(wedding_id))
  with check (private.can_access_wedding(wedding_id));

create policy "timeline: wedding team deletes" on public.timeline_items
  for delete to authenticated
  using (private.can_access_wedding(wedding_id));

-- ---------------------------------------------------------------- messages
create policy "messages: thread members read" on public.messages
  for select to authenticated
  using (
    case when booking_id is null then private.can_access_wedding(wedding_id)
         else private.can_access_booking(booking_id) end
  );

create policy "messages: thread members send as themselves" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and case when booking_id is null then private.can_access_wedding(wedding_id)
             else private.can_access_booking(booking_id) end
  );

create policy "messages: admin deletes" on public.messages
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------- reviews
create policy "reviews: public read" on public.reviews
  for select to anon, authenticated
  using (true);

create policy "reviews: customer writes own" on public.reviews
  for insert to authenticated
  with check (reviewer_id = (select auth.uid()));  -- trigger checks the booking is completed and theirs

create policy "reviews: customer edits own" on public.reviews
  for update to authenticated
  using (reviewer_id = (select auth.uid()))
  with check (reviewer_id = (select auth.uid()));

create policy "reviews: admin deletes" on public.reviews
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------- portfolio_edits
create policy "portfolio_edits: vendor, editor, admin read" on public.portfolio_edits
  for select to authenticated
  using (
    private.owns_vendor(vendor_id)
    or editor_id = (select auth.uid())
    or (select private.is_admin())
  );

create policy "portfolio_edits: staff propose" on public.portfolio_edits
  for insert to authenticated
  with check ((select private.is_staff()));

-- The vendor approves/rejects; an admin may reject (trigger blocks admin approval).
create policy "portfolio_edits: vendor reviews" on public.portfolio_edits
  for update to authenticated
  using (status = 'pending' and (private.owns_vendor(vendor_id) or (select private.is_admin())))
  with check (status in ('approved', 'rejected'));

-- =====================================================================================
-- Function privileges
-- =====================================================================================
revoke execute on function public.request_booking(uuid, uuid, uuid)                       from public, anon;
revoke execute on function public.assign_agent(uuid, uuid)                                from public, anon;
revoke execute on function public.respond_to_booking(uuid, boolean, text)                 from public, anon;
revoke execute on function public.swap_booking(uuid, uuid, uuid, numeric)                 from public, anon;
revoke execute on function public.cancel_booking(uuid, text)                              from public, anon;
revoke execute on function public.complete_booking(uuid)                                  from public, anon;
revoke execute on function public.record_payment(uuid, public.payment_kind, numeric, text, text) from public, anon;
revoke execute on function public.expire_stale_bookings()                                 from public, anon, authenticated;

grant execute on function public.request_booking(uuid, uuid, uuid)                        to authenticated;
grant execute on function public.assign_agent(uuid, uuid)                                 to authenticated;
grant execute on function public.respond_to_booking(uuid, boolean, text)                  to authenticated;
grant execute on function public.swap_booking(uuid, uuid, uuid, numeric)                  to authenticated;
grant execute on function public.cancel_booking(uuid, text)                               to authenticated;
grant execute on function public.complete_booking(uuid)                                   to authenticated;
grant execute on function public.record_payment(uuid, public.payment_kind, numeric, text, text) to authenticated, service_role;
grant execute on function public.expire_stale_bookings()                                  to service_role;
grant execute on function public.listing_calendar(uuid, date, date)                       to anon, authenticated;
grant execute on function public.listing_ids_available_on(date)                           to anon, authenticated;

-- Internal helpers are not exposed through the API (private schema), but lock down the
-- ones that write data so they can only run inside the functions above.
revoke execute on function private.create_booking_row(public.weddings, uuid, uuid, numeric, uuid, uuid) from public, anon, authenticated;
revoke execute on function private.release_booking(uuid, public.booking_status, text)                   from public, anon, authenticated;
revoke execute on function private.handle_new_user()                                                    from public, anon, authenticated;
