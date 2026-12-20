-- Commissions, the project library, and dormant leads.
--
-- A brokerage does not own what it sells: it sells a developer's units on a commission.
-- Three things follow from that, and this migration is the schema for all three.
--
-- 1. COMMISSIONS. A deal carries one commission (one row per deal), with the rate it was
--    agreed at and the amount that rate produces on the deal's value. The amount is
--    computed by the database, never by the client, with the same round-half-up integer
--    arithmetic the invoice triggers use:
--
--      expected_minor = round_half_up(base_minor * rate_bp, 10000)
--
--    The commission is split between agents in commission_shares, one row per agent with
--    a share in basis points. Each share's amount is recomputed whenever the commission
--    changes, and the last share carries the rounding remainder so the shares always add
--    up to the commission exactly. A deal amount change re-runs the same arithmetic, so
--    the commission, the shares and the deal can never disagree.
--
--    The rate defaults from the project (projects.commission_rate_bp) and can be
--    overridden per deal. The project defaults from the deal's unit when the commission
--    does not name one, so the commission lands on the right project without the client
--    having to say so.
--
-- 2. PROJECT LIBRARY. A project gains what an agent needs in front of a customer: the
--    developer company, the broker commission rate, the notes agents work from, a price
--    list per unit type, the payment plans on offer, and the material (brochure, price
--    list, floor plans, video) as rows with a link. Units already live in `units`; this
--    migration does not duplicate them.
--
-- 3. DORMANT LEADS. A contact attempt is an activity; this migration gives activities an
--    `outcome` so the last attempt says what happened, and adds the tenant's quiet-days
--    setting plus two RPCs: one that lists the leads nobody has touched, one that logs an
--    attempt with its outcome in a single call. Nothing sends a message: this is a work
--    list.
--
-- Tenancy, grants, policies and the role guard follow the house pattern: every table has
-- tenant_id with the policy-checked default, RLS in the same migration, grants that travel
-- with the policies, and a pgTAP file under supabase/tests.
--
-- Visibility decision, taken once here: owner, admin and viewer read every commission in
-- the tenant; sales and support read only the commissions they hold a share in. Writing a
-- commission is the owner/admin's, or the sales agent who owns the deal. This is what
-- "an agent sees their own commissions, an owner sees the team" means in SQL.

-- ---------------------------------------------------------------------------------------
-- 0. Shared arithmetic
-- ---------------------------------------------------------------------------------------

-- The invoice slices' rounding rule, named once: (a + b/2) / b in bigint integer division
-- with an even denominator, so the result is exact to the piastre and never a float.
create or replace function private.round_half_up(p_numerator bigint, p_denominator bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
           when p_numerator is null or p_denominator is null or p_denominator <= 0 then 0
           else (greatest(p_numerator, 0) + p_denominator / 2) / p_denominator
         end
$$;

revoke all on function private.round_half_up(bigint, bigint) from public, anon, authenticated;

create or replace function private.commission_expected_minor(p_base_minor bigint, p_rate_bp integer)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select private.round_half_up(greatest(coalesce(p_base_minor, 0), 0) * greatest(coalesce(p_rate_bp, 0), 0), 10000)
$$;

revoke all on function private.commission_expected_minor(bigint, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 1. The project library
-- ---------------------------------------------------------------------------------------

-- The broker's own terms on the project: who develops it, what it pays, and the notes an
-- agent works from on the phone.
alter table public.projects
  add column if not exists developer_company_id uuid references public.companies(id) on delete set null,
  add column if not exists commission_rate_bp integer not null default 250
    check (commission_rate_bp between 0 and 10000),
  add column if not exists broker_notes text;

create index if not exists projects_developer_company_idx
  on public.projects (developer_company_id);

-- A project may only name a developer company of its own tenant. The column is a plain
-- foreign key, so the tenant is checked here rather than by a composite key.
create or replace function private.projects_check_developer_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.developer_company_id is not null then
    if not exists (
      select 1 from public.companies c
      where c.id = new.developer_company_id
        and c.tenant_id = new.tenant_id
    ) then
      raise exception 'company_not_in_tenant' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.projects_check_developer_tenant() from public, anon, authenticated;

drop trigger if exists projects_developer_tenant on public.projects;
create trigger projects_developer_tenant
  before insert or update of developer_company_id, tenant_id on public.projects
  for each row execute function private.projects_check_developer_tenant();

-- 1.1 Price list per unit type ---------------------------------------------------------

create table public.project_unit_types (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null default private.current_tenant_id()
                         references public.tenants(id) on delete cascade,
  project_id           uuid not null,
  name                 text not null check (char_length(btrim(name)) between 1 and 80),
  unit_type            text not null default 'residential'
                         check (unit_type in ('residential', 'commercial', 'administrative')),
  bedrooms             integer check (bedrooms is null or bedrooms between 0 and 20),
  area_from_sqm        numeric(10, 2) check (area_from_sqm is null or area_from_sqm > 0),
  area_to_sqm          numeric(10, 2) check (area_to_sqm is null or area_to_sqm > 0),
  price_from_minor     bigint not null default 0 check (price_from_minor >= 0),
  price_per_sqm_minor  bigint check (price_per_sqm_minor is null or price_per_sqm_minor >= 0),
  notes                text,
  position             integer not null default 10 check (position between 0 and 10000),
  created_by           uuid not null default auth.uid() references auth.users(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (area_to_sqm is null or area_from_sqm is null or area_to_sqm >= area_from_sqm)
);

alter table public.project_unit_types
  add constraint project_unit_types_id_tenant_key unique (id, tenant_id),
  add constraint project_unit_types_project_same_tenant
    foreign key (project_id, tenant_id)
    references public.projects (id, tenant_id) on delete cascade;

create index project_unit_types_project_idx
  on public.project_unit_types (tenant_id, project_id, position);

alter table public.project_unit_types enable row level security;
revoke all on table public.project_unit_types from anon, authenticated;
grant select, insert, update, delete on table public.project_unit_types to authenticated;

create policy project_unit_types_select on public.project_unit_types
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy project_unit_types_insert on public.project_unit_types
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_business()));

create policy project_unit_types_update on public.project_unit_types
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy project_unit_types_delete on public.project_unit_types
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()));

