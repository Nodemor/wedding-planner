-- Payments, messages and account safety:
--   * integration settings: keys the admin enters on the site, stored encrypted by the API
--   * payment orders: card payments through a gateway, and bank transfers with a slip to check
--   * deliveries: every notification also goes out by email or WhatsApp, if the person wants that
--   * two-step sign-in, password resets, "sign out everywhere", and a log of sensitive actions
--   * a daily counter for the site assistant

-- ================================================================ settings
create table public.integration_settings (
  key         text primary key,
  -- Encrypted by the API. The database never sees the key that opens it.
  value       text not null,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
alter table public.integration_settings enable row level security;
revoke all on public.integration_settings from anon, authenticated;

-- ================================================================ payment orders
create type public.payment_provider as enum ('payhere', 'test', 'bank_transfer');
create type public.payment_order_status as enum ('pending', 'paid', 'failed', 'cancelled', 'review');

create table public.payment_orders (
  id                   uuid primary key default gen_random_uuid(),
  booking_id           uuid not null references public.bookings (id) on delete restrict,
  customer_id          uuid not null references public.profiles (id) on delete cascade,
  provider             public.payment_provider not null,
  kind                 public.payment_kind not null check (kind in ('advance', 'balance')),
  amount               numeric(12,2) not null check (amount > 0),
  currency             char(3) not null default 'LKR',
  status               public.payment_order_status not null default 'pending',
  provider_payment_id  text,
  method               text,
  -- The couple's transfer reference, and the photo or PDF of the slip.
  reference            text,
  slip                 text,
  note                 text,
  payment_id           uuid references public.payments (id) on delete set null,
  created_at           timestamptz not null default now(),
  settled_at           timestamptz
);
comment on column public.payment_orders.status is
  'review: money may have arrived but could not be matched to the booking. A person has to look at it.';
create index payment_orders_booking_idx on public.payment_orders (booking_id, created_at desc);
create index payment_orders_open_idx on public.payment_orders (created_at) where status in ('pending', 'review');
create unique index payment_orders_one_transfer_idx on public.payment_orders (booking_id)
  where provider = 'bank_transfer' and status = 'pending';
alter table public.payment_orders enable row level security;
revoke insert, update, delete, truncate on public.payment_orders from anon, authenticated;
revoke all on public.payment_orders from anon;
create policy "payment orders: couple, agent, admin read" on public.payment_orders
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_wedding_agent((select b.wedding_id from public.bookings b where b.id = booking_id))
  );

