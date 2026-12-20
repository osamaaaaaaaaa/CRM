-- Phase two: duplicate leads, approvals, the developer report link, and alerts.
--
-- Four features that all answer the same question a brokerage asks every day: who is
-- working this customer, who is allowed to say yes, what can I show the developer, and
-- what needs me now.
--
-- 1. DUPLICATE LEADS. `lead_duplicates()` finds the same person in the same tenant by
--    phone (digits only, so +20 100… and 0100… meet) or email (lower-cased). It never
--    blocks a save; it only says who is already there.
-- 2. APPROVALS. A discount on a unit or an extension of a hold is a request until an
--    owner or admin decides it. `decide_approval()` applies the effect in the same
--    transaction as the decision, so nothing changes while the request is pending.
-- 3. DEVELOPER REPORT LINK. A project can issue a read-only token that shows that
--    project's sales for a period: units sold, value, commission due. Only a hash is
--    stored; the token is returned once. `project_report()` is the anon-callable read.
-- 4. ALERTS. `attention_items()` and `attention_counts()` gather holds about to expire,
--    dormant leads, commissions that are due and pending approvals. Nothing leaves the
--    app.
--
-- The token is generated from two UUIDs and stored as an MD5 hash. MD5 is used here as a
-- lookup digest for a 122-bit random secret, not as a password hash; it keeps the
-- migration free of the pgcrypto extension so the same SQL runs on Supabase and on the
-- local test harness.

-- ---------------------------------------------------------------------------------------
-- 1. Duplicate leads
-- ---------------------------------------------------------------------------------------

-- The last nine digits of a phone number are the subscriber part in Egypt: +20 109 064
-- 7226 and 0109 064 7226 both end in 90647226. Nine is short enough to catch a missing
-- country code and long enough not to collide across a tenant's leads in practice.
create or replace function private.phone_key(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9), '')
$$;

-- The index below evaluates private.phone_key() with the privileges of the role that
-- writes the row, so an authenticated member must keep EXECUTE on it. Revoking the function
-- from authenticated turns every lead insert into a 42501, which is exactly what happened
-- on production on 2026-12-19. The helper is still not callable by anon or public.
revoke all on function private.phone_key(text) from public, anon;
grant execute on function private.phone_key(text) to authenticated;

create index if not exists leads_phone_key_idx
  on public.leads (tenant_id, private.phone_key(phone));

create index if not exists leads_email_lower_idx
  on public.leads (tenant_id, lower(email));

create or replace function public.lead_duplicates(
  p_phone  text default null,
  p_email  text default null,
  p_exclude uuid default null
)
returns table (
  id         uuid,
  name       text,
  phone      text,
  email      text,
  status     text,
  owner_id   uuid,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_phone  text := private.phone_key(p_phone);
  v_email  text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_phone is null and v_email is null then
    return;
  end if;

  return query
  select l.id, l.name, l.phone, l.email, l.status, l.owner_id, l.created_at
  from public.leads l
  where l.tenant_id = v_tenant
    and (p_exclude is null or l.id <> p_exclude)
    and (
      (v_phone is not null and private.phone_key(l.phone) = v_phone)
      or (v_email is not null and lower(btrim(coalesce(l.email, ''))) = v_email)
    )
  order by l.created_at asc
  limit 5;
end;
$$;

revoke all on function public.lead_duplicates(text, text, uuid) from public, anon;
grant execute on function public.lead_duplicates(text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. Approvals
-- ---------------------------------------------------------------------------------------

-- The composite key the approval foreign keys point at. unit_holds was created without
-- one; adding it here keeps the tenant inside the key rather than trusting the client.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'unit_holds_id_tenant_key'
      and conrelid = 'public.unit_holds'::regclass
  ) then
    alter table public.unit_holds
      add constraint unit_holds_id_tenant_key unique (id, tenant_id);
  end if;
end $$;

create table public.approvals (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  kind           text not null check (kind in ('discount', 'hold_extension')),
  status         text not null default 'pending'
                   check (status in ('pending', 'approved', 'refused')),
  unit_id        uuid,
  hold_id        uuid,
  amount_minor   bigint check (amount_minor is null or amount_minor > 0),
  extended_to    timestamptz,
  reason         text not null check (char_length(btrim(reason)) between 3 and 600),
  requested_by   uuid not null default auth.uid() references auth.users(id),
  decided_by     uuid references auth.users(id),
  decided_at     timestamptz,
  decision_note  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (
    (kind = 'discount' and unit_id is not null and amount_minor is not null and extended_to is null)
    or
    (kind = 'hold_extension' and hold_id is not null and extended_to is not null and amount_minor is null)
  )
);

alter table public.approvals
  add constraint approvals_id_tenant_key unique (id, tenant_id),
  add constraint approvals_unit_same_tenant
    foreign key (unit_id, tenant_id) references public.units (id, tenant_id) on delete cascade,
  add constraint approvals_hold_same_tenant
    foreign key (hold_id, tenant_id) references public.unit_holds (id, tenant_id) on delete cascade;

create index approvals_tenant_status_idx on public.approvals (tenant_id, status, created_at desc);
create index approvals_requester_idx on public.approvals (tenant_id, requested_by);

alter table public.approvals enable row level security;
revoke all on table public.approvals from anon, authenticated;
grant select, insert, update on table public.approvals to authenticated;

create policy approvals_select on public.approvals
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and ((select private.current_member_role()) in ('owner', 'admin')
              or requested_by = (select auth.uid())));