create trigger project_unit_types_tenant_immutable
  before update of tenant_id on public.project_unit_types
  for each row execute function private.reject_tenant_change();
create trigger project_unit_types_touch
  before update on public.project_unit_types
  for each row execute function private.touch_updated_at();
create trigger project_unit_types_role_guard
  before insert or update or delete on public.project_unit_types
  for each row execute function private.enforce_member_role_write('business');

-- 1.2 Payment plans on offer -----------------------------------------------------------

create table public.project_payment_plans (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null default private.current_tenant_id()
                          references public.tenants(id) on delete cascade,
  project_id            uuid not null,
  name                  text not null check (char_length(btrim(name)) between 1 and 120),
  down_payment_bp       integer not null default 1000
                          check (down_payment_bp between 0 and 10000),
  years                 integer not null default 5 check (years between 1 and 15),
  installments_per_year integer not null default 4
                          check (installments_per_year between 1 and 12),
  notes                 text,
  position              integer not null default 10 check (position between 0 and 10000),
  created_by            uuid not null default auth.uid() references auth.users(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

alter table public.project_payment_plans
  add constraint project_payment_plans_id_tenant_key unique (id, tenant_id),
  add constraint project_payment_plans_project_same_tenant
    foreign key (project_id, tenant_id)
    references public.projects (id, tenant_id) on delete cascade;

create index project_payment_plans_project_idx
  on public.project_payment_plans (tenant_id, project_id, position);

alter table public.project_payment_plans enable row level security;
revoke all on table public.project_payment_plans from anon, authenticated;
grant select, insert, update, delete on table public.project_payment_plans to authenticated;

create policy project_payment_plans_select on public.project_payment_plans
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy project_payment_plans_insert on public.project_payment_plans
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_business()));

create policy project_payment_plans_update on public.project_payment_plans
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy project_payment_plans_delete on public.project_payment_plans
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()));

create trigger project_payment_plans_tenant_immutable
  before update of tenant_id on public.project_payment_plans
  for each row execute function private.reject_tenant_change();
create trigger project_payment_plans_touch
  before update on public.project_payment_plans
  for each row execute function private.touch_updated_at();
create trigger project_payment_plans_role_guard
  before insert or update or delete on public.project_payment_plans
  for each row execute function private.enforce_member_role_write('business');

-- 1.3 Material agents hand out ---------------------------------------------------------

create table public.project_materials (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null default private.current_tenant_id()
               references public.tenants(id) on delete cascade,
  project_id uuid not null,
  title      text not null check (char_length(btrim(title)) between 1 and 160),
  kind       text not null default 'link'
               check (kind in ('brochure', 'price_list', 'floor_plan', 'video', 'link')),
  url        text not null check (char_length(btrim(url)) between 1 and 1000
                                  and btrim(url) ~ '^https?://'),
  position   integer not null default 10 check (position between 0 and 10000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.project_materials
  add constraint project_materials_id_tenant_key unique (id, tenant_id),
  add constraint project_materials_project_same_tenant
    foreign key (project_id, tenant_id)
    references public.projects (id, tenant_id) on delete cascade;

create index project_materials_project_idx
  on public.project_materials (tenant_id, project_id, position);

alter table public.project_materials enable row level security;
revoke all on table public.project_materials from anon, authenticated;
grant select, insert, update, delete on table public.project_materials to authenticated;

create policy project_materials_select on public.project_materials
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy project_materials_insert on public.project_materials
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_business()));