-- What the couple owes next: the rest of the advance, then the rest of the price.
create function private.amount_due(p_booking public.bookings, out kind public.payment_kind, out amount numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_paid numeric(12,2);
begin
  select coalesce(sum(case p.kind when 'refund' then -p.amount else p.amount end), 0) into v_paid
  from public.payments p
  where p.booking_id = p_booking.id and p.status = 'succeeded' and p.kind <> 'commission';
  if p_booking.status = 'accepted' then
    kind := 'advance';
    amount := greatest(p_booking.advance_amount - v_paid, 0);
  elsif p_booking.status in ('confirmed', 'completed') then
    kind := 'balance';
    amount := greatest(p_booking.price - v_paid, 0);
  else
    kind := 'advance';
    amount := 0;
  end if;
end;
$$;

create function public.start_payment_order(
  p_booking_id uuid,
  p_provider   public.payment_provider,
  p_reference  text default null,
  p_slip       text default null
)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_wedding public.weddings;
  v_order   public.payment_orders;
  v_kind    public.payment_kind;
  v_amount  numeric(12,2);
begin
  select * into v_booking from public.bookings where id = p_booking_id and customer_id = auth.uid() for update;
  if not found then
    raise exception 'booking_not_found' using errcode = 'PT404';
  end if;
  if v_booking.status not in ('accepted', 'confirmed', 'completed') then
    raise exception 'booking_not_accepted' using errcode = 'PT409';
  end if;
  if exists (select 1 from public.payment_orders o
             where o.booking_id = p_booking_id and o.provider = 'bank_transfer' and o.status = 'pending') then
    raise exception 'transfer_being_checked' using errcode = 'PT409';
  end if;
  select d.kind, d.amount into v_kind, v_amount from private.amount_due(v_booking) d;
  if v_amount <= 0 then
    raise exception 'nothing_to_pay' using errcode = 'PT409';
  end if;
  insert into public.payment_orders (booking_id, customer_id, provider, kind, amount, currency, reference, slip)
  values (p_booking_id, v_booking.customer_id, p_provider, v_kind, v_amount, v_booking.currency, p_reference, p_slip)
  returning * into v_order;

  if p_provider = 'bank_transfer' then
    select * into v_wedding from public.weddings where id = v_booking.wedding_id;
    if v_wedding.assigned_agent_id is null then
      perform private.notify_admins('Bank transfer to check', coalesce(v_wedding.title, 'A couple') || ' sent a slip.', '/admin/bookings/' || p_booking_id);
    else
      perform private.notify(v_wedding.assigned_agent_id, 'Bank transfer to check', coalesce(v_wedding.title, 'A couple') || ' sent a slip.', '/admin/bookings/' || p_booking_id);
    end if;
  end if;
  return v_order;
end;
$$;

-- The gateway says an order was paid. Safe to call again: the gateway repeats itself.
create function public.settle_payment_order(
  p_order_id            uuid,
  p_amount              numeric,
  p_currency            text,
  p_provider_payment_id text,
  p_method              text default 'card'
)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order   public.payment_orders;
  v_booking public.bookings;
  v_wedding public.weddings;
  v_payment public.payments;
  v_kind    public.payment_kind;
  v_due     numeric(12,2);
  v_problem text;
  v_href    text;
begin
  if not private.is_service_role() then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  -- Booking first, then order: the same lock order as start_payment_order.
  select b.* into v_booking from public.bookings b
    join public.payment_orders o on o.booking_id = b.id where o.id = p_order_id for update of b;
  if not found then
    raise exception 'order_not_found' using errcode = 'PT404';
  end if;
  select * into v_order from public.payment_orders where id = p_order_id for update;
  if v_order.status in ('paid', 'review') then
    return v_order;
  end if;

  v_href := '/admin/bookings/' || v_booking.id;
  select d.kind, d.amount into v_kind, v_due from private.amount_due(v_booking) d;
  if p_amount <> v_order.amount or p_currency <> v_order.currency then
    v_problem := 'The amount paid does not match the order.';
  elsif v_booking.status not in ('accepted', 'confirmed', 'completed') then
    v_problem := 'The booking was already closed when the money arrived.';
  elsif v_order.kind <> v_kind or v_order.amount > v_due then
    v_problem := 'This was already paid another way.';
  end if;

  if v_problem is null then
    v_payment := public.record_payment(v_booking.id, v_order.kind, v_order.amount, p_method, p_provider_payment_id);
    update public.payment_orders
      set status = 'paid', provider_payment_id = p_provider_payment_id, method = p_method, payment_id = v_payment.id, settled_at = now()
      where id = p_order_id returning * into v_order;
    select * into v_wedding from public.weddings where id = v_booking.wedding_id;
    perform private.notify(v_wedding.assigned_agent_id, 'Online payment received',
      format('%s paid LKR %s.', coalesce(v_wedding.title, 'A couple'), to_char(v_order.amount, 'FM999,999,999')), v_href);
  else
    update public.payment_orders
      set status = 'review', provider_payment_id = p_provider_payment_id, method = p_method, note = v_problem, settled_at = now()
      where id = p_order_id returning * into v_order;
    perform private.notify_admins('A payment needs a look', v_problem, '/admin/payments?show=check');
  end if;
  return v_order;
end;
$$;

-- The gateway says it was cancelled, declined or charged back.
create function public.fail_payment_order(p_order_id uuid, p_status public.payment_order_status, p_note text, p_provider_payment_id text default null)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders;
begin
  if not private.is_service_role() then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  if p_status not in ('failed', 'cancelled', 'review') then
    raise exception 'invalid_status' using errcode = 'PT400';
  end if;
  update public.payment_orders
    set status = p_status, note = left(p_note, 300), provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id)
    -- A paid order can only move on to review (a chargeback).
    where id = p_order_id and (status in ('pending', 'failed', 'cancelled') or (status = 'paid' and p_status = 'review'))
    returning * into v_order;
  if not found then
    select * into v_order from public.payment_orders where id = p_order_id;
  elsif p_status = 'review' then
    perform private.notify_admins('A payment needs a look', left(p_note, 300), '/admin/payments?show=check');
  end if;
  return v_order;