create policy approvals_insert on public.approvals
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and requested_by = (select auth.uid())
              and (select private.can_write_business()));

-- Only the decision is a direct update, and only a manager may make it. The effect on the
-- unit or the hold goes through decide_approval().
create policy approvals_update on public.approvals
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

-- A decided request is a record: its subject and reason do not move afterwards.
create or replace function private.approvals_decided_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending' and (
    new.kind is distinct from old.kind
    or new.unit_id is distinct from old.unit_id
    or new.hold_id is distinct from old.hold_id
    or new.amount_minor is distinct from old.amount_minor
    or new.extended_to is distinct from old.extended_to
    or new.reason is distinct from old.reason
    or new.requested_by is distinct from old.requested_by
  ) then
    raise exception 'approval_request_is_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.approvals_decided_immutable() from public, anon, authenticated;

create trigger approvals_tenant_immutable
  before update of tenant_id on public.approvals
  for each row execute function private.reject_tenant_change();
create trigger approvals_touch
  before update on public.approvals
  for each row execute function private.touch_updated_at();
create trigger approvals_decided_immutable
  before update on public.approvals
  for each row execute function private.approvals_decided_immutable();
create trigger approvals_role_guard
  before insert or update or delete on public.approvals
  for each row execute function private.enforce_member_role_write('money');
create trigger approvals_audit
  after insert or update or delete on public.approvals
  for each row execute function private.audit_row();

create or replace function public.decide_approval(
  p_id       uuid,
  p_approve  boolean,
  p_note     text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_row    record;
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_row
  from public.approvals a
  where a.id = p_id
    and a.tenant_id = v_tenant
  for update;

  if v_row.id is null then
    raise exception 'approval_not_in_tenant' using errcode = '42501';
  end if;

  if v_row.status <> 'pending' then
    raise exception 'approval_already_decided' using errcode = '23514';
  end if;

  if p_approve then
    if v_row.kind = 'discount' then
      update public.units u
         set price_minor = greatest(0, u.price_minor - v_row.amount_minor)
       where u.id = v_row.unit_id
         and u.tenant_id = v_tenant;
    elsif v_row.kind = 'hold_extension' then
      update public.unit_holds h
         set expires_at = greatest(h.expires_at, v_row.extended_to)
       where h.id = v_row.hold_id
         and h.tenant_id = v_tenant
         and h.status = 'active';
    end if;
  end if;

  update public.approvals
     set status = case when p_approve then 'approved' else 'refused' end,
         decided_by = (select auth.uid()),
         decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_id;
end;
$$;

revoke all on function public.decide_approval(uuid, boolean, text) from public, anon;
grant execute on function public.decide_approval(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Developer report link
-- ---------------------------------------------------------------------------------------

create table public.project_report_links (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  project_id   uuid not null,
  token_hash   text not null unique check (char_length(token_hash) = 32),
  label        text check (label is null or char_length(btrim(label)) between 1 and 120),
  period_days  integer not null default 30 check (period_days between 1 and 365),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);

alter table public.project_report_links
  add constraint project_report_links_id_tenant_key unique (id, tenant_id),
  add constraint project_report_links_project_same_tenant
    foreign key (project_id, tenant_id)
    references public.projects (id, tenant_id) on delete cascade;

create index project_report_links_project_idx
  on public.project_report_links (tenant_id, project_id, created_at desc);

alter table public.project_report_links enable row level security;
revoke all on table public.project_report_links from anon, authenticated;
grant select, insert, update, delete on table public.project_report_links to authenticated;

create policy project_report_links_select on public.project_report_links
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create policy project_report_links_insert on public.project_report_links
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.current_member_role()) in ('owner', 'admin'));

create policy project_report_links_update on public.project_report_links
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

create policy project_report_links_delete on public.project_report_links
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create trigger project_report_links_tenant_immutable
  before update of tenant_id on public.project_report_links
  for each row execute function private.reject_tenant_change();
create trigger project_report_links_role_guard
  before insert or update or delete on public.project_report_links
  for each row execute function private.enforce_member_role_write('business');