create policy project_materials_update on public.project_materials
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy project_materials_delete on public.project_materials
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_business()));

create trigger project_materials_tenant_immutable
  before update of tenant_id on public.project_materials
  for each row execute function private.reject_tenant_change();
create trigger project_materials_touch
  before update on public.project_materials
  for each row execute function private.touch_updated_at();
create trigger project_materials_role_guard
  before insert or update or delete on public.project_materials
  for each row execute function private.enforce_member_role_write('business');

-- ---------------------------------------------------------------------------------------
-- 2. Commissions
-- ---------------------------------------------------------------------------------------

create table public.deal_commissions (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  deal_id        uuid not null unique references public.deals(id) on delete cascade,
  project_id     uuid,
  rate_bp        integer check (rate_bp between 0 and 10000),
  base_minor     bigint not null default 0 check (base_minor >= 0),
  expected_minor bigint not null default 0 check (expected_minor >= 0),
  status         text not null default 'expected'
                   check (status in ('expected', 'due', 'paid')),
  due_date       date,
  paid_date      date,
  reference      text,
  notes          text,
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (paid_date is null or due_date is null or paid_date >= due_date)
);

alter table public.deal_commissions
  add constraint deal_commissions_id_tenant_key unique (id, tenant_id);

-- A single-column key: deleting a project clears the commission's project without
-- touching the tenant. The tenant of the project is checked by the trigger below.
alter table public.deal_commissions
  add constraint deal_commissions_project_fkey
    foreign key (project_id) references public.projects(id) on delete set null;

create index deal_commissions_tenant_status_idx
  on public.deal_commissions (tenant_id, status);
create index deal_commissions_tenant_due_idx
  on public.deal_commissions (tenant_id, due_date);
create index deal_commissions_tenant_project_idx
  on public.deal_commissions (tenant_id, project_id);
create index deal_commissions_tenant_paid_idx
  on public.deal_commissions (tenant_id, paid_date);

-- The deal is another slice's table with no composite key, so its tenant is checked here.
-- The project falls back to the project of the deal's unit, and the rate to the project's
-- broker rate, before the amount is computed. One place, so the deal form, the commission
-- screen and a direct API call all produce the same row.
create or replace function private.deal_commissions_prepare()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount  bigint;
  v_project uuid;
  v_rate    integer;
begin
  select d.amount_minor
    into v_amount
  from public.deals d
  where d.id = new.deal_id
    and d.tenant_id = new.tenant_id;

  if v_amount is null then
    raise exception 'deal_not_in_tenant' using errcode = '42501';
  end if;

  if new.project_id is null then
    select u.project_id
      into new.project_id
    from public.units u
    where u.deal_id = new.deal_id
      and u.tenant_id = new.tenant_id
    limit 1;
  else
    select p.id
      into v_project
    from public.projects p
    where p.id = new.project_id
      and p.tenant_id = new.tenant_id;

    if v_project is null then
      raise exception 'project_not_in_tenant' using errcode = '42501';
    end if;
  end if;

  -- A null rate is "use the project's rate"; zero is a real override.
  if new.rate_bp is null then
    select p.commission_rate_bp into v_rate
    from public.projects p
    where p.id = new.project_id
      and p.tenant_id = new.tenant_id;
    new.rate_bp := coalesce(v_rate, 0);
  end if;

  new.base_minor := v_amount;
  new.expected_minor := private.commission_expected_minor(v_amount, new.rate_bp);

  -- The status carries its own dates so a move from due to paid cannot forget one.
  if new.status in ('due', 'paid') and new.due_date is null then
    new.due_date := (now() at time zone 'Africa/Cairo')::date;
  end if;
  if new.status = 'paid' and new.paid_date is null then
    new.paid_date := (now() at time zone 'Africa/Cairo')::date;
  end if;
  if new.status <> 'paid' then
    new.paid_date := null;
  end if;

  return new;
end;
$$;

revoke all on function private.deal_commissions_prepare() from public, anon, authenticated;

-- The status only moves forward: expected -> due -> paid, and expected -> paid when the
-- developer pays without a separate confirmation. A paid commission cannot go back.
create or replace function private.deal_commissions_status_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not (
      (old.status = 'expected' and new.status in ('due', 'paid'))
      or (old.status = 'due' and new.status = 'paid')
    ) then
      raise exception 'commission_status_cannot_go_back' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.deal_commissions_status_guard() from public, anon, authenticated;

