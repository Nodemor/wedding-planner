-- Featured vendors, cancellation policies, managed portfolios, and the category gate.
--
-- From the project plan:
--   * "Featured listings: vendors pay to appear at the top of search and category pages."
--     Admin only, for a paid period (featured_until).
--   * "Clear written cancellation policy per vendor, shown before payment."
--     Required before a vendor can be verified; each booking keeps a copy of the policy it was made under.
--   * "Managed by the platform: an admin or agent builds and edits the portfolio for them."
--     Admin turns it on per vendor. Agents may only propose edits to managed portfolios;
--     the vendor still approves every change.
--   * "Launch with the categories every Sri Lankan wedding needs, then add the rest."
--     public.vendor_categories says which categories are open. Vendors in closed categories
--     can be prepared by an admin but stay hidden from the public.

-- =====================================================================================
-- Category gate
-- =====================================================================================
create table public.vendor_categories (
  category      public.vendor_category primary key,
  launch_phase  smallint not null check (launch_phase between 1 and 9),
  is_open       boolean not null default false,
  opened_at     timestamptz,
  updated_at    timestamptz not null default now(),
  check (is_open = (opened_at is not null))
);
comment on table public.vendor_categories is 'Which vendor categories are open. Closed ones are hidden and vendors cannot sign up in them.';

insert into public.vendor_categories (category, launch_phase, is_open, opened_at) values
  ('venue_hotel',       1, true,  now()),
  ('photography_video', 1, true,  now()),
  ('planner_decor',     1, true,  now()),
  ('wedding_car',       1, true,  now()),
  ('cake_food',         1, true,  now()),
  ('astrologer',        1, true,  now()),
  ('dance_music',       1, true,  now()),
  ('bridal_wear',       2, false, null),
  ('invitations',       2, false, null),
  ('other_services',    2, false, null);

create trigger set_updated_at before update on public.vendor_categories
  for each row execute function private.set_updated_at();

-- Keep opened_at in step with is_open.
create function private.stamp_category_opened()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_open and not old.is_open then
    new.opened_at := now();
  elsif not new.is_open then
    new.opened_at := null;
  end if;
  return new;
end;
$$;
create trigger stamp_category_opened before update on public.vendor_categories
  for each row execute function private.stamp_category_opened();

create function private.category_is_open(p_category public.vendor_category)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select c.is_open from public.vendor_categories c where c.category = p_category), false)
$$;

alter table public.vendor_categories enable row level security;

create policy "vendor_categories: everyone reads" on public.vendor_categories
  for select to anon, authenticated
  using (true);

create policy "vendor_categories: admin opens and closes" on public.vendor_categories
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
-- No insert or delete: one row per enum value, added by migrations.

-- =====================================================================================
-- New vendor columns
-- =====================================================================================
alter table public.vendors
  add column cancellation_policy  text check (cancellation_policy is null or length(cancellation_policy) between 20 and 2000),
  add column featured_until       timestamptz,
  add column portfolio_managed    boolean not null default false,
  add column portfolio_manager_id uuid references public.profiles (id) on delete set null;

comment on column public.vendors.cancellation_policy  is 'Shown to couples before they pay. Required before verification.';
comment on column public.vendors.featured_until       is 'Paid placement: listed first until this time. Admin only.';
comment on column public.vendors.portfolio_managed    is 'The platform team builds and edits this portfolio (a paid service). Admin only.';
comment on column public.vendors.portfolio_manager_id is 'The agent or admin who looks after a managed portfolio. Null means any agent.';

create index vendors_featured_idx on public.vendors (featured_until desc) where featured_until is not null;

-- Each booking keeps the policy it was made under, so refunds follow what the couple was shown.
alter table public.bookings add column cancellation_policy text;
comment on column public.bookings.cancellation_policy is 'Copy of the vendor''s cancellation policy when the booking was created.';

-- =====================================================================================
-- Triggers
-- =====================================================================================

-- vendors: admin-only fields, the category gate, and the policy-before-verification rule.
create or replace function private.guard_vendor()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_client boolean := current_user in ('authenticated', 'anon');
begin
  -- Checked only when the manager changes, so a vendor whose manager later leaves the team
  -- can still edit their own page.
  if new.portfolio_manager_id is not null
     and (tg_op = 'INSERT' or new.portfolio_manager_id is distinct from old.portfolio_manager_id)
     and not exists (
       select 1 from public.profiles p where p.id = new.portfolio_manager_id and p.role in ('agent', 'admin')
     ) then
    raise exception 'portfolio_manager_must_be_staff' using errcode = 'PT400';
  end if;
  if not new.portfolio_managed then
    new.portfolio_manager_id := null;
  end if;

  -- Vendors writing their own row: closed categories and admin-only fields.
  if v_client and not private.is_admin() then
    if (tg_op = 'INSERT' or new.category is distinct from old.category)
       and not private.category_is_open(new.category) then
      raise exception 'category_not_open' using errcode = 'PT409';
    end if;

    if tg_op = 'INSERT' then
      new.verification_status  := 'pending';
      new.verification_notes   := null;
      new.verified_by          := null;
      new.verified_at          := null;
      new.rating_avg           := 0;
      new.rating_count         := 0;
      new.commission_percent   := 10;
      new.featured_until       := null;
      new.portfolio_managed    := false;
      new.portfolio_manager_id := null;
    elsif new.owner_id             is distinct from old.owner_id
       or new.verification_status  is distinct from old.verification_status
       or new.verification_notes   is distinct from old.verification_notes
       or new.verified_by          is distinct from old.verified_by
       or new.verified_at          is distinct from old.verified_at
       or new.rating_avg           is distinct from old.rating_avg
       or new.rating_count         is distinct from old.rating_count
       or new.commission_percent   is distinct from old.commission_percent
       or new.featured_until       is distinct from old.featured_until
       or new.portfolio_managed    is distinct from old.portfolio_managed
       or new.portfolio_manager_id is distinct from old.portfolio_manager_id then
      raise exception 'admin_only_vendor_fields' using errcode = 'PT403';
    end if;
  end if;

  -- Everyone writing through the API, admins included: a vendor can't become verified without
  -- a cancellation policy, or remove it while verified. Checked on the final values, after the
  -- resets above. (Vendors verified before this migration keep working until someone edits
  -- their policy.)
  if v_client
     and new.verification_status = 'verified'
     and (new.cancellation_policy is null or btrim(new.cancellation_policy) = '')
     and (tg_op = 'INSERT'
          or old.verification_status is distinct from 'verified'
          or old.cancellation_policy is not null) then
    raise exception 'cancellation_policy_required' using errcode = 'PT409';
  end if;

  return new;
