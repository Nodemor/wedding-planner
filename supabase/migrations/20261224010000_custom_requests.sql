-- Custom requests: a couple wants someone who is not on the platform (a designer they follow,
-- a DJ, a sound system for a homecoming). Their agent finds and arranges that person, and the
-- plan shows them next to the regular bookings.

create table public.custom_requests (
  id           uuid primary key default gen_random_uuid(),
  wedding_id   uuid not null references public.weddings (id) on delete cascade,
  title        text not null check (length(title) between 2 and 120),
  category     public.vendor_category,              -- null when nothing fits
  details      text check (length(details) <= 2000),
  budget       numeric(12,2) check (budget >= 0),
  status       text not null default 'open' check (status in ('open', 'arranged', 'cancelled')),
  -- Filled in by the agent once someone is arranged.
  vendor_name  text check (length(vendor_name) between 2 and 120),
  vendor_phone text check (length(vendor_phone) between 7 and 20),
  price        numeric(12,2) check (price >= 0),
  agent_note   text check (length(agent_note) <= 1000),
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint arranged_needs_a_name check (status <> 'arranged' or vendor_name is not null)
);
create index custom_requests_wedding_idx on public.custom_requests (wedding_id, created_at);
create trigger set_updated_at before update on public.custom_requests
  for each row execute function private.set_updated_at();

alter table public.custom_requests enable row level security;
revoke all on public.custom_requests from anon;
create policy "custom requests: wedding team" on public.custom_requests
  for all to authenticated
  using (private.can_access_wedding(wedding_id))
  with check (private.can_access_wedding(wedding_id));

-- Couples describe and withdraw; only the agent or an admin says who was arranged and for how much.
create function private.guard_custom_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or private.is_staff() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'open' or new.vendor_name is not null or new.vendor_phone is not null
       or new.price is not null or new.agent_note is not null then
      raise exception 'only_the_agent_can_arrange' using errcode = 'PT403';
    end if;
    return new;
  end if;
  if new.wedding_id is distinct from old.wedding_id
     or new.vendor_name is distinct from old.vendor_name
     or new.vendor_phone is distinct from old.vendor_phone
     or new.price is distinct from old.price
     or new.agent_note is distinct from old.agent_note
     or (new.status is distinct from old.status and new.status <> 'cancelled') then
    raise exception 'only_the_agent_can_arrange' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
create trigger guard_custom_request before insert or update on public.custom_requests
  for each row execute function private.guard_custom_request();

create function private.notify_custom_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wedding public.weddings;
  v_href    text := '/admin/weddings/' || new.wedding_id;
begin
  select * into v_wedding from public.weddings where id = new.wedding_id;
  if tg_op = 'INSERT' then
    if v_wedding.assigned_agent_id is null then
      perform private.notify_admins('Custom request: ' || new.title, 'This wedding has no agent yet.', v_href);
    else
      perform private.notify(v_wedding.assigned_agent_id, 'Custom request: ' || new.title,
        coalesce(v_wedding.title, 'A couple') || ' wants someone who is not on the site.', v_href);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'arranged' then
      perform private.notify(v_wedding.customer_id, new.vendor_name || ' is arranged', new.title, '/plan');
    elsif new.status = 'cancelled' then
      perform private.notify(v_wedding.customer_id, new.title || ' was closed', new.agent_note, '/plan');
      perform private.notify(v_wedding.assigned_agent_id, new.title || ' was withdrawn', v_wedding.title, v_href);
    end if;
  end if;
  return null;
end;
$$;
create trigger notify_custom_request after insert or update of status on public.custom_requests
  for each row execute function private.notify_custom_request();