alter table public.deal_commissions enable row level security;
revoke all on table public.deal_commissions from anon, authenticated;
grant select, insert, update, delete on table public.deal_commissions to authenticated;

-- 2.1 The split ------------------------------------------------------------------------

create table public.commission_shares (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null default private.current_tenant_id()
                  references public.tenants(id) on delete cascade,
  commission_id uuid not null,
  agent_id      uuid not null references auth.users(id) on delete cascade,
  share_bp      integer not null check (share_bp between 1 and 10000),
  amount_minor  bigint not null default 0 check (amount_minor >= 0),
  position      integer not null default 10 check (position between 0 and 10000),
  created_by    uuid not null default auth.uid() references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (commission_id, agent_id)
);

alter table public.commission_shares
  add constraint commission_shares_id_tenant_key unique (id, tenant_id),
  add constraint commission_shares_commission_same_tenant
    foreign key (commission_id, tenant_id)
    references public.deal_commissions (id, tenant_id) on delete cascade;

create index commission_shares_commission_idx
  on public.commission_shares (commission_id, position);
create index commission_shares_agent_idx
  on public.commission_shares (tenant_id, agent_id);

-- The role-aware readers, as security definer helpers so a policy can ask about another
-- table without re-entering RLS and without recursion between commissions and shares.
create or replace function private.commission_shared_with_me(p_commission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.commission_shares s
    where s.commission_id = p_commission_id
      and s.tenant_id = (select private.active_tenant_id())
      and s.agent_id = (select auth.uid())
  )
$$;

create or replace function private.commission_writable_by_me(p_deal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.deals d
    where d.id = p_deal_id
      and d.tenant_id = (select private.active_tenant_id())
      and d.owner_id = (select auth.uid())
  )
$$;

revoke all on function private.commission_shared_with_me(uuid) from public, anon;
revoke all on function private.commission_writable_by_me(uuid) from public, anon;
grant execute on function private.commission_shared_with_me(uuid) to authenticated;
grant execute on function private.commission_writable_by_me(uuid) to authenticated;

create policy deal_commissions_select on public.deal_commissions
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (
           (select private.current_member_role()) in ('owner', 'admin', 'viewer')
           or private.commission_shared_with_me(id)
         ));

create policy deal_commissions_insert on public.deal_commissions
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_money())
              and (
                (select private.current_member_role()) in ('owner', 'admin')
                or private.commission_writable_by_me(deal_id)
              ));

create policy deal_commissions_update on public.deal_commissions
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_money())
         and (
           (select private.current_member_role()) in ('owner', 'admin')
           or private.commission_writable_by_me(deal_id)
         ))
  with check (tenant_id = (select private.active_tenant_id()));

create policy deal_commissions_delete on public.deal_commissions
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create trigger deal_commissions_tenant_immutable
  before update of tenant_id on public.deal_commissions
  for each row execute function private.reject_tenant_change();
create trigger deal_commissions_touch
  before update on public.deal_commissions
  for each row execute function private.touch_updated_at();
create trigger deal_commissions_prepare
  before insert or update of deal_id, project_id, rate_bp, status
  on public.deal_commissions
  for each row execute function private.deal_commissions_prepare();
create trigger deal_commissions_status_guard
  before update of status on public.deal_commissions
  for each row execute function private.deal_commissions_status_guard();
create trigger deal_commissions_role_guard
  before insert or update or delete on public.deal_commissions
  for each row execute function private.enforce_member_role_write('money');
create trigger deal_commissions_audit
  after insert or update or delete on public.deal_commissions
  for each row execute function private.audit_row();

-- The shares may not promise more than the whole commission, and the agent must be an
-- active member of this tenant.
create or replace function private.commission_shares_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_taken integer;
begin
  if not exists (
    select 1 from public.memberships m
    where m.tenant_id = new.tenant_id
      and m.user_id = new.agent_id
      and m.status = 'active'
  ) then
    raise exception 'agent_not_in_tenant' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.deal_commissions c
    where c.id = new.commission_id
      and c.tenant_id = new.tenant_id
  ) then
    raise exception 'commission_not_in_tenant' using errcode = '42501';
  end if;

  select coalesce(sum(s.share_bp), 0)
    into v_taken
  from public.commission_shares s
  where s.commission_id = new.commission_id
    and s.tenant_id = new.tenant_id
    and s.id is distinct from new.id;

  if v_taken + new.share_bp > 10000 then
    raise exception 'commission_shares_exceed_the_commission' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.commission_shares_guard() from public, anon, authenticated;

