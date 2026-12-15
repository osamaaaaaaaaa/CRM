-- Real estate layer, part two: brokers and commission, temporary unit holds, site visits,
-- and the unit <-> deal status linkage.
--
-- Part one (projects and units) is its own migration written by another slice. Nothing here
-- requires it to exist: the unit references and the status writes are attached by
-- public.real_estate_attach_unit_fks() at the end of this file, which is idempotent and can be
-- run again once public.units lands.
--
-- Applied to the live project through the dashboard SQL editor, in short statements, because
-- this container has no Docker for the Supabase CLI. The file stays the source of truth.

-- ---------------------------------------------------------------------------------------------
-- 1. The four unit status labels live in one row each, so a naming mismatch with the units slice
--    is a one-line update rather than a logic change. This table holds no customer data, so it
--    carries no tenant column and no RLS: it sits in the private schema, which authenticated
--    cannot reach, and only security definer functions read it.
-- ---------------------------------------------------------------------------------------------
create table if not exists private.real_estate_status (
  kind  text primary key,
  label text not null
);

insert into private.real_estate_status (kind, label) values
  ('available',  'متاح'),
  ('held',       'محجوز'),
  ('contracted', 'متعاقد'),
  ('sold',       'مبيع')
on conflict (kind) do nothing;

create or replace function private.unit_status_label(p_kind text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select label from private.real_estate_status where kind = p_kind
$$;

revoke all on function private.unit_status_label(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Brokers
-- ---------------------------------------------------------------------------------------------
create table if not exists public.brokers (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               uuid not null default private.current_tenant_id()
                            references public.tenants(id) on delete cascade,
  name                    text not null check (char_length(btrim(name)) between 1 and 160),
  phone                   text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  email                   text,
  company_name            text,
  commission_type         text not null default 'percent'
                            check (commission_type in ('percent', 'amount')),
  commission_percent      numeric(5, 2)
                            check (commission_percent is null
                                   or (commission_percent >= 0 and commission_percent <= 100)),
  commission_amount_minor bigint
                            check (commission_amount_minor is null or commission_amount_minor >= 0),
  notes                   text,
  is_active               boolean not null default true,
  created_by              uuid not null default auth.uid() references auth.users(id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (commission_type <> 'percent' or commission_percent is not null),
  check (commission_type <> 'amount' or commission_amount_minor is not null)
);

create index if not exists brokers_tenant_name_idx on public.brokers (tenant_id, name);
create index if not exists brokers_tenant_active_idx on public.brokers (tenant_id, is_active);

alter table public.brokers enable row level security;
revoke all on table public.brokers from anon, authenticated;
grant select, insert, update, delete on table public.brokers to authenticated;

create policy brokers_select on public.brokers
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy brokers_insert on public.brokers
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy brokers_update on public.brokers
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy brokers_delete on public.brokers
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger brokers_tenant_immutable before update of tenant_id on public.brokers
  for each row execute function private.reject_tenant_change();
create trigger brokers_touch before update on public.brokers
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------------
-- 3. A deal can point at a unit and carry its broker's commission.
-- ---------------------------------------------------------------------------------------------
alter table public.deals
  add column if not exists unit_id uuid,
  add column if not exists broker_id uuid references public.brokers(id) on delete set null,
  add column if not exists broker_commission_type text
    check (broker_commission_type is null or broker_commission_type in ('percent', 'amount')),
  add column if not exists broker_commission_percent numeric(5, 2)
    check (broker_commission_percent is null
           or (broker_commission_percent >= 0 and broker_commission_percent <= 100)),
  add column if not exists broker_commission_minor bigint
    check (broker_commission_minor is null or broker_commission_minor >= 0),
  add column if not exists broker_commission_paid boolean not null default false,
  add column if not exists broker_commission_paid_at timestamptz;

create index if not exists deals_unit_idx on public.deals (unit_id);
create index if not exists deals_broker_idx on public.deals (broker_id);

-- The commission is money, so it is integer piastres and it is computed from the deal amount
-- whenever the split is a percentage. A percentage entered on its own never leaves a stale
-- number behind: any change to the amount recomputes it.
create or replace function private.deal_broker_commission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.broker_id is null then
    new.broker_commission_paid := false;
    new.broker_commission_paid_at := null;
    return new;
  end if;

  if new.broker_commission_type = 'percent' and new.broker_commission_percent is not null then
    new.broker_commission_minor :=
      round(new.amount_minor::numeric * new.broker_commission_percent / 100)::bigint;
  end if;

  if new.broker_commission_paid and new.broker_commission_paid_at is null then
    new.broker_commission_paid_at := now();
  elsif not new.broker_commission_paid then
    new.broker_commission_paid_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists deals_broker_commission on public.deals;
create trigger deals_broker_commission before insert or update on public.deals
  for each row execute function private.deal_broker_commission();

-- ---------------------------------------------------------------------------------------------
-- 4. Temporary unit holds (حجز مؤقت)
--
-- One active hold per unit, enforced by a partial unique index, so two salespeople cannot hold
-- the same unit however they race. Expiry is applied by a sweep: there is no cron in this
-- project, so the sweep runs when the reservations screen loads and again inside
-- create_unit_hold before it looks for a free unit. A hold that ran out therefore never blocks
-- a new one, and the screen says so rather than pretending a timer is running in the background.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.unit_holds (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  unit_id        uuid not null,
  lead_id        uuid references public.leads(id) on delete set null,
  contact_id     uuid references public.contacts(id) on delete set null,
  deal_id        uuid references public.deals(id) on delete set null,
  customer_name  text,
  customer_phone text check (customer_phone is null
                             or customer_phone ~ '^\+[1-9][0-9]{7,14}$'),
  expires_at     timestamptz not null,
  status         text not null default 'active'
                   check (status in ('active', 'released', 'expired', 'converted')),
  released_at    timestamptz,
  release_reason text check (release_reason is null
                             or release_reason in ('manual', 'expired', 'deal_won', 'deleted')),
  note           text,
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (expires_at > created_at)
);

create unique index if not exists unit_holds_one_active_idx
  on public.unit_holds (unit_id) where status = 'active';
create index if not exists unit_holds_tenant_expiry_idx
  on public.unit_holds (tenant_id, status, expires_at);
create index if not exists unit_holds_lead_idx on public.unit_holds (lead_id);

alter table public.unit_holds enable row level security;
revoke all on table public.unit_holds from anon, authenticated;
grant select, insert, update, delete on table public.unit_holds to authenticated;

create policy unit_holds_select on public.unit_holds
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy unit_holds_insert on public.unit_holds
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy unit_holds_update on public.unit_holds
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy unit_holds_delete on public.unit_holds
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger unit_holds_tenant_immutable before update of tenant_id on public.unit_holds
  for each row execute function private.reject_tenant_change();
create trigger unit_holds_touch before update on public.unit_holds
  for each row execute function private.touch_updated_at();

-- The sweep. Called from the RPC below and by the client when the reservations screen opens.
create or replace function private.sweep_unit_holds(p_unit_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.unit_holds
     set status = 'expired',
         released_at = now(),
         release_reason = 'expired'
   where status = 'active'
     and expires_at <= now()
     and (p_unit_id is null or unit_id = p_unit_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.sweep_unit_holds(uuid) from public, anon, authenticated;

create or replace function public.expire_unit_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_count  integer;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.unit_holds
     set status = 'expired',
         released_at = now(),
         release_reason = 'expired'
   where tenant_id = v_tenant
     and status = 'active'
     and expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_unit_holds() from public, anon;
grant execute on function public.expire_unit_holds() to authenticated;

-- One place that writes a unit's status, so the label mapping stays in one row per status.
-- p_only_if guards a downgrade: releasing a hold must not knock a contracted unit back to free.
create or replace function private.set_unit_status(
  p_unit_id uuid,
  p_kind    text,
  p_only_if text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := private.unit_status_label(p_kind);
begin
  if to_regclass('public.units') is null or v_label is null then
    return;
  end if;

  if p_only_if is null then
    execute 'update public.units set status = $1 where id = $2'
      using v_label, p_unit_id;
  else
    execute 'update public.units set status = $1 where id = $2 and status = $3'
      using v_label, p_unit_id, private.unit_status_label(p_only_if);
  end if;
end;
$$;

revoke all on function private.set_unit_status(uuid, text, text) from public, anon, authenticated;

create or replace function private.sync_unit_status_from_hold()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'active' then
      perform private.set_unit_status(new.unit_id, 'held', 'available');
    end if;
    return new;
  end if;

  if new.status is distinct from old.status
     and old.status = 'active'
     and new.status in ('released', 'expired') then
    perform private.set_unit_status(new.unit_id, 'available', 'held');
  end if;

  return new;
end;
$$;

revoke all on function private.sync_unit_status_from_hold() from public, anon, authenticated;

create trigger unit_holds_sync_unit_status after insert or update of status on public.unit_holds
  for each row execute function private.sync_unit_status_from_hold();

-- ---------------------------------------------------------------------------------------------
-- 5. Holding a unit, and letting it go
-- ---------------------------------------------------------------------------------------------
create or replace function public.create_unit_hold(
  p_unit_id       uuid,
  p_hours         integer,
  p_lead_id       uuid default null,
  p_contact_id    uuid default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_note          text default null
)
returns public.unit_holds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := (select private.active_tenant_id());
  v_hold   public.unit_holds;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_hours is null or p_hours < 1 or p_hours > 8760 then
    raise exception 'invalid_hold_duration' using errcode = '22023';
  end if;

  if to_regclass('public.units') is not null then
    if not exists (
      select 1 from public.units u where u.id = p_unit_id and u.tenant_id = v_tenant
    ) then
      raise exception 'unit_not_found' using errcode = 'P0002';
    end if;
  end if;

  -- A hold that ran out is not a hold. Clear this unit's stale ones before looking for a free
  -- unit, in the same transaction, so the unique index sees the truth.
  perform private.sweep_unit_holds(p_unit_id);

  begin
    insert into public.unit_holds (
      tenant_id, unit_id, lead_id, contact_id, customer_name, customer_phone,
      expires_at, note, created_by
    ) values (
      v_tenant, p_unit_id, p_lead_id, p_contact_id, p_customer_name, p_customer_phone,
      now() + make_interval(hours => p_hours), p_note, v_user
    )
    returning * into v_hold;
  exception when unique_violation then
    raise exception 'unit_already_held' using errcode = '23505';
  end;

  return v_hold;
end;
$$;

revoke all on function public.create_unit_hold(uuid, integer, uuid, uuid, text, text, text)
  from public, anon;
grant execute on function public.create_unit_hold(uuid, integer, uuid, uuid, text, text, text)
  to authenticated;

create or replace function public.release_unit_hold(p_hold_id uuid, p_reason text default null)
returns public.unit_holds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_hold   public.unit_holds;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.unit_holds
     set status = 'released',
         released_at = now(),
         release_reason = coalesce(p_reason, 'manual')
   where id = p_hold_id
     and tenant_id = v_tenant
     and status = 'active'
  returning * into v_hold;

  if v_hold.id is null then
    raise exception 'hold_not_found' using errcode = 'P0002';
  end if;

  return v_hold;
end;
$$;

revoke all on function public.release_unit_hold(uuid, text) from public, anon;
grant execute on function public.release_unit_hold(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Site visits (معاينات)
--
-- A visit is its own record, and it also mirrors a meeting activity so it lands on the lead
-- timeline and in the activities list without the lead screen learning about a second table.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.unit_visits (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null default private.current_tenant_id()
                     references public.tenants(id) on delete cascade,
  unit_id          uuid,
  lead_id          uuid not null references public.leads(id) on delete cascade,
  contact_id       uuid references public.contacts(id) on delete set null,
  title            text check (title is null or char_length(btrim(title)) between 1 and 200),
  scheduled_at     timestamptz not null,
  duration_minutes integer not null default 30
                     check (duration_minutes between 15 and 480),
  status           text not null default 'scheduled'
                     check (status in ('scheduled', 'done', 'canceled', 'no_show')),
  outcome          text,
  notes            text,
  assigned_to      uuid references auth.users(id),
  activity_id      uuid references public.activities(id) on delete set null,
  completed_at     timestamptz,
  created_by       uuid not null default auth.uid() references auth.users(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists unit_visits_tenant_when_idx
  on public.unit_visits (tenant_id, scheduled_at);
create index if not exists unit_visits_lead_idx on public.unit_visits (lead_id);
create index if not exists unit_visits_unit_idx on public.unit_visits (unit_id);

alter table public.unit_visits enable row level security;
revoke all on table public.unit_visits from anon, authenticated;
grant select, insert, update, delete on table public.unit_visits to authenticated;

create policy unit_visits_select on public.unit_visits
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy unit_visits_insert on public.unit_visits
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy unit_visits_update on public.unit_visits
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy unit_visits_delete on public.unit_visits
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger unit_visits_tenant_immutable before update of tenant_id on public.unit_visits
  for each row execute function private.reject_tenant_change();
create trigger unit_visits_touch before update on public.unit_visits
  for each row execute function private.touch_updated_at();

create or replace function private.visit_meeting_subject(p_visit public.unit_visits)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(coalesce(nullif(btrim(p_visit.title), ''), 'معاينة'), 200)
$$;

create or replace function private.sync_visit_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject text;
begin
  if tg_op = 'DELETE' then
    if old.activity_id is not null then
      delete from public.activities where id = old.activity_id;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    -- The insert path writes activity_id back on the row it just created; that write must not
    -- come round again as a second update of the mirrored activity.
    if new.activity_id is null
       or (new.scheduled_at is not distinct from old.scheduled_at
           and new.status is not distinct from old.status
           and new.notes is not distinct from old.notes
           and new.lead_id is not distinct from old.lead_id
           and new.title is not distinct from old.title
           and new.assigned_to is not distinct from old.assigned_to) then
      return new;
    end if;

    if new.activity_id is not null then
      v_subject := private.visit_meeting_subject(new);
      update public.activities
         set subject = v_subject,
             description = new.notes,
             due_at = new.scheduled_at,
             lead_id = new.lead_id,
             contact_id = new.contact_id,
             assigned_to = new.assigned_to,
             completed_at = case
                              when new.status = 'done' then coalesce(new.completed_at, now())
                              else null
                            end
       where id = new.activity_id;
      return new;
    end if;
  end if;

  v_subject := private.visit_meeting_subject(new);
  insert into public.activities (
    tenant_id, kind, subject, description, due_at, lead_id, contact_id, assigned_to,
    created_by, completed_at
  ) values (
    new.tenant_id, 'meeting', v_subject, new.notes, new.scheduled_at, new.lead_id,
    new.contact_id, new.assigned_to, new.created_by,
    case when new.status = 'done' then coalesce(new.completed_at, now()) else null end
  )
  returning id into new.activity_id;

  return new;
end;
$$;

revoke all on function private.sync_visit_activity() from public, anon, authenticated;

create trigger unit_visits_sync_activity before insert or update or delete on public.unit_visits
  for each row execute function private.sync_visit_activity();

-- ---------------------------------------------------------------------------------------------
-- 7. The unit follows the deal: won means contracted, cancelled or reopened means free again.
-- ---------------------------------------------------------------------------------------------
create or replace function private.unit_has_other_won_deal(p_unit_id uuid, p_deal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.deals d
    join public.pipeline_stages ps on ps.id = d.stage_id
    where d.unit_id = p_unit_id
      and ps.is_won
      and d.id is distinct from p_deal_id
  )
$$;

revoke all on function private.unit_has_other_won_deal(uuid, uuid) from public, anon, authenticated;

create or replace function private.sync_unit_status_from_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_won  boolean := false;
  v_lost boolean := false;
begin
  if to_regclass('public.units') is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.unit_id is not null and not private.unit_has_other_won_deal(old.unit_id, old.id) then
      perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'deleted'
       where unit_id = old.unit_id and status = 'active';
    end if;
    return old;
  end if;

  if new.unit_id is null then
    return new;
  end if;

  select ps.is_won, ps.is_lost into v_won, v_lost
    from public.pipeline_stages ps
   where ps.id = new.stage_id;

  if v_won then
    perform private.set_unit_status(new.unit_id, 'contracted');
    update public.unit_holds
       set status = 'converted', released_at = now(), release_reason = 'deal_won', deal_id = new.id
     where unit_id = new.unit_id and status = 'active';
    return new;
  end if;

  if not private.unit_has_other_won_deal(new.unit_id, new.id) then
    perform private.set_unit_status(new.unit_id, 'available', 'contracted');
    update public.unit_holds
       set status = 'released', released_at = now(), release_reason = 'manual'
     where unit_id = new.unit_id and status = 'active';
  end if;

  if tg_op = 'UPDATE' and old.unit_id is distinct from new.unit_id and old.unit_id is not null then
    if not private.unit_has_other_won_deal(old.unit_id, new.id) then
      perform private.set_unit_status(old.unit_id, 'available', 'contracted');
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_unit_status_from_deal() from public, anon, authenticated;

create trigger deals_sync_unit_status after insert or update or delete on public.deals
  for each row execute function private.sync_unit_status_from_deal();

-- ---------------------------------------------------------------------------------------------
-- 8. The foreign keys into public.units, attached now if the units slice has landed and safe to
--    run again once it has. Until then the unit ids are plain uuid columns, which is why this is
--    a function rather than part of the create table statements.
-- ---------------------------------------------------------------------------------------------
create or replace function public.real_estate_attach_unit_fks()
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regclass('public.units') is null then
    return 'units_missing';
  end if;

  if not exists (select 1 from pg_constraint where conname = 'unit_holds_unit_fk') then
    alter table public.unit_holds
      add constraint unit_holds_unit_fk
      foreign key (unit_id) references public.units(id) on delete cascade;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'unit_visits_unit_fk') then
    alter table public.unit_visits
      add constraint unit_visits_unit_fk
      foreign key (unit_id) references public.units(id) on delete set null;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'deals_unit_fk') then
    alter table public.deals
      add constraint deals_unit_fk
      foreign key (unit_id) references public.units(id) on delete set null;
  end if;

  return 'attached';
end;
$$;

revoke all on function public.real_estate_attach_unit_fks() from public, anon, authenticated;

select public.real_estate_attach_unit_fks();
