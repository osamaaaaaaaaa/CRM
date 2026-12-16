-- Plans, subscriptions, trials and self-serve signup.
--
-- Until now a tenant existed because someone created it by hand, and nothing in the product
-- said what it was entitled to. This migration gives a tenant a plan, a trial and a state,
-- and makes the database the one place that decides whether the workspace may still be
-- written to.
--
-- Decisions taken here, so a later session does not re-litigate them:
--
--   1. A plan is data (`public.plans`), not a constant in the browser: price, user limit,
--      lead limit and the modules it includes. The platform owner can change a price or a
--      limit without a deploy, and the tenant screen reads the same row the limit trigger
--      reads. Plan names and sales copy stay in `src/i18n/ar.ts`, keyed by plan code.
--   2. `public.subscriptions` holds exactly one row per tenant. The state is
--      `trialing | active | past_due | canceled`; "expired" is derived from the clock
--      (`private.effective_subscription_status`), never stored, so no job has to run at
--      midnight to flip a row and no tenant is ever locked out by a stale column.
--   3. A new tenant starts a 14-day trial on the growth plan, created by a trigger on
--      `tenants` so any path that creates a tenant gets a subscription. Onboarding may pick
--      another plan in the same call; the trial length comes from the plan row.
--   4. There is no payment gateway in this product yet. Money never moves inside the app:
--      a tenant owner asks for a plan (`request_subscription_change`), and the platform
--      owner activates or renews it after the transfer lands
--      (`platform_activate_subscription`). The activation records the payment method, the
--      reference and the amount, so the row explains itself later. No fake checkout.
--   5. The platform owner is a person, not a tenant role: `public.platform_admins` lists the
--      accounts allowed to see every tenant's subscription. It is seeded with the earliest
--      auth account (the founder) and `bootstrap_platform_admin()` exists for a fresh local
--      database where no account exists when the migration runs.
--   6. An expired or canceled subscription turns the workspace read-only at the database, in
--      `private.enforce_member_role_write()`, which every business table already carries. The
--      app shows the state and hides the create buttons; the trigger is what actually holds.
--   7. Limits are enforced where the row is created: users on `memberships` and leads on
--      `leads`. Both triggers are `security definer` so the count sees the whole tenant, not
--      the caller's RLS view. A re-invite of an existing member is not a new seat.
--   8. Existing tenants are grandfathered onto `pro` with no end date. No live workspace
--      loses a screen or a write because this slice arrived.
--   9. Modules are the intersection of two facts: what the business type enables
--      (`tenants.enabled_modules`) and what the plan includes (`plans.modules`). The plan
--      half is packaging, not a security boundary: it is applied in the client so a tenant
--      cannot open a screen its plan does not sell, and the database still owns every row's
--      tenancy through RLS.
--
-- The client mirror of the plan codes and statuses lives in src/features/subscription/types.ts;
-- the two are kept in step by supabase/tests/subscriptions_test.sql and
-- src/features/subscription/state.test.ts.

-- ---------------------------------------------------------------------------------------
-- 1. The plans
-- ---------------------------------------------------------------------------------------