-- Recompute every share of one commission from its expected amount. The last share takes
-- the rounding remainder when the shares total 100%, so the split adds up to the piastre.
create or replace function private.recalc_commission_shares(p_commission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected bigint;
begin
  select c.expected_minor
    into v_expected
  from public.deal_commissions c
  where c.id = p_commission_id;

  if v_expected is null then
    return;
  end if;

  with shares as (
    select s.id,
           s.share_bp,
           row_number() over (order by s.position, s.created_at, s.id) as rn,
           count(*) over () as total_rows,
           sum(s.share_bp) over () as total_bp
    from public.commission_shares s
    where s.commission_id = p_commission_id
  ),
  computed as (
    select id,
           rn,
           case
             when rn = total_rows and total_bp = 10000 then null
             else private.round_half_up(v_expected * share_bp, 10000)
           end as amount_minor
    from shares
  ),
  final as (
    select id,
           coalesce(
             amount_minor,
             v_expected - coalesce(
               sum(amount_minor) over (order by rn rows between unbounded preceding and 1 preceding),
               0
             )
           ) as amount_minor
    from computed
  )
  update public.commission_shares s
     set amount_minor = f.amount_minor
    from final f
   where s.id = f.id
     and s.amount_minor is distinct from f.amount_minor;
end;
$$;

revoke all on function private.recalc_commission_shares(uuid) from public, anon, authenticated;

create or replace function private.commission_shares_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.recalc_commission_shares(
    case when tg_op = 'DELETE' then old.commission_id else new.commission_id end
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function private.commission_shares_after_change() from public, anon, authenticated;

-- A commission's own amount change re-splits its shares.
create or replace function private.deal_commissions_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.expected_minor is distinct from old.expected_minor then
    perform private.recalc_commission_shares(new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.deal_commissions_after_change() from public, anon, authenticated;

-- A deal whose value moves carries its commission and split with it.
create or replace function private.deals_resync_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.deal_commissions c
     set base_minor = new.amount_minor,
         expected_minor = private.commission_expected_minor(new.amount_minor, c.rate_bp)
   where c.deal_id = new.id
     and c.tenant_id = new.tenant_id
     and (c.base_minor is distinct from new.amount_minor
          or c.expected_minor is distinct from private.commission_expected_minor(new.amount_minor, c.rate_bp));
  return new;
end;
$$;

revoke all on function private.deals_resync_commission() from public, anon, authenticated;

alter table public.commission_shares enable row level security;
revoke all on table public.commission_shares from anon, authenticated;
grant select, insert, update, delete on table public.commission_shares to authenticated;

create policy commission_shares_select on public.commission_shares
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (
           (select private.current_member_role()) in ('owner', 'admin', 'viewer')
           or agent_id = (select auth.uid())
         ));

create policy commission_shares_insert on public.commission_shares
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_money())
              and exists (
                select 1 from public.deal_commissions c
                where c.id = commission_id
                  and c.tenant_id = (select private.active_tenant_id())
                  and (
                    (select private.current_member_role()) in ('owner', 'admin')
                    or private.commission_writable_by_me(c.deal_id)
                  )
              ));

create policy commission_shares_update on public.commission_shares
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_money())
         and exists (
           select 1 from public.deal_commissions c
           where c.id = commission_id
             and c.tenant_id = (select private.active_tenant_id())
             and (
               (select private.current_member_role()) in ('owner', 'admin')
               or private.commission_writable_by_me(c.deal_id)
             )
         ))
  with check (tenant_id = (select private.active_tenant_id()));

create policy commission_shares_delete on public.commission_shares
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.can_write_money())
         and exists (
           select 1 from public.deal_commissions c
           where c.id = commission_id
             and c.tenant_id = (select private.active_tenant_id())
             and (
               (select private.current_member_role()) in ('owner', 'admin')
               or private.commission_writable_by_me(c.deal_id)
             )
         ));

create trigger commission_shares_tenant_immutable
  before update of tenant_id on public.commission_shares
  for each row execute function private.reject_tenant_change();
create trigger commission_shares_touch
  before update on public.commission_shares
  for each row execute function private.touch_updated_at();
create trigger commission_shares_guard
  before insert or update of commission_id, agent_id, share_bp, tenant_id
  on public.commission_shares
  for each row execute function private.commission_shares_guard();
create trigger commission_shares_role_guard
  before insert or update or delete on public.commission_shares
  for each row execute function private.enforce_member_role_write('money');
create trigger commission_shares_recalc
  after insert or update of share_bp, position or delete on public.commission_shares
  for each row execute function private.commission_shares_after_change();
create trigger deal_commissions_recalc
  after update of expected_minor on public.deal_commissions
  for each row execute function private.deal_commissions_after_change();

-- The deal trigger lives on the deals table; it is created here because the commission
-- table is this migration's.
drop trigger if exists deals_resync_commission on public.deals;
create trigger deals_resync_commission
  after update of amount_minor on public.deals
  for each row execute function private.deals_resync_commission();

