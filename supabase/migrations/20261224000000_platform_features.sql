-- Everything the web app needs to run the marketplace end to end:
--   * quantity pricing (halls are priced per guest, cakes per kilo)
--   * vendor taglines and category facts, listing price units
--   * booking a whole package in one go
--   * in-app notifications
--   * admin helpers: list users with their email, settle commissions
--   * public vendor reviews with the reviewer's first name only

-- =====================================================================================
-- Columns
-- =====================================================================================
alter table public.vendors
  add column tagline    text check (tagline is null or length(tagline) <= 160),
  add column attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object');
comment on column public.vendors.attributes is 'Category facts shown on the portfolio, e.g. {"rooms": 24, "parking": "60 cars"}.';

create type public.pricing_model as enum ('flat', 'per_guest', 'per_unit');

alter table public.listings
  add column pricing    public.pricing_model not null default 'flat',
  add column price_unit text check (price_unit is null or length(price_unit) between 2 and 40);
comment on column public.listings.pricing is
  'flat: one price per booking. per_guest: price x the wedding''s guests. per_unit: price x a quantity the couple picks (kilos, cards).';

alter table public.bookings
  add column quantity   integer not null default 1 check (quantity > 0),
  add column unit_price numeric(12,2) check (unit_price >= 0);

-- =====================================================================================
-- Booking functions, now with a quantity
-- =====================================================================================
drop function public.request_booking(uuid, uuid, uuid);
drop function public.swap_booking(uuid, uuid, uuid, numeric);
drop function private.create_booking_row(public.weddings, uuid, uuid, numeric, uuid, uuid);