create table if not exists public.plans (
  code              text primary key check (code in ('starter', 'growth', 'pro')),
  price_month_minor bigint not null check (price_month_minor >= 0),
  price_year_minor  bigint not null check (price_year_minor >= 0),
  max_users         integer check (max_users is null or max_users >= 1),
  max_leads         integer check (max_leads is null or max_leads >= 1),
  modules           text[] not null default '{}',
  trial_days        integer not null default 14 check (trial_days between 1 and 90),
  sort_order        integer not null default 0,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.plans is
  'What a tenant can buy: price in piastres, seat and lead limits (null = no limit), modules.';
comment on column public.plans.modules is
  'The modules this plan sells. The tenant sees the intersection with its business type.';
comment on column public.plans.max_users is
  'Seats the plan allows, counting active and invited members. Null means no limit.';
comment on column public.plans.max_leads is
  'Leads the plan allows in the tenant. Null means no limit.';

alter table public.plans
  drop constraint if exists plans_modules_known;
alter table public.plans
  add constraint plans_modules_known check (modules <@ public.module_catalog());

insert into public.plans
  (code, price_month_minor, price_year_minor, max_users, max_leads, modules, trial_days, sort_order)
values
  ('starter', 75000, 750000, 2, 1000,
   array['reports', 'leads', 'deals', 'quotations', 'invoices', 'collections', 'email']::text[],
   14, 1),
  ('growth', 150000, 1500000, 8, 10000, public.module_catalog(), 14, 2),
  ('pro', 290000, 2900000, null, null, public.module_catalog(), 14, 3)
on conflict (code) do nothing;

drop trigger if exists plans_touch on public.plans;
create trigger plans_touch before update on public.plans
  for each row execute function private.touch_updated_at();

alter table public.plans enable row level security;
revoke all on table public.plans from anon, authenticated;
grant select, update on table public.plans to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. The platform owner
-- ---------------------------------------------------------------------------------------

create table if not exists public.platform_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'Accounts that may see and change every tenant subscription. Seeded with the founder.';

alter table public.platform_admins enable row level security;
revoke all on table public.platform_admins from anon, authenticated;
grant select on table public.platform_admins to authenticated;

drop policy if exists platform_admins_select on public.platform_admins;
create policy platform_admins_select on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid())
  )
$$;

revoke execute on function private.is_platform_admin() from public, anon;
grant execute on function private.is_platform_admin() to authenticated;

-- The Data API does not expose the `private` schema, so the client asks this wrapper.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin()
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- A fresh local database has no auth account when migrations run, so the first signed-in
-- account may claim the role exactly once. On the live project the seed below already
-- filled the table, so this returns false for everyone.
create or replace function public.bootstrap_platform_admin()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.platform_admins) then
    return false;
  end if;
  insert into public.platform_admins (user_id, note) values (v_user, 'bootstrap');
  return true;
end;
$$;

revoke all on function public.bootstrap_platform_admin() from public, anon;
grant execute on function public.bootstrap_platform_admin() to authenticated;

insert into public.platform_admins (user_id, note)
select u.id, 'bootstrap: earliest account'
from auth.users u
order by u.created_at asc
limit 1
on conflict (user_id) do nothing;

drop policy if exists plans_select on public.plans;
create policy plans_select on public.plans
  for select to authenticated
  using (true);

drop policy if exists plans_update on public.plans;
create policy plans_update on public.plans
  for update to authenticated
  using ((select private.is_platform_admin()))
  with check ((select private.is_platform_admin()));


-- ---------------------------------------------------------------------------------------
-- 3. The subscription
-- ---------------------------------------------------------------------------------------

create table if not exists public.subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null unique references public.tenants(id) on delete cascade,
  plan_code            text not null references public.plans(code),
  billing_interval     text not null default 'month' check (billing_interval in ('month', 'year')),
  status               text not null default 'trialing'
                         check (status in ('trialing', 'active', 'past_due', 'canceled')),
  trial_ends_at        timestamptz,
  current_period_start timestamptz,
  current_period_end   timestamptz,
  activated_at         timestamptz,
  activated_by         uuid references auth.users(id),
  canceled_at          timestamptz,
  cancel_at_period_end boolean not null default false,
  payment_method       text check (payment_method in ('bank_transfer', 'cash', 'wallet', 'other')),
  payment_reference    text,
  amount_minor         bigint check (amount_minor is null or amount_minor >= 0),
  notes                text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (status <> 'trialing' or trial_ends_at is not null)
);

comment on table public.subscriptions is
  'One row per tenant: the plan, the trial or paid period, and how the last payment arrived.';
comment on column public.subscriptions.status is
  'Stored state. "expired" is derived from trial_ends_at / current_period_end, never stored.';

create index if not exists subscriptions_status_idx on public.subscriptions (status, current_period_end);

drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function private.touch_updated_at();

alter table public.subscriptions enable row level security;
revoke all on table public.subscriptions from anon, authenticated;
grant select on table public.subscriptions to authenticated;