-- 2.2 The numbers the screen reads -----------------------------------------------------

-- One row per commission, with its project and its split, paged in the database. The month
-- filter follows the commission's own calendar: the due date when it has one, otherwise the
-- paid date, otherwise the day it was created.
create or replace function public.commission_rows(
  p_month   date default null,
  p_agent   uuid default null,
  p_project uuid default null,
  p_limit   integer default 100,
  p_offset  integer default 0
)
returns table (
  id             uuid,
  deal_id        uuid,
  deal_title     text,
  project_id     uuid,
  project_name   text,
  rate_bp        integer,
  base_minor     bigint,
  expected_minor bigint,
  status         text,
  due_date       date,
  paid_date      date,
  reference      text,
  shares         jsonb,
  total_count    bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_limit  integer := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_from   date := case when p_month is null then null else date_trunc('month', p_month)::date end;
  v_to     date := case when p_month is null then null else (date_trunc('month', p_month) + interval '1 month')::date end;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  with visible as (
    select c.*
    from public.deal_commissions c
    where c.tenant_id = v_tenant
      and (v_from is null or (
        coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) >= v_from
        and coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) < v_to
      ))
      and (p_project is null or c.project_id = p_project)
      and (
        v_role in ('owner', 'admin', 'viewer')
        or private.commission_shared_with_me(c.id)
      )
      and (p_agent is null or exists (
        select 1 from public.commission_shares s
        where s.commission_id = c.id and s.agent_id = p_agent
      ))
  )
  select v.id,
         v.deal_id,
         d.title,
         v.project_id,
         p.name,
         v.rate_bp,
         v.base_minor,
         v.expected_minor,
         v.status,
         v.due_date,
         v.paid_date,
         v.reference,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', s.id,
                    'agent_id', s.agent_id,
                    'share_bp', s.share_bp,
                    'amount_minor', s.amount_minor
                  ) order by s.position, s.created_at)
           from public.commission_shares s
           where s.commission_id = v.id
         ), '[]'::jsonb),
         count(*) over ()
  from visible v
  join public.deals d on d.id = v.deal_id
  left join public.projects p on p.id = v.project_id
  order by coalesce(v.due_date, v.paid_date, (v.created_at at time zone 'Africa/Cairo')::date) asc,
           v.id
  limit v_limit
  offset v_offset;
end;
$$;

revoke all on function public.commission_rows(date, uuid, uuid, integer, integer) from public, anon;
grant execute on function public.commission_rows(date, uuid, uuid, integer, integer) to authenticated;

create or replace function public.commission_totals(
  p_month   date default null,
  p_agent   uuid default null,
  p_project uuid default null
)
returns table (
  expected_minor bigint,
  due_minor      bigint,
  paid_minor     bigint,
  deals_count    bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_from   date := case when p_month is null then null else date_trunc('month', p_month)::date end;
  v_to     date := case when p_month is null then null else (date_trunc('month', p_month) + interval '1 month')::date end;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select coalesce(sum(c.expected_minor) filter (where c.status = 'expected'), 0)::bigint,
         coalesce(sum(c.expected_minor) filter (where c.status = 'due'), 0)::bigint,
         coalesce(sum(c.expected_minor) filter (where c.status = 'paid'), 0)::bigint,
         count(*)::bigint
  from public.deal_commissions c
  where c.tenant_id = v_tenant
    and (v_from is null or (
      coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) >= v_from
      and coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) < v_to
    ))
    and (p_project is null or c.project_id = p_project)
    and (v_role in ('owner', 'admin', 'viewer') or private.commission_shared_with_me(c.id))
    and (p_agent is null or exists (
      select 1 from public.commission_shares s
      where s.commission_id = c.id and s.agent_id = p_agent
    ));
end;
$$;

revoke all on function public.commission_totals(date, uuid, uuid) from public, anon;
grant execute on function public.commission_totals(date, uuid, uuid) to authenticated;

create or replace function public.commission_by_agent(
  p_month   date default null,
  p_project uuid default null
)
returns table (
  agent_id       uuid,
  expected_minor bigint,
  due_minor      bigint,
  paid_minor     bigint,
  deals_count    bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_from   date := case when p_month is null then null else date_trunc('month', p_month)::date end;
  v_to     date := case when p_month is null then null else (date_trunc('month', p_month) + interval '1 month')::date end;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select s.agent_id,
         coalesce(sum(s.amount_minor) filter (where c.status = 'expected'), 0)::bigint,
         coalesce(sum(s.amount_minor) filter (where c.status = 'due'), 0)::bigint,
         coalesce(sum(s.amount_minor) filter (where c.status = 'paid'), 0)::bigint,
         count(distinct c.id)::bigint
  from public.commission_shares s
  join public.deal_commissions c on c.id = s.commission_id
  where s.tenant_id = v_tenant
    and (v_from is null or (
      coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) >= v_from
      and coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) < v_to
    ))
    and (p_project is null or c.project_id = p_project)
    and (v_role in ('owner', 'admin', 'viewer') or s.agent_id = (select auth.uid()))
  group by s.agent_id
  order by 2 desc, 3 desc;