create function private.create_booking_row(
  p_wedding      public.weddings,
  p_listing_id   uuid,
  p_gig_id       uuid,
  p_price        numeric,   -- agreed total; null = work it out from the listing or gig
  p_quantity     integer,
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
  v_unit         numeric(12,2);
  v_quantity     integer;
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

  v_unit := coalesce(v_gig.price, v_listing.base_price);

  if v_listing.pricing = 'per_guest' then
    v_quantity := coalesce(p_quantity, p_wedding.guest_count);
    if v_quantity is null then
      raise exception 'guest_count_required' using errcode = 'PT400';
    end if;
    if v_listing.capacity is not null and v_quantity > v_listing.capacity then
      raise exception 'over_capacity' using errcode = 'PT409';
    end if;
  elsif v_listing.pricing = 'per_unit' then
    v_quantity := p_quantity;
    if v_quantity is null then
      raise exception 'quantity_required' using errcode = 'PT400';
    end if;
  else
    v_quantity := 1;
  end if;
  if v_quantity < 1 then
    raise exception 'quantity_required' using errcode = 'PT400';
  end if;

  v_price := coalesce(p_price, v_unit * v_quantity);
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
      wedding_id, listing_id, gig_id, vendor_id, customer_id, event_date, status, quantity, unit_price,
      price, advance_amount, currency, respond_by, replaces_booking_id, created_by
    )
    values (
      p_wedding.id, p_listing_id, p_gig_id, v_vendor.id, p_wedding.customer_id, p_wedding.wedding_date, v_status,
      v_quantity, v_unit,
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

-- Internal: the wedding, if the caller may add bookings to it.
create function private.bookable_wedding(p_wedding_id uuid)
returns public.weddings
language plpgsql
stable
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
  return v_wedding;
end;
$$;

create function public.request_booking(
  p_wedding_id uuid,
  p_listing_id uuid,
  p_gig_id     uuid default null,
  p_quantity   integer default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wedding public.weddings := private.bookable_wedding(p_wedding_id);
begin
  return private.create_booking_row(v_wedding, p_listing_id, p_gig_id, null, p_quantity, null, auth.uid());
end;
$$;

create function public.swap_booking(
  p_booking_id uuid,
  p_listing_id uuid,
  p_gig_id     uuid default null,
  p_price      numeric default null,
  p_quantity   integer default null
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

  return private.create_booking_row(
    v_wedding, p_listing_id, p_gig_id, p_price, coalesce(p_quantity, v_old.quantity), v_old.id, v_uid);
end;
$$;

-- Requests every vendor in a package. Anything already taken that day, and every
-- "any verified photographer" placeholder, becomes a task on the wedding instead, so one
-- busy vendor does not sink the whole package.
create function public.request_package(p_wedding_id uuid, p_package_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wedding   public.weddings := private.bookable_wedding(p_wedding_id);
  v_package   public.packages;
  v_item      record;
  v_requested integer := 0;
  v_tasks     integer := 0;
begin
  select * into v_package from public.packages where id = p_package_id and is_published;
  if not found then
    raise exception 'package_not_found' using errcode = 'PT404';
  end if;

  update public.weddings set package_id = p_package_id where id = p_wedding_id;

  for v_item in
    select i.*, l.title as listing_title, v.business_name
    from public.package_items i
    left join public.listings l on l.id = i.listing_id
    left join public.vendors v on v.id = l.vendor_id
    where i.package_id = p_package_id
    order by i.sort_order
  loop
    if v_item.listing_id is null then
      insert into public.tasks (wedding_id, title, description, created_by)
      values (p_wedding_id, coalesce(v_item.notes, 'Choose a vendor for this part of the package'),
              format('Part of the %s package.', v_package.title), auth.uid());
      v_tasks := v_tasks + 1;
      continue;
    end if;
    begin
      perform private.create_booking_row(
        v_wedding, v_item.listing_id, v_item.gig_id, v_item.price,
        case when v_item.quantity > 1 then v_item.quantity end, null, auth.uid());
      v_requested := v_requested + 1;
    exception
      when unique_violation or sqlstate 'PT400' or sqlstate 'PT404' or sqlstate 'PT409' then
        insert into public.tasks (wedding_id, title, description, created_by)
        values (p_wedding_id, format('Find a replacement for %s', coalesce(v_item.business_name, 'a package vendor')),
                format('%s from the %s package could not be requested for this date (%s).',
                       coalesce(v_item.listing_title, 'A listing'), v_package.title, replace(sqlerrm, '_', ' ')),
                auth.uid());
        v_tasks := v_tasks + 1;
    end;
  end loop;

  return jsonb_build_object('requested', v_requested, 'tasks', v_tasks);
end;
$$;

-- Admin marks the platform's commission as collected.
create function public.settle_commission(p_payment_id uuid)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  update public.payments
     set status = 'succeeded', paid_at = now(), recorded_by = auth.uid()
   where id = p_payment_id and kind = 'commission' and status = 'pending'
  returning * into v_payment;
  if not found then
    raise exception 'commission_not_pending' using errcode = 'PT409';
  end if;
  return v_payment;
end;
$$;

-- =====================================================================================
-- Admin and public read helpers
-- =====================================================================================
create function public.admin_list_users(p_q text default null, p_role public.user_role default null)
returns table (id uuid, email text, role public.user_role, full_name text, phone text, area text,
               created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  return query
  select p.id, u.email::text, p.role, p.full_name, p.phone, p.area, p.created_at, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where (p_role is null or p.role = p_role)
    and (p_q is null or strpos(lower(coalesce(p.full_name, '') || ' ' || coalesce(u.email, '')), lower(p_q)) > 0)
  order by p.created_at desc;
end;
$$;

-- Reviews as the public sees them: first name only.
create function public.vendor_reviews(p_vendor_id uuid)
returns table (id uuid, rating smallint, comment text, created_at timestamptz, reviewer text, listing_title text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.rating, r.comment, r.created_at,
         coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'A couple'), l.title
  from public.reviews r
  join public.profiles p on p.id = r.reviewer_id
  join public.listings l on l.id = r.listing_id
  where r.vendor_id = p_vendor_id and private.vendor_is_public(p_vendor_id)
  order by r.created_at desc
$$;

-- An agent who leaves the role hands their open weddings back to the queue.
create function private.release_agent_weddings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'agent' and new.role <> 'agent' then
    update public.weddings set assigned_agent_id = null
    where assigned_agent_id = new.id and status in ('planning', 'booked');
  end if;
  return null;
end;
$$;
create trigger release_agent_weddings after update of role on public.profiles
  for each row execute function private.release_agent_weddings();

-- =====================================================================================
-- Notifications
-- =====================================================================================
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null,
  body        text,
  href        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "notifications: read own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: mark own read" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Rows come only from the triggers below; people can change read_at and nothing else.
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

create function private.notify(p_user_id uuid, p_title text, p_body text, p_href text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, href)
  select p_user_id, p_title, p_body, p_href
  where p_user_id is not null and p_user_id is distinct from auth.uid()
$$;

create function private.notify_admins(p_title text, p_body text, p_href text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body, href)
  select p.id, p_title, p_body, p_href from public.profiles p
  where p.role = 'admin' and p.id is distinct from auth.uid()
$$;

create function private.notify_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item  text;
  v_name  text;
  v_owner uuid;
  v_agent uuid;
  v_day   text := to_char(new.event_date, 'FMDD Mon YYYY');
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;
  select l.title, v.business_name, v.owner_id into v_item, v_name, v_owner
  from public.listings l join public.vendors v on v.id = l.vendor_id where l.id = new.listing_id;
  select w.assigned_agent_id into v_agent from public.weddings w where w.id = new.wedding_id;

  case new.status
    when 'pending_vendor' then
      perform private.notify(v_owner, format('New request for %s', v_item), format('%s. Answer within 24 hours.', v_day), '/studio/bookings');
    when 'accepted' then
      perform private.notify(new.customer_id, format('%s accepted', v_name), format('%s is locked for %s. The advance is due.', v_item, v_day), '/plan');
      perform private.notify(v_agent, format('%s accepted', v_name), format('%s on %s. Collect the advance.', v_item, v_day), '/admin/bookings/' || new.id);
    when 'declined', 'expired' then
      perform private.notify(new.customer_id, format('%s cannot do %s', v_name, v_day), 'Your agent is finding a backup.', '/plan');
      perform private.notify(v_agent, format('Backup needed for %s', v_item), coalesce(new.status_reason, v_day), '/admin/bookings/' || new.id);
    when 'confirmed' then
      perform private.notify(new.customer_id, format('%s is confirmed', v_name), format('Advance received for %s.', v_item), '/plan');
      perform private.notify(v_owner, format('%s is confirmed', v_item), format('The advance for %s has been paid.', v_day), '/studio/bookings');
    when 'completed' then
      perform private.notify(new.customer_id, format('How was %s?', v_name), 'Leave a review to help the next couple.', '/plan');
    when 'cancelled' then
      if tg_op = 'UPDATE' and old.status <> 'requested' then
        perform private.notify(v_owner, format('%s on %s was cancelled', v_item, v_day), new.status_reason, '/studio/bookings');
      end if;
      perform private.notify(new.customer_id, format('%s was cancelled', v_name), new.status_reason, '/plan');
    else null;
  end case;
  return null;
end;
$$;
create trigger notify_booking after insert or update of status on public.bookings
  for each row execute function private.notify_booking();

create function private.notify_wedding()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := coalesce(new.title, 'A wedding') || ' on ' || to_char(new.wedding_date, 'FMDD Mon YYYY');
begin
  if tg_op = 'INSERT' then
    perform private.notify_admins('New wedding plan', v_title || ' needs an agent.', '/admin/weddings/' || new.id);
  elsif new.assigned_agent_id is distinct from old.assigned_agent_id and new.assigned_agent_id is not null then
    perform private.notify(new.assigned_agent_id, 'You have a new wedding', v_title, '/admin/weddings/' || new.id);
    perform private.notify(new.customer_id, 'Your agent is ready',
      (select coalesce(p.full_name, 'Your agent') from public.profiles p where p.id = new.assigned_agent_id)
        || ' will confirm every vendor for you.', '/plan');
  end if;
  return null;
end;
$$;
create trigger notify_wedding after insert or update of assigned_agent_id on public.weddings
  for each row execute function private.notify_wedding();

create function private.notify_vendor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status = 'pending' then
      perform private.notify_admins('Vendor to verify', new.business_name, '/admin/vendors/' || new.id);
    end if;
  elsif new.verification_status is distinct from old.verification_status then
    perform private.notify(new.owner_id,
      case new.verification_status
        when 'verified' then new.business_name || ' is live'
        when 'rejected' then new.business_name || ' needs changes'
        when 'suspended' then new.business_name || ' is paused'
        else new.business_name || ' is being checked' end,
      new.verification_notes, '/studio');
  end if;
  return null;
end;
$$;
create trigger notify_vendor after insert or update of verification_status on public.vendors
  for each row execute function private.notify_vendor();

create function private.notify_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wedding public.weddings;
  v_owner   uuid;
  v_from    text;
begin
  select * into v_wedding from public.weddings where id = new.wedding_id;
  select coalesce(p.full_name, 'Someone') into v_from from public.profiles p where p.id = new.sender_id;
  if new.booking_id is not null then
    select v.owner_id into v_owner from public.bookings b join public.vendors v on v.id = b.vendor_id where b.id = new.booking_id;
    if v_owner is distinct from new.sender_id then
      perform private.notify(v_owner, 'Message from ' || v_from, left(new.body, 140), '/studio/bookings');
    end if;
  end if;
  if v_wedding.customer_id is distinct from new.sender_id then
    perform private.notify(v_wedding.customer_id, 'Message from ' || v_from, left(new.body, 140), '/plan');
  end if;
  if v_wedding.assigned_agent_id is distinct from new.sender_id then
    perform private.notify(v_wedding.assigned_agent_id, 'Message from ' || v_from, left(new.body, 140), '/admin/weddings/' || new.wedding_id);
  end if;
  return null;
end;
$$;
create trigger notify_message after insert on public.messages
  for each row execute function private.notify_message();

create function private.notify_portfolio_edit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' then
    perform private.notify((select v.owner_id from public.vendors v where v.id = new.vendor_id),
      'A change to your page needs your approval', new.note, '/studio');
  end if;
  return null;
end;
$$;
create trigger notify_portfolio_edit after insert on public.portfolio_edits
  for each row execute function private.notify_portfolio_edit();

-- =====================================================================================
-- Portfolio edits: the new columns can be proposed, approved and logged too
-- =====================================================================================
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
        tagline             = coalesce(c ->> 'tagline', tagline),
        description         = coalesce(c ->> 'description', description),
        phone               = coalesce(c ->> 'phone', phone),
        email               = coalesce(c ->> 'email', email),
        website             = coalesce(c ->> 'website', website),
        cover_image_url     = coalesce(c ->> 'cover_image_url', cover_image_url),
        cancellation_policy = coalesce(c ->> 'cancellation_policy', cancellation_policy),
        attributes          = coalesce(c -> 'attributes', attributes)
      where id = new.vendor_id;

    elsif new.target = 'listing' then
      update public.listings set
        title       = coalesce(c ->> 'title', title),
        kind        = coalesce(c ->> 'kind', kind),
        description = coalesce(c ->> 'description', description),
        capacity    = coalesce((c ->> 'capacity')::integer, capacity),
        base_price  = coalesce((c ->> 'base_price')::numeric, base_price),
        price_unit  = coalesce(c ->> 'price_unit', price_unit),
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
    v_keys := array['business_name', 'tagline', 'description', 'phone', 'email', 'website', 'cover_image_url', 'cancellation_policy', 'attributes'];
  else
    v_keys := array['title', 'kind', 'description', 'capacity', 'base_price', 'pricing', 'price_unit', 'attributes', 'is_active'];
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
-- Function privileges
-- =====================================================================================
revoke execute on function public.request_booking(uuid, uuid, uuid, integer)              from public, anon;
revoke execute on function public.swap_booking(uuid, uuid, uuid, numeric, integer)        from public, anon;
revoke execute on function public.request_package(uuid, uuid)                             from public, anon;
revoke execute on function public.settle_commission(uuid)                                 from public, anon;
revoke execute on function public.admin_list_users(text, public.user_role)                from public, anon;
grant execute on function public.request_booking(uuid, uuid, uuid, integer)               to authenticated;
grant execute on function public.swap_booking(uuid, uuid, uuid, numeric, integer)         to authenticated;
grant execute on function public.request_package(uuid, uuid)                              to authenticated;
grant execute on function public.settle_commission(uuid)                                  to authenticated;
grant execute on function public.admin_list_users(text, public.user_role)                 to authenticated;
grant execute on function public.vendor_reviews(uuid)                                     to anon, authenticated;

revoke execute on function private.create_booking_row(public.weddings, uuid, uuid, numeric, integer, uuid, uuid) from public, anon, authenticated;
revoke execute on function private.bookable_wedding(uuid)                  from public, anon, authenticated;
revoke execute on function private.notify(uuid, text, text, text)          from public, anon, authenticated;
revoke execute on function private.notify_admins(text, text, text)         from public, anon, authenticated;
revoke execute on function private.release_agent_weddings()                from public, anon, authenticated;
revoke execute on function private.notify_booking()                        from public, anon, authenticated;
revoke execute on function private.notify_wedding()                        from public, anon, authenticated;
revoke execute on function private.notify_vendor()                         from public, anon, authenticated;
revoke execute on function private.notify_message()                        from public, anon, authenticated;
revoke execute on function private.notify_portfolio_edit()                 from public, anon, authenticated;