-- The raw token is returned once and never stored. Two UUIDs give 244 bits of randomness;
-- the MD5 digest is only the lookup key.
create or replace function public.create_project_report_link(
  p_project_id  uuid,
  p_period_days integer default 30,
  p_days_valid  integer default 14,
  p_label       text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_token  text;
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.tenant_id = v_tenant
  ) then
    raise exception 'project_not_in_tenant' using errcode = '42501';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into public.project_report_links (
    tenant_id, project_id, token_hash, label, period_days, expires_at, created_by
  ) values (
    v_tenant,
    p_project_id,
    md5(v_token),
    nullif(btrim(coalesce(p_label, '')), ''),
    least(greatest(coalesce(p_period_days, 30), 1), 365),
    now() + make_interval(days => least(greatest(coalesce(p_days_valid, 14), 1), 365)),
    (select auth.uid())
  );

  return v_token;
end;
$$;

revoke all on function public.create_project_report_link(uuid, integer, integer, text) from public, anon;
grant execute on function public.create_project_report_link(uuid, integer, integer, text) to authenticated;

create or replace function public.revoke_project_report_link(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.project_report_links
     set revoked_at = now()
   where id = p_id
     and tenant_id = v_tenant
     and revoked_at is null;
end;
$$;

revoke all on function public.revoke_project_report_link(uuid) from public, anon;
grant execute on function public.revoke_project_report_link(uuid) to authenticated;

-- The public read. The token decides the project; nothing in the call can name another.
create or replace function public.project_report(p_token text)
returns table (
  project_name        text,
  period_start        date,
  period_end          date,
  units_sold          bigint,
  total_value_minor   bigint,
  commission_due_minor bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_link record;
begin
  if p_token is null or char_length(btrim(p_token)) < 16 then
    return;
  end if;

  select l.id, l.project_id, l.period_days, l.expires_at, p.name
    into v_link
  from public.project_report_links l
  join public.projects p on p.id = l.project_id
  where l.token_hash = md5(btrim(p_token))
    and l.revoked_at is null
    and l.expires_at > now();

  if v_link.id is null then
    return;
  end if;

  return query
  select v_link.name,
         (now() at time zone 'Africa/Cairo')::date - v_link.period_days,
         (now() at time zone 'Africa/Cairo')::date,
         coalesce((
           select count(*)
           from public.units u
           where u.project_id = v_link.project_id
             and u.status = 'sold'
             and u.status_changed_at >= now() - make_interval(days => v_link.period_days)
         ), 0)::bigint,
         coalesce((
           select sum(u.price_minor)
           from public.units u
           where u.project_id = v_link.project_id
             and u.status = 'sold'
             and u.status_changed_at >= now() - make_interval(days => v_link.period_days)
         ), 0)::bigint,
         coalesce((
           select sum(c.expected_minor)
           from public.deal_commissions c
           where c.project_id = v_link.project_id
             and c.status in ('due', 'paid')
             and coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date)
                 >= (now() at time zone 'Africa/Cairo')::date - v_link.period_days
         ), 0)::bigint;
end;
$$;

revoke all on function public.project_report(text) from public;
grant execute on function public.project_report(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. Alerts
-- ---------------------------------------------------------------------------------------

-- One row per thing a person should look at now. Kinds are codes; the screen owns the words.
create or replace function public.attention_items()
returns table (
  kind      text,
  ref_id    uuid,
  title     text,
  detail    text,
  at        timestamptz,
  severity  text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_today  date := (now() at time zone 'Africa/Cairo')::date;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Holds about to run out.
  return query
  select 'hold'::text,
         h.id,
         coalesce(u.code, h.customer_name, ''),
         coalesce(p.name, ''),
         h.expires_at,
         case when h.expires_at <= now() + interval '12 hours' then 'danger' else 'warning' end
  from public.unit_holds h
  left join public.units u on u.id = h.unit_id
  left join public.projects p on p.id = u.project_id
  where h.tenant_id = v_tenant
    and h.status = 'active'
    and h.expires_at <= now() + interval '48 hours';

  -- Leads past the tenant's quiet window; dormant_leads() already applies the role rule.
  return query
  select 'lead'::text,
         d.lead_id,
         d.name,
         coalesce(d.last_outcome, ''),
         d.last_contact_at,
         'warning'::text
  from public.dormant_leads(null, null) d;

  -- Commissions that are due, or expected with a due date that has passed.
  return query
  select 'commission'::text,
         c.id,
         d.title,
         coalesce(p.name, ''),
         coalesce(c.due_date::timestamptz, c.created_at),
         case when c.due_date is not null and c.due_date < v_today then 'danger' else 'warning' end
  from public.deal_commissions c
  join public.deals d on d.id = c.deal_id
  left join public.projects p on p.id = c.project_id
  where c.tenant_id = v_tenant
    and (
      c.status = 'due'
      or (c.status = 'expected' and c.due_date is not null and c.due_date <= v_today)
    )
    and (v_role in ('owner', 'admin', 'viewer') or private.commission_shared_with_me(c.id));

  -- Pending approvals are the manager's queue.
  if v_role in ('owner', 'admin') then
    return query
    select 'approval'::text,
           a.id,
           a.reason,
           a.kind,
           a.created_at,
           'warning'::text
    from public.approvals a
    where a.tenant_id = v_tenant
      and a.status = 'pending';
  end if;
end;
$$;

revoke all on function public.attention_items() from public, anon;
grant execute on function public.attention_items() to authenticated;

create or replace function public.attention_counts()
returns table (holds bigint, leads bigint, commissions bigint, approvals bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where kind = 'hold')::bigint,
         count(*) filter (where kind = 'lead')::bigint,
         count(*) filter (where kind = 'commission')::bigint,
         count(*) filter (where kind = 'approval')::bigint
  from public.attention_items()
$$;

revoke all on function public.attention_counts() from public, anon;
grant execute on function public.attention_counts() to authenticated;

create or replace function public.request_approval(
  p_kind         text,
  p_unit_id      uuid default null,
  p_hold_id      uuid default null,
  p_amount_minor bigint default null,
  p_extended_to  timestamptz default null,
  p_reason       text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_id     uuid;
begin
  if v_tenant is null or v_role not in ('owner', 'admin', 'sales') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_kind = 'discount' then
    if p_unit_id is null or p_amount_minor is null or p_amount_minor <= 0 then
      raise exception 'discount_request_incomplete' using errcode = '23514';
    end if;
    if not exists (select 1 from public.units u where u.id = p_unit_id and u.tenant_id = v_tenant) then
      raise exception 'unit_not_in_tenant' using errcode = '42501';
    end if;
  elsif p_kind = 'hold_extension' then
    if p_hold_id is null or p_extended_to is null then
      raise exception 'hold_request_incomplete' using errcode = '23514';
    end if;
    if not exists (select 1 from public.unit_holds h where h.id = p_hold_id and h.tenant_id = v_tenant) then
      raise exception 'hold_not_in_tenant' using errcode = '42501';
    end if;
  else
    raise exception 'unknown_approval_kind' using errcode = '23514';
  end if;

  insert into public.approvals (
    tenant_id, kind, unit_id, hold_id, amount_minor, extended_to, reason, requested_by
  ) values (
    v_tenant, p_kind, p_unit_id, p_hold_id, p_amount_minor, p_extended_to,
    btrim(coalesce(p_reason, '')), (select auth.uid())
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.request_approval(text, uuid, uuid, bigint, timestamptz, text) from public, anon;
grant execute on function public.request_approval(text, uuid, uuid, bigint, timestamptz, text) to authenticated;

create or replace function public.approval_rows(p_status text default null)
returns table (
  id              uuid,
  kind            text,
  status          text,
  unit_id         uuid,
  unit_code       text,
  project_name    text,
  hold_id         uuid,
  hold_expires_at timestamptz,
  amount_minor    bigint,
  extended_to     timestamptz,
  reason          text,
  requested_by    uuid,
  decided_by      uuid,
  decided_at      timestamptz,
  decision_note   text,
  created_at      timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select a.id, a.kind, a.status, a.unit_id, u.code, p.name, a.hold_id, h.expires_at,
         a.amount_minor, a.extended_to, a.reason, a.requested_by, a.decided_by,
         a.decided_at, a.decision_note, a.created_at
  from public.approvals a
  left join public.units u on u.id = a.unit_id
  left join public.projects p on p.id = u.project_id
  left join public.unit_holds h on h.id = a.hold_id
  where a.tenant_id = v_tenant
    and (v_role in ('owner', 'admin') or a.requested_by = (select auth.uid()))
    and (p_status is null or a.status = p_status)
  order by (a.status = 'pending') desc, a.created_at desc;
end;
$$;

revoke all on function public.approval_rows(text) from public, anon;
grant execute on function public.approval_rows(text) to authenticated;

create or replace function public.report_links(p_project_id uuid)
returns table (
  id uuid, project_id uuid, label text, period_days integer,
  expires_at timestamptz, revoked_at timestamptz, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select l.id, l.project_id, l.label, l.period_days, l.expires_at, l.revoked_at, l.created_at
  from public.project_report_links l
  where l.tenant_id = v_tenant
    and l.project_id = p_project_id
  order by l.created_at desc;
end;
$$;

revoke all on function public.report_links(uuid) from public, anon;
grant execute on function public.report_links(uuid) to authenticated;