end;
$$;

revoke all on function public.commission_by_agent(date, uuid) from public, anon;
grant execute on function public.commission_by_agent(date, uuid) to authenticated;

create or replace function public.commission_by_project(
  p_month date default null,
  p_agent uuid default null
)
returns table (
  project_id     uuid,
  project_name   text,
  expected_minor bigint,
  due_minor      bigint,
  paid_minor     bigint,
  deals_count    bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_from   date := case when p_month is null then null else date_trunc('month', p_month)::date end;
  v_to     date := case when p_month is null then null else (date_trunc('month', p_month) + interval '1 month')::date end;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select c.project_id,
         p.name,
         coalesce(sum(c.expected_minor) filter (where c.status = 'expected'), 0)::bigint,
         coalesce(sum(c.expected_minor) filter (where c.status = 'due'), 0)::bigint,
         coalesce(sum(c.expected_minor) filter (where c.status = 'paid'), 0)::bigint,
         count(*)::bigint
  from public.deal_commissions c
  left join public.projects p on p.id = c.project_id
  where c.tenant_id = v_tenant
    and (v_from is null or (
      coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) >= v_from
      and coalesce(c.due_date, c.paid_date, (c.created_at at time zone 'Africa/Cairo')::date) < v_to
    ))
    and (v_role in ('owner', 'admin', 'viewer') or private.commission_shared_with_me(c.id))
    and (p_agent is null or exists (
      select 1 from public.commission_shares s
      where s.commission_id = c.id and s.agent_id = p_agent
    ))
  group by c.project_id, p.name
  order by 3 desc, 4 desc;
end;
$$;

revoke all on function public.commission_by_project(date, uuid) from public, anon;
grant execute on function public.commission_by_project(date, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Dormant leads
-- ---------------------------------------------------------------------------------------

-- What a contact attempt ended with. Null stays legal: a note or a task is not a call.
alter table public.activities
  add column if not exists outcome text
    check (outcome is null or outcome in (
      'answered', 'no_answer', 'busy', 'wrong_number',
      'callback', 'meeting', 'not_interested'
    ));

create index if not exists activities_lead_contact_idx
  on public.activities (tenant_id, lead_id, created_at desc)
  where kind in ('call', 'whatsapp', 'meeting', 'email');

create table public.dormant_lead_settings (
  tenant_id  uuid primary key references public.tenants(id) on delete cascade,
  days       integer not null default 14 check (days between 1 and 365),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.dormant_lead_settings enable row level security;
revoke all on table public.dormant_lead_settings from anon, authenticated;
grant select, insert, update on table public.dormant_lead_settings to authenticated;

create policy dormant_lead_settings_select on public.dormant_lead_settings
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy dormant_lead_settings_insert on public.dormant_lead_settings
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) in ('owner', 'admin'));

create policy dormant_lead_settings_update on public.dormant_lead_settings
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