drop policy if exists subscriptions_select on public.subscriptions;
create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (
    (tenant_id = (select private.active_tenant_id())
     and (select private.current_member_role()) in ('owner', 'admin'))
    or (select private.is_platform_admin())
  );

-- The trial starts with the tenant, whatever created it. Onboarding may switch the plan in
-- the same transaction; this row is the floor.
create or replace function private.start_trial_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  select p.trial_days into v_days from public.plans p where p.code = 'growth';
  insert into public.subscriptions (tenant_id, plan_code, status, trial_ends_at)
  values (new.id, 'growth', 'trialing', now() + make_interval(days => coalesce(v_days, 14)))
  on conflict (tenant_id) do nothing;
  return new;
end;
$$;

revoke execute on function private.start_trial_subscription() from public, anon, authenticated;

drop trigger if exists tenants_start_trial on public.tenants;
create trigger tenants_start_trial after insert on public.tenants
  for each row execute function private.start_trial_subscription();

-- "Expired" is the clock's answer, not a stored value.
create or replace function private.effective_subscription_status(
  p_status text,
  p_trial_ends_at timestamptz,
  p_period_end timestamptz
)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_status is null then null
    when p_status = 'trialing' then
      case when p_trial_ends_at is not null and p_trial_ends_at <= now() then 'expired' else 'trialing' end
    when p_status in ('active', 'past_due') then
      case when p_period_end is not null and p_period_end <= now() then 'expired' else p_status end
    else p_status
  end
$$;

revoke execute on function private.effective_subscription_status(text, timestamptz, timestamptz) from public, anon;
grant execute on function private.effective_subscription_status(text, timestamptz, timestamptz) to authenticated;

-- Writing is allowed while the trial runs, while a paid period runs, and during the grace
-- week after a failed payment. A tenant with no subscription row at all (grandfathered or a
-- tenant created before this slice) is not blocked.
create or replace function private.subscription_allows_writes(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when s.status = 'trialing' then s.trial_ends_at > now()
      when s.status in ('active', 'past_due') then
        s.current_period_end is null or s.current_period_end > now()
      else false
    end
    from public.subscriptions s
    where s.tenant_id = p_tenant
  ), true)
$$;

revoke execute on function private.subscription_allows_writes(uuid) from public, anon;
grant execute on function private.subscription_allows_writes(uuid) to authenticated;

-- Grandfather every tenant that exists today: pro, active, no end date, nothing to pay.
insert into public.subscriptions (tenant_id, plan_code, status, activated_at, notes)
select t.id, 'pro', 'active', now(), 'grandfathered: tenant created before subscriptions'
from public.tenants t
where not exists (select 1 from public.subscriptions s where s.tenant_id = t.id);

-- ---------------------------------------------------------------------------------------
-- 4. The activation requests
-- ---------------------------------------------------------------------------------------