end;
$$;

-- The wedding's agent or an admin compares the slip with the bank account.
create function public.review_transfer(p_order_id uuid, p_received boolean, p_reason text default null)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order   public.payment_orders;
  v_booking public.bookings;
  v_payment public.payments;
begin
  select b.* into v_booking from public.bookings b
    join public.payment_orders o on o.booking_id = b.id where o.id = p_order_id for update of b;
  if not found or not (private.is_admin() or private.is_wedding_agent(v_booking.wedding_id)) then
    raise exception 'order_not_found' using errcode = 'PT404';
  end if;
  select * into v_order from public.payment_orders where id = p_order_id for update;
  if v_order.provider <> 'bank_transfer' or v_order.status <> 'pending' then
    raise exception 'transfer_already_checked' using errcode = 'PT409';
  end if;
  if p_received then
    -- The agent may have recorded the same money by hand already.
    if v_order.amount > (select d.amount from private.amount_due(v_booking) d) then
      raise exception 'already_paid' using errcode = 'PT409';
    end if;
    v_payment := public.record_payment(v_booking.id, v_order.kind, v_order.amount, 'bank_transfer',
      concat_ws(' ', nullif(v_order.reference, ''), '#' || left(v_order.id::text, 8)));
    update public.payment_orders set status = 'paid', payment_id = v_payment.id, settled_at = now()
      where id = p_order_id returning * into v_order;
    -- The booking tells the couple itself when the advance confirms it.
    if v_order.kind = 'balance' then
      perform private.notify(v_booking.customer_id, 'Your bank transfer arrived',
        format('LKR %s is recorded.', to_char(v_order.amount, 'FM999,999,999')), '/plan');
    end if;
  else
    update public.payment_orders set status = 'failed', note = left(p_reason, 300), settled_at = now()
      where id = p_order_id returning * into v_order;
    perform private.notify(v_booking.customer_id, 'We could not find your bank transfer',
      coalesce(nullif(p_reason, ''), 'Check the slip and send it again.'), '/plan');
  end if;
  return v_order;
end;
$$;

-- An admin has dealt with an order that needed a look (refunded it, or recorded it by hand).
create function public.close_payment_review(p_order_id uuid, p_note text)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders;
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = 'PT403';
  end if;
  update public.payment_orders set status = 'cancelled', note = left(coalesce(note || ' ', '') || p_note, 300)
    where id = p_order_id and status = 'review' returning * into v_order;
  if not found then
    raise exception 'transfer_already_checked' using errcode = 'PT409';
  end if;
  return v_order;
end;
$$;

-- ================================================================ messages by email and WhatsApp
alter table public.profiles
  add column notify_email    boolean not null default true,
  add column notify_whatsapp boolean not null default false;

create type public.delivery_channel as enum ('email', 'whatsapp');
create type public.delivery_status as enum ('queued', 'sending', 'sent', 'failed', 'skipped');
create table public.deliveries (
  id               uuid primary key default gen_random_uuid(),
  notification_id  uuid not null references public.notifications (id) on delete cascade,
  channel          public.delivery_channel not null,
  status           public.delivery_status not null default 'queued',
  attempts         int not null default 0,
  next_attempt_at  timestamptz not null default now(),
  error            text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz,
  unique (notification_id, channel)
);
create index deliveries_due_idx on public.deliveries (next_attempt_at) where status in ('queued', 'sending');
create index deliveries_recent_idx on public.deliveries (created_at desc);
alter table public.deliveries enable row level security;
revoke all on public.deliveries from anon, authenticated;

create function private.queue_deliveries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.deliveries (notification_id, channel)
  select new.id, c.channel
  from public.profiles p
  cross join lateral (values ('email'::public.delivery_channel, p.notify_email), ('whatsapp', p.notify_whatsapp and p.phone is not null)) c(channel, wanted)
  where p.id = new.user_id and c.wanted;
  return null;
end;
$$;
create trigger queue_deliveries after insert on public.notifications
  for each row execute function private.queue_deliveries();