-- The quiet list. An agent sees their own leads; an owner or admin sees the team, and may
-- narrow to one agent. A lead leaves the list the moment a contact activity is logged,
-- because the last contact moves with it.
create or replace function public.dormant_leads(
  p_days  integer default null,
  p_agent uuid default null
)
returns table (
  lead_id          uuid,
  name             text,
  phone            text,
  status           text,
  owner_id         uuid,
  last_contact_at  timestamptz,
  last_kind        text,
  last_outcome     text,
  days_quiet       integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_days   integer;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select coalesce(p_days, (select s.days from public.dormant_lead_settings s where s.tenant_id = v_tenant), 14)
    into v_days;
  v_days := least(greatest(coalesce(v_days, 14), 1), 365);

  return query
  select l.id,
         l.name,
         l.phone,
         l.status,
         l.owner_id,
         coalesce(lc.created_at, l.created_at),
         lc.kind,
         lc.outcome,
         greatest(
           0,
           floor(extract(epoch from (now() - coalesce(lc.created_at, l.created_at))) / 86400)::integer
         )
  from public.leads l
  left join lateral (
    select a.created_at, a.kind, a.outcome
    from public.activities a
    where a.tenant_id = v_tenant
      and a.lead_id = l.id
      and a.kind in ('call', 'whatsapp', 'meeting', 'email')
    order by a.created_at desc
    limit 1
  ) lc on true
  where l.tenant_id = v_tenant
    and l.converted_contact_id is null
    and l.status in ('new', 'contacted', 'qualified')
    and coalesce(lc.created_at, l.created_at) <= now() - make_interval(days => v_days)
    and (
      v_role in ('owner', 'admin')
      or l.owner_id = (select auth.uid())
    )
    and (p_agent is null or l.owner_id = p_agent)
  order by coalesce(lc.created_at, l.created_at) asc, l.name asc;
end;
$$;

revoke all on function public.dormant_leads(integer, uuid) from public, anon;
grant execute on function public.dormant_leads(integer, uuid) to authenticated;

-- One tap: the attempt and its outcome land in the log together, and the lead is marked
-- contacted so the list, the board and the record agree. The subject is the caller's copy
-- from the dictionary; the database does not invent user-facing text.
create or replace function public.log_lead_contact(
  p_lead_id uuid,
  p_outcome text,
  p_subject text,
  p_kind    text default 'call',
  p_note    text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_lead   record;
  v_id     uuid;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_role not in ('owner', 'admin', 'sales', 'support') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_outcome is null or p_outcome not in (
    'answered', 'no_answer', 'busy', 'wrong_number', 'callback', 'meeting', 'not_interested'
  ) then
    raise exception 'unknown_outcome' using errcode = '23514';
  end if;

  if p_kind is null or p_kind not in ('call', 'whatsapp', 'meeting', 'email') then
    raise exception 'unknown_contact_kind' using errcode = '23514';
  end if;

  if p_subject is null or char_length(btrim(p_subject)) not between 1 and 200 then
    raise exception 'subject_required' using errcode = '23514';
  end if;

  select l.id, l.status into v_lead
  from public.leads l
  where l.id = p_lead_id
    and l.tenant_id = v_tenant;

  if v_lead.id is null then
    raise exception 'lead_not_in_tenant' using errcode = '42501';
  end if;

  insert into public.activities (
    tenant_id, kind, subject, description, completed_at,
    lead_id, assigned_to, created_by, outcome
  ) values (
    v_tenant, p_kind, btrim(p_subject), nullif(btrim(coalesce(p_note, '')), ''), now(),
    p_lead_id, v_user, v_user, p_outcome
  )
  returning id into v_id;

  if v_lead.status = 'new' then
    update public.leads set status = 'contacted' where id = p_lead_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.log_lead_contact(uuid, text, text, text, text) from public, anon;
grant execute on function public.log_lead_contact(uuid, text, text, text, text) to authenticated;

-- Replace a commission's whole split in one call, so a half-written split can never be
-- read between two requests. The arrays are parallel: one agent and one share per index.
create or replace function public.set_commission_shares(
  p_commission_id uuid,
  p_agent_ids     uuid[],
  p_share_bps     integer[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_deal   uuid;
  v_total  integer := 0;
  i        integer;
begin
  if v_tenant is null or not (select private.can_write_money()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_agent_ids is null or p_share_bps is null
     or array_length(p_agent_ids, 1) is distinct from array_length(p_share_bps, 1) then
    raise exception 'shares_do_not_match' using errcode = '22023';
  end if;

  select c.deal_id into v_deal
  from public.deal_commissions c
  where c.id = p_commission_id
    and c.tenant_id = v_tenant;

  if v_deal is null then
    raise exception 'commission_not_in_tenant' using errcode = '42501';
  end if;

  if v_role not in ('owner', 'admin') and not private.commission_writable_by_me(v_deal) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  for i in 1 .. coalesce(array_length(p_agent_ids, 1), 0) loop
    if p_share_bps[i] is null or p_share_bps[i] < 1 or p_share_bps[i] > 10000 then
      raise exception 'share_out_of_range' using errcode = '23514';
    end if;
    v_total := v_total + p_share_bps[i];
  end loop;

  if v_total > 10000 then
    raise exception 'commission_shares_exceed_the_commission' using errcode = '23514';
  end if;

  delete from public.commission_shares s where s.commission_id = p_commission_id;

  for i in 1 .. coalesce(array_length(p_agent_ids, 1), 0) loop
    insert into public.commission_shares (tenant_id, commission_id, agent_id, share_bp, position, created_by)
    values (v_tenant, p_commission_id, p_agent_ids[i], p_share_bps[i], i * 10, (select auth.uid()));
  end loop;

  perform private.recalc_commission_shares(p_commission_id);
end;
$$;

revoke all on function public.set_commission_shares(uuid, uuid[], integer[]) from public, anon;
grant execute on function public.set_commission_shares(uuid, uuid[], integer[]) to authenticated;