create table if not exists public.subscription_requests (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  plan_code        text not null references public.plans(code),
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  note             text,
  status           text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by     uuid not null references auth.users(id),
  requested_at     timestamptz not null default now(),
  resolved_by      uuid references auth.users(id),
  resolved_at      timestamptz,
  resolution_note  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.subscription_requests is
  'A tenant owner asking for a plan. The platform owner approves it by activating the plan.';

create unique index if not exists subscription_requests_one_pending
  on public.subscription_requests (tenant_id) where status = 'pending';
create index if not exists subscription_requests_status_idx
  on public.subscription_requests (status, requested_at desc);

drop trigger if exists subscription_requests_touch on public.subscription_requests;
create trigger subscription_requests_touch before update on public.subscription_requests
  for each row execute function private.touch_updated_at();

alter table public.subscription_requests enable row level security;
revoke all on table public.subscription_requests from anon, authenticated;
grant select on table public.subscription_requests to authenticated;

drop policy if exists subscription_requests_select on public.subscription_requests;
create policy subscription_requests_select on public.subscription_requests
  for select to authenticated
  using (
    (tenant_id = (select private.active_tenant_id())
     and (select private.current_member_role()) in ('owner', 'admin'))
    or (select private.is_platform_admin())
  );

-- The log gets the same trail the business records get: a plan change is a decision about
-- money and access, and both sides should be able to read who made it.
drop trigger if exists subscriptions_audit on public.subscriptions;
create trigger subscriptions_audit after insert or update or delete on public.subscriptions
  for each row execute function private.audit_row();
drop trigger if exists subscription_requests_audit on public.subscription_requests;
create trigger subscription_requests_audit after insert or update or delete on public.subscription_requests
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------------------
-- 5. Limits
-- ---------------------------------------------------------------------------------------

create or replace function private.enforce_plan_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_used  integer;
begin
  if tg_table_name = 'leads' then
    select p.max_leads into v_limit
    from public.subscriptions s
    join public.plans p on p.code = s.plan_code
    where s.tenant_id = new.tenant_id;

    if v_limit is not null then
      select count(*) into v_used from public.leads l where l.tenant_id = new.tenant_id;
      if v_used >= v_limit then
        raise exception 'plan_limit_leads' using errcode = '53400';
      end if;
    end if;

  elsif tg_table_name = 'memberships' then
    -- Re-inviting an existing member is not a new seat.
    if exists (
      select 1 from public.memberships m
      where m.tenant_id = new.tenant_id and m.user_id = new.user_id
    ) then
      return new;
    end if;

    select p.max_users into v_limit
    from public.subscriptions s
    join public.plans p on p.code = s.plan_code
    where s.tenant_id = new.tenant_id;

    if v_limit is not null then
      select count(*) into v_used
      from public.memberships m
      where m.tenant_id = new.tenant_id and m.status in ('active', 'invited');
      if v_used >= v_limit then
        raise exception 'plan_limit_users' using errcode = '53400';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_plan_limits() from public, anon, authenticated;

drop trigger if exists leads_write_limit on public.leads;
create trigger leads_write_limit before insert on public.leads
  for each row execute function private.enforce_plan_limits();

drop trigger if exists memberships_plan_limit on public.memberships;
create trigger memberships_plan_limit before insert on public.memberships
  for each row execute function private.enforce_plan_limits();

-- ---------------------------------------------------------------------------------------
-- 6. The write gate
-- ---------------------------------------------------------------------------------------

-- Same guard as before (role, viewer, support and money), with one more refusal: a tenant
-- whose trial or paid period has run out may read and export, but not write. The check sits
-- after the "no end user" return, so migrations, seeds and the SQL editor still pass.
create or replace function private.enforce_member_role_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor  uuid := (select auth.uid());
  v_role   text;
  v_kind   text := coalesce(tg_argv[0], 'business');
  v_row    jsonb;
  v_old    jsonb;
  v_money  text[];
  v_tenant uuid;
begin
  if v_actor is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_role := private.current_member_role();

  if v_role is null then
    raise exception 'no_membership' using errcode = '42501';
  end if;

  if v_role = 'viewer' then
    raise exception 'viewer_cannot_write' using errcode = '42501';
  end if;

  v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;

  if not private.subscription_allows_writes(v_tenant) then
    raise exception 'subscription_inactive' using errcode = '53401';
  end if;

  if v_kind = 'money' and v_role = 'support' then
    raise exception 'support_cannot_change_money' using errcode = '42501';
  end if;

  if v_kind = 'business' and v_role = 'support' then
    v_row := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
    v_old := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
    v_money := private.money_fields_changed(v_old, v_row);
    if array_length(v_money, 1) > 0 then
      raise exception 'support_cannot_change_money' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function private.enforce_member_role_write() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 7. Reading the state
-- ---------------------------------------------------------------------------------------

create or replace function public.my_subscription()
returns table (
  tenant_id              uuid,
  plan_code              text,
  status                 text,
  effective_status       text,
  billing_interval       text,
  trial_ends_at          timestamptz,
  current_period_end     timestamptz,
  days_left              integer,
  max_users              integer,
  max_leads              integer,
  used_users             integer,
  used_leads             integer,
  plan_modules           text[],
  price_month_minor      bigint,
  price_year_minor       bigint,
  trial_days             integer,
  cancel_at_period_end   boolean,
  pending_request_id     uuid,
  pending_plan_code      text,
  pending_billing_interval text,
  pending_requested_at   timestamptz,
  pending_note           text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select private.active_tenant_id() as tid
  ),
  s as (
    select sub.* from public.subscriptions sub join me on me.tid = sub.tenant_id
  ),
  p as (
    select pl.* from public.plans pl
    where pl.code = coalesce((select s.plan_code from s), 'pro')
  ),
  eff as (
    select private.effective_subscription_status(
      (select s.status from s),
      (select s.trial_ends_at from s),
      (select s.current_period_end from s)
    ) as status
  ),
  r as (
    select q.* from public.subscription_requests q
    where q.tenant_id = (select tid from me) and q.status = 'pending'
    order by q.requested_at desc
    limit 1
  )
  select
    me.tid,
    p.code,
    coalesce((select s.status from s), 'active'),
    coalesce((select eff.status from eff), 'active'),
    coalesce((select s.billing_interval from s), 'month'),
    (select s.trial_ends_at from s),
    (select s.current_period_end from s),
    case
      when coalesce((select eff.status from eff), 'active') = 'trialing'
        then greatest(0, ceil(extract(epoch from ((select s.trial_ends_at from s) - now())) / 86400))::integer
      when (select s.current_period_end from s) is not null
        then greatest(0, ceil(extract(epoch from ((select s.current_period_end from s) - now())) / 86400))::integer
      else null
    end,
    p.max_users,
    p.max_leads,
    (select count(*)::integer from public.memberships m
      where m.tenant_id = me.tid and m.status in ('active', 'invited')),
    (select count(*)::integer from public.leads l where l.tenant_id = me.tid),
    p.modules,
    p.price_month_minor,
    p.price_year_minor,
    p.trial_days,
    coalesce((select s.cancel_at_period_end from s), false),
    (select r.id from r),
    (select r.plan_code from r),
    (select r.billing_interval from r),
    (select r.requested_at from r),
    (select r.note from r)
  from me
  cross join p
  where me.tid is not null
$$;

revoke all on function public.my_subscription() from public, anon;
grant execute on function public.my_subscription() to authenticated;

create or replace function public.platform_list_tenants()
returns table (
  tenant_id             uuid,
  name                  text,
  slug                  text,
  business_type         text,
  created_at            timestamptz,
  plan_code             text,
  status                text,
  effective_status      text,
  billing_interval      text,
  trial_ends_at         timestamptz,
  current_period_end    timestamptz,
  used_users            integer,
  used_leads            integer,
  max_users             integer,
  max_leads             integer,
  pending_request_id    uuid,
  pending_plan_code     text,
  pending_billing_interval text,
  pending_requested_at  timestamptz,
  pending_note          text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  return query
  select
    t.id,
    t.name,
    t.slug,
    t.business_type,
    t.created_at,
    coalesce(s.plan_code, 'pro'),
    coalesce(s.status, 'active'),
    coalesce(private.effective_subscription_status(s.status, s.trial_ends_at, s.current_period_end), 'active'),
    coalesce(s.billing_interval, 'month'),
    s.trial_ends_at,
    s.current_period_end,
    (select count(*)::integer from public.memberships m
      where m.tenant_id = t.id and m.status in ('active', 'invited')),
    (select count(*)::integer from public.leads l where l.tenant_id = t.id),
    p.max_users,
    p.max_leads,
    r.id,
    r.plan_code,
    r.billing_interval,
    r.requested_at,
    r.note
  from public.tenants t
  left join public.subscriptions s on s.tenant_id = t.id
  left join public.plans p on p.code = coalesce(s.plan_code, 'pro')
  left join public.subscription_requests r
    on r.tenant_id = t.id and r.status = 'pending'
  order by t.created_at desc;
end;
$$;

revoke all on function public.platform_list_tenants() from public, anon;
grant execute on function public.platform_list_tenants() to authenticated;

-- ---------------------------------------------------------------------------------------
-- 8. The two sides of activation
-- ---------------------------------------------------------------------------------------

create or replace function public.request_subscription_change(
  p_plan_code text,
  p_billing_interval text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
  v_id     uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_tenant is null then
    raise exception 'no_tenant' using errcode = '28000';
  end if;
  if v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_billing_interval not in ('month', 'year') then
    raise exception 'unknown_billing_interval' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.plans p where p.code = p_plan_code and p.is_active
  ) then
    raise exception 'unknown_plan' using errcode = '22023';
  end if;

  insert into public.subscription_requests
    (tenant_id, plan_code, billing_interval, note, requested_by)
  values
    (v_tenant, p_plan_code, p_billing_interval, nullif(btrim(coalesce(p_note, '')), ''), v_user)
  on conflict (tenant_id) where status = 'pending'
  do update set
    plan_code = excluded.plan_code,
    billing_interval = excluded.billing_interval,
    note = excluded.note,
    requested_by = excluded.requested_by,
    requested_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.request_subscription_change(text, text, text) from public, anon;
grant execute on function public.request_subscription_change(text, text, text) to authenticated;

create or replace function public.platform_activate_subscription(
  p_tenant uuid,
  p_plan_code text,
  p_billing_interval text,
  p_periods integer,
  p_payment_method text default null,
  p_payment_reference text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price  bigint;
  v_amount bigint;
  v_end    timestamptz;
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;
  if p_billing_interval not in ('month', 'year') then
    raise exception 'unknown_billing_interval' using errcode = '22023';
  end if;
  if p_periods is null or p_periods < 1 or p_periods > 36 then
    raise exception 'invalid_periods' using errcode = '22023';
  end if;
  if p_payment_method is not null
     and p_payment_method not in ('bank_transfer', 'cash', 'wallet', 'other') then
    raise exception 'unknown_payment_method' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tenants t where t.id = p_tenant) then
    raise exception 'tenant_not_found' using errcode = 'P0002';
  end if;

  select case when p_billing_interval = 'year' then p.price_year_minor else p.price_month_minor end
    into v_price
  from public.plans p
  where p.code = p_plan_code and p.is_active;

  if v_price is null then
    raise exception 'unknown_plan' using errcode = '22023';
  end if;

  v_amount := v_price * p_periods;
  v_end := now() + case
    when p_billing_interval = 'year' then make_interval(years => p_periods)
    else make_interval(months => p_periods)
  end;

  insert into public.subscriptions (
    tenant_id, plan_code, billing_interval, status,
    current_period_start, current_period_end,
    activated_at, activated_by,
    payment_method, payment_reference, amount_minor, notes
  ) values (
    p_tenant, p_plan_code, p_billing_interval, 'active',
    now(), v_end,
    now(), (select auth.uid()),
    p_payment_method, nullif(btrim(coalesce(p_payment_reference, '')), ''),
    v_amount, nullif(btrim(coalesce(p_note, '')), '')
  )
  on conflict (tenant_id) do update set
    plan_code = excluded.plan_code,
    billing_interval = excluded.billing_interval,
    status = 'active',
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    activated_at = excluded.activated_at,
    activated_by = excluded.activated_by,
    payment_method = excluded.payment_method,
    payment_reference = excluded.payment_reference,
    amount_minor = excluded.amount_minor,
    notes = excluded.notes,
    cancel_at_period_end = false,
    canceled_at = null,
    trial_ends_at = null;

  update public.subscription_requests
  set status = 'approved',
      resolved_by = (select auth.uid()),
      resolved_at = now()
  where tenant_id = p_tenant and status = 'pending';
end;
$$;

revoke all on function public.platform_activate_subscription(uuid, text, text, integer, text, text, text) from public, anon;
grant execute on function public.platform_activate_subscription(uuid, text, text, integer, text, text, text) to authenticated;

create or replace function public.platform_set_subscription_status(
  p_tenant uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;
  if p_status not in ('past_due', 'canceled') then
    raise exception 'unknown_subscription_status' using errcode = '22023';
  end if;

  if p_status = 'past_due' then
    update public.subscriptions
    set status = 'past_due',
        current_period_end = case
          when current_period_end is null or current_period_end < now() then now() + interval '7 days'
          else current_period_end
        end,
        notes = coalesce(nullif(btrim(coalesce(p_note, '')), ''), notes)
    where tenant_id = p_tenant;
  else
    update public.subscriptions
    set status = 'canceled',
        canceled_at = now(),
        notes = coalesce(nullif(btrim(coalesce(p_note, '')), ''), notes)
    where tenant_id = p_tenant;
  end if;
end;
$$;

revoke all on function public.platform_set_subscription_status(uuid, text, text) from public, anon;
grant execute on function public.platform_set_subscription_status(uuid, text, text) to authenticated;

create or replace function public.platform_reject_request(
  p_request uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  update public.subscription_requests
  set status = 'rejected',
      resolved_by = (select auth.uid()),
      resolved_at = now(),
      resolution_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_request and status = 'pending';

  if not found then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.platform_reject_request(uuid, text) from public, anon;
grant execute on function public.platform_reject_request(uuid, text) to authenticated;

create or replace function public.platform_save_plan(
  p_code text,
  p_price_month_minor bigint,
  p_price_year_minor bigint,
  p_max_users integer,
  p_max_leads integer,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;
  if p_price_month_minor is null or p_price_month_minor < 0
     or p_price_year_minor is null or p_price_year_minor < 0 then
    raise exception 'invalid_price' using errcode = '22023';
  end if;
  if p_max_users is not null and p_max_users < 1 then
    raise exception 'invalid_limit' using errcode = '22023';
  end if;
  if p_max_leads is not null and p_max_leads < 1 then
    raise exception 'invalid_limit' using errcode = '22023';
  end if;

  update public.plans
  set price_month_minor = p_price_month_minor,
      price_year_minor = p_price_year_minor,
      max_users = p_max_users,
      max_leads = p_max_leads,
      is_active = coalesce(p_is_active, is_active)
  where code = p_code;

  if not found then
    raise exception 'unknown_plan' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.platform_save_plan(text, bigint, bigint, integer, integer, boolean) from public, anon;
grant execute on function public.platform_save_plan(text, bigint, bigint, integer, integer, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 9. Signup picks the plan
-- ---------------------------------------------------------------------------------------

-- The two-argument form is dropped, not overloaded: a two-argument call resolves to this
-- function's default for the plan, so the build that is live before this slice keeps working
-- while the new one starts sending a plan.
drop function if exists public.create_tenant(text, text);

create or replace function public.create_tenant(
  p_name text,
  p_business_type text default 'other',
  p_plan_code text default 'growth'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
  v_days   integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_business_type is null
     or p_business_type not in (
       'real_estate', 'software', 'trading', 'services', 'contracting', 'education', 'other'
     ) then
    raise exception 'unknown_business_type' using errcode = '22023';
  end if;

  select p.trial_days into v_days
  from public.plans p
  where p.code = p_plan_code and p.is_active;

  if v_days is null then
    raise exception 'unknown_plan' using errcode = '22023';
  end if;

  if exists (select 1 from public.memberships m
              where m.user_id = v_user and m.status = 'active') then
    raise exception 'already_in_tenant' using errcode = '23505';
  end if;

  insert into public.tenants (name, slug, business_type)
  values (btrim(p_name), 't-' || replace(gen_random_uuid()::text, '-', ''), p_business_type)
  returning id into v_tenant;

  insert into public.memberships (tenant_id, user_id, role, status)
  values (v_tenant, v_user, 'owner', 'active');

  -- The trigger already opened a trial on the default plan; this stores the plan the person
  -- actually picked and the trial length that plan carries.
  update public.subscriptions
  set plan_code = p_plan_code,
      trial_ends_at = now() + make_interval(days => v_days)
  where tenant_id = v_tenant;

  return v_tenant;
end;
$$;

revoke all on function public.create_tenant(text, text, text) from public, anon;
grant execute on function public.create_tenant(text, text, text) to authenticated;