-- Hands a batch to one worker. A row whose worker died is offered again after five minutes.
create function public.claim_deliveries(p_limit int)
returns table (id uuid, channel public.delivery_channel, attempts int, created_at timestamptz, title text, body text, href text,
               full_name text, phone text, email text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select d.id from public.deliveries d
    where d.status in ('queued', 'sending') and d.next_attempt_at <= now()
    order by d.next_attempt_at
    limit p_limit
    for update skip locked
  ), claimed as (
    update public.deliveries d
      set status = 'sending', attempts = d.attempts + 1, next_attempt_at = now() + interval '5 minutes'
      from due where d.id = due.id
      returning d.*
  )
  select c.id, c.channel, c.attempts, c.created_at, n.title, n.body, n.href, p.full_name, p.phone, u.email::text
  from claimed c
  join public.notifications n on n.id = c.notification_id
  join public.profiles p on p.id = n.user_id
  join auth.users u on u.id = p.id
$$;

-- ================================================================ account safety
create table public.account_security (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  -- Part of every session. Raising it signs the person out everywhere.
  session_version  int not null default 1,
  totp_secret      text,
  totp_enabled_at  timestamptz,
  -- The last code used, so nobody can use it a second time.
  totp_last_step   bigint,
  recovery_codes   text[] not null default '{}'
);
create table public.password_resets (
  token_hash  text primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index password_resets_user_idx on public.password_resets (user_id);
alter table public.account_security enable row level security;
alter table public.password_resets enable row level security;
-- Only the sign-in code touches these, as the database owner.
revoke all on public.account_security from anon, authenticated, service_role;
revoke all on public.password_resets from anon, authenticated, service_role;

create table public.audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor_id  uuid references public.profiles (id) on delete set null,
  action    text not null,
  detail    text,
  ip        text
);
create index audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
create policy "audit log: admin reads" on public.audit_log
  for select to authenticated using ((select private.is_admin()));

-- ================================================================ site assistant
create table public.assistant_usage (
  day        date primary key,
  questions  int not null default 0
);
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;

-- Old records nobody needs any more. The API calls this once a day.
create function public.purge_old_records()
returns int
language sql
security definer
set search_path = ''
as $$
  with a as (delete from public.audit_log where at < now() - interval '180 days' returning 1),
       d as (delete from public.deliveries where created_at < now() - interval '60 days' returning 1),
       r as (delete from public.password_resets where expires_at < now() returning 1),
       u as (delete from public.assistant_usage where day < current_date - 90 returning 1),
       -- Someone opened the card page and left. A late payment can still settle these.
       o as (update public.payment_orders set status = 'cancelled', note = 'Not finished'
             where status = 'pending' and provider <> 'bank_transfer' and created_at < now() - interval '1 day' returning 1)
  select ((select count(*) from a) + (select count(*) from d) + (select count(*) from r) + (select count(*) from u) + (select count(*) from o))::int
$$;

-- ================================================================ who may call what
revoke execute on function private.amount_due(public.bookings)                                                     from public, anon, authenticated;
revoke execute on function private.queue_deliveries()                                                              from public, anon, authenticated;
revoke execute on function public.start_payment_order(uuid, public.payment_provider, text, text)                   from public, anon;
revoke execute on function public.review_transfer(uuid, boolean, text)                                             from public, anon;
revoke execute on function public.close_payment_review(uuid, text)                                                 from public, anon;
revoke execute on function public.settle_payment_order(uuid, numeric, text, text, text)                            from public, anon, authenticated;
revoke execute on function public.fail_payment_order(uuid, public.payment_order_status, text, text)                from public, anon, authenticated;
revoke execute on function public.claim_deliveries(int)                                                            from public, anon, authenticated;
revoke execute on function public.purge_old_records()                                                              from public, anon, authenticated;
grant execute on function public.start_payment_order(uuid, public.payment_provider, text, text)                    to authenticated;
grant execute on function public.review_transfer(uuid, boolean, text)                                              to authenticated;
grant execute on function public.close_payment_review(uuid, text)                                                  to authenticated;
grant execute on function public.settle_payment_order(uuid, numeric, text, text, text)                             to service_role;
grant execute on function public.fail_payment_order(uuid, public.payment_order_status, text, text)                 to service_role;
grant execute on function public.claim_deliveries(int)                                                             to service_role;
grant execute on function public.purge_old_records()                                                               to service_role;