end;
$$;

-- bookings: every new booking (including swaps) must be for a vendor in an open category, and
-- keeps a copy of the vendor's cancellation policy so refunds follow what the couple was shown.
create function private.prepare_new_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vendor public.vendors;
begin
  select * into v_vendor from public.vendors v where v.id = new.vendor_id;
  if not private.category_is_open(v_vendor.category) then
    raise exception 'category_not_open' using errcode = 'PT409';
  end if;
  new.cancellation_policy := v_vendor.cancellation_policy;
  return new;
end;
$$;
create trigger prepare_new_booking before insert on public.bookings
  for each row execute function private.prepare_new_booking();

-- portfolio_edits: the cancellation policy can now be proposed and approved like other fields.
create or replace function private.apply_portfolio_edit()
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
        business_name       = coalesce(c ->> 'business_name', business_name),
        description         = coalesce(c ->> 'description', description),
        phone               = coalesce(c ->> 'phone', phone),
        email               = coalesce(c ->> 'email', email),
        website             = coalesce(c ->> 'website', website),
        cover_image_url     = coalesce(c ->> 'cover_image_url', cover_image_url),
        cancellation_policy = coalesce(c ->> 'cancellation_policy', cancellation_policy)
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

-- vendors/listings: direct edits to the cancellation policy are logged too.
create or replace function private.log_portfolio_change()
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
    v_keys := array['business_name', 'description', 'phone', 'email', 'website', 'cover_image_url', 'cancellation_policy'];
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

-- =====================================================================================
-- Visibility: verified AND in an open category
-- =====================================================================================
create or replace function private.vendor_is_public(p_vendor_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.vendors v
    join public.vendor_categories c on c.category = v.category
    where v.id = p_vendor_id and v.verification_status = 'verified' and c.is_open
  )
$$;

create or replace function private.can_see_listing(p_listing_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.listings l
    join public.vendors v on v.id = l.vendor_id
    join public.vendor_categories c on c.category = v.category
    where l.id = p_listing_id
      and (
        (l.is_active and v.verification_status = 'verified' and c.is_open)
        or v.owner_id = (select auth.uid())
        or (select private.is_staff())
      )
  )
$$;

create or replace function public.listing_ids_available_on(p_date date)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id
  from public.listings l
  join public.vendors v on v.id = l.vendor_id
  join public.vendor_categories c on c.category = v.category
  where l.is_active
    and v.verification_status = 'verified'
    and c.is_open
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

drop policy "vendors: public reads verified" on public.vendors;
create policy "vendors: public reads verified in open categories" on public.vendors
  for select to anon, authenticated
  using (
    (verification_status = 'verified' and private.category_is_open(category))
    or owner_id = (select auth.uid())
    or (select private.is_staff())
  );

-- =====================================================================================
-- Managed portfolios: who may propose edits
-- =====================================================================================

-- An agent may propose edits only to managed portfolios assigned to them (or to any agent).
create function private.agent_manages_vendor(p_vendor_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select private.user_role()) = 'agent' and exists (
    select 1 from public.vendors v
    where v.id = p_vendor_id
      and v.portfolio_managed
      and (v.portfolio_manager_id is null or v.portfolio_manager_id = (select auth.uid()))
  )
$$;

drop policy "portfolio_edits: staff propose" on public.portfolio_edits;
create policy "portfolio_edits: admins, and agents on managed portfolios, propose" on public.portfolio_edits
  for insert to authenticated
  with check ((select private.is_admin()) or private.agent_manages_vendor(vendor_id));

-- =====================================================================================
-- Featured placement expiry (run by the API job with the service role, like expire_stale_bookings)
-- =====================================================================================
create function public.expire_featured_vendors()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.vendors set featured_until = null
  where featured_until is not null and featured_until <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.expire_featured_vendors() from public, anon, authenticated;
grant execute on function public.expire_featured_vendors() to service_role;

revoke execute on function private.prepare_new_booking()    from public, anon, authenticated;
revoke execute on function private.stamp_category_opened()  from public, anon, authenticated;
