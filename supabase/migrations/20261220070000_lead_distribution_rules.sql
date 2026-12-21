-- Lead distribution by rule: round robin, by source, or by area.
--
-- What existed: public.lead_distribution (one row per tenant, the on/off switch, the cursor and
-- a counter), a before-insert trigger that walks the tenant's active owner/admin/sales members
-- in a stable order, and public.assign_lead_owner as the manual re-roll. That is round robin and
-- it stays exactly as it was; this migration adds the owner's choice of rule and the mappings a
-- rule needs, and it records on the lead why it went where it went.
--
-- The rule set is deliberately small, and each rule is computed from a column that every lead
-- already carries:
--
--   round_robin  the existing rotation.
--   by_source    leads.source, matched exactly (trimmed, case-folded) against a mapping.
--   by_area      leads.city, matched the same way.
--
-- There is no "by project" rule. public.leads has no project column and no lead-to-project link
-- exists anywhere in the schema: a project attaches to a lead only after the fact, through
-- deals.unit_id -> units.project_id or unit_visits.unit_id, which is not known when the lead
-- arrives. A rule that guessed the project would misassign leads silently, so it is left out
-- rather than approximated.
--
-- Fairness, written down because it is a decision and not an accident:
--   * A mapping only fires on an exact match. A lead whose source or city has no mapping falls
--     to the rotation, so nobody is starved and no lead goes unowned because a value is spelled
--     differently.
--   * A mapping assignment does not move the rotation cursor. The mapped member still waits
--     their turn for the unmatched leads; the rotation is not shortened for everyone else.
--   * A mapped member who is no longer an active owner, admin or sales member is skipped and
--     the lead falls to the rotation, so removing somebody from the team cannot leave a queue
--     of leads pointing at them.
--   * A lead that arrives with an owner keeps it. The trigger only ever fills an empty owner_id,
--     and the manual re-roll stays the one thing that moves a lead, on the owner's click.

-- 1. The rule the owner chose, and the reason recorded on each lead --------------------------

alter table public.lead_distribution
  add column if not exists rule text not null default 'round_robin'
    check (rule in ('round_robin', 'by_source', 'by_area'));

alter table public.leads
  add column if not exists distribution_reason text
    check (distribution_reason is null
           or distribution_reason in ('round_robin', 'by_source', 'by_area', 'manual')),
  add column if not exists distribution_match text
    check (distribution_match is null or char_length(distribution_match) <= 120);

-- 2. The mappings ---------------------------------------------------------------------------

create table public.lead_distribution_rules (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  rule_kind   text not null check (rule_kind in ('source', 'area')),
  match_value text not null
                check (char_length(btrim(match_value)) between 1 and 120),
  user_id     uuid not null references auth.users(id) on delete cascade,
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, rule_kind, match_value)
);

create index lead_distribution_rules_tenant_idx
  on public.lead_distribution_rules (tenant_id, rule_kind);
create index lead_distribution_rules_user_idx
  on public.lead_distribution_rules (user_id);

alter table public.lead_distribution_rules enable row level security;
revoke all on table public.lead_distribution_rules from anon, authenticated;
grant select, insert, update, delete on table public.lead_distribution_rules to authenticated;

-- The mappings are team-wide configuration, so every member reads them and only an owner or an
-- admin changes them. A sales member seeing who covers which source is the point of the screen.
create policy lead_distribution_rules_select on public.lead_distribution_rules
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy lead_distribution_rules_insert on public.lead_distribution_rules
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) in ('owner', 'admin')
              and created_by = (select auth.uid()));

create policy lead_distribution_rules_update on public.lead_distribution_rules
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

create policy lead_distribution_rules_delete on public.lead_distribution_rules
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create trigger lead_distribution_rules_tenant_immutable
  before update of tenant_id on public.lead_distribution_rules
  for each row execute function private.reject_tenant_change();
create trigger lead_distribution_rules_touch
  before update on public.lead_distribution_rules
  for each row execute function private.touch_updated_at();

-- One normalisation, one eligibility rule, on the write path, so the screen cannot store a
-- mapping that the assignment could never use.
create or replace function private.normalise_distribution_rule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.match_value := lower(btrim(new.match_value));

  if new.match_value = '' then
    raise exception 'distribution_value_required' using errcode = '23514';
  end if;

  if not exists (
    select 1
    from public.memberships m
    where m.tenant_id = new.tenant_id
      and m.user_id = new.user_id
      and m.status = 'active'
      and m.role in ('owner', 'admin', 'sales')
  ) then
    raise exception 'distribution_member_not_eligible' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.normalise_distribution_rule() from public, anon, authenticated;

create trigger lead_distribution_rules_normalise
  before insert or update on public.lead_distribution_rules
  for each row execute function private.normalise_distribution_rule();

-- 3. Who gets the next lead, and why ---------------------------------------------------------

-- The whole decision in one place: the rule, the mapping it finds, and the rotation it falls
-- back to. Returns nothing when nobody is eligible, so the caller leaves the lead unowned
-- rather than inventing an assignee.
create or replace function private.pick_lead_owner(
  p_tenant uuid,
  p_source text,
  p_city   text,
  out owner_id uuid,
  out reason   text,
  out matched  text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule  text;
  v_last  uuid;
  v_value text;
  v_kind  text;
  v_order uuid[];
  v_index integer;
begin
  select d.rule, d.last_assigned_user_id
    into v_rule, v_last
  from public.lead_distribution d
  where d.tenant_id = p_tenant
  for update;

  if not found then
    return;
  end if;

  v_rule := coalesce(v_rule, 'round_robin');

  if v_rule in ('by_source', 'by_area') then
    v_kind := case when v_rule = 'by_source' then 'source' else 'area' end;
    v_value := lower(btrim(coalesce(
      case when v_rule = 'by_source' then p_source else p_city end, ''
    )));

    if v_value <> '' then
      select r.user_id, r.match_value
        into owner_id, matched
      from public.lead_distribution_rules r
      join public.memberships m
        on m.tenant_id = r.tenant_id
       and m.user_id = r.user_id
       and m.status = 'active'
       and m.role in ('owner', 'admin', 'sales')
      where r.tenant_id = p_tenant
        and r.rule_kind = v_kind
        and r.match_value = v_value
      limit 1;

      if owner_id is not null then
        reason := v_rule;
        -- The cursor stays where it is: a mapped lead does not spend somebody's turn.
        update public.lead_distribution
           set assigned_count = assigned_count + 1
         where tenant_id = p_tenant;
        return;
      end if;
    end if;
  end if;

  select array_agg(m.user_id order by m.created_at, m.user_id)
    into v_order
  from public.memberships m
  where m.tenant_id = p_tenant
    and m.status = 'active'
    and m.role in ('owner', 'admin', 'sales');

  if v_order is null or array_length(v_order, 1) is null then
    return;
  end if;

  v_index := coalesce(array_position(v_order, v_last), 0) + 1;
  if v_index > array_length(v_order, 1) then
    v_index := 1;
  end if;

  owner_id := v_order[v_index];
  reason   := 'round_robin';
  matched  := null;

  update public.lead_distribution
     set last_assigned_user_id = owner_id,
         assigned_count = assigned_count + 1
   where tenant_id = p_tenant;
end;
$$;

revoke all on function private.pick_lead_owner(uuid, text, text) from public, anon, authenticated;

-- The same trigger name and the same guard as before: only a lead with no owner is touched,
-- so an existing assignment is never moved.
create or replace function private.distribute_new_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_pick    record;
begin
  if new.owner_id is not null then
    return new;
  end if;

  select d.enabled into v_enabled
  from public.lead_distribution d
  where d.tenant_id = new.tenant_id;

  if coalesce(v_enabled, false) is not true then
    return new;
  end if;

  select * into v_pick from private.pick_lead_owner(new.tenant_id, new.source, new.city);

  if v_pick.owner_id is null then
    return new;
  end if;

  new.owner_id            := v_pick.owner_id;
  new.distribution_reason := v_pick.reason;
  new.distribution_match  := v_pick.matched;

  return new;
end;
$$;

revoke all on function private.distribute_new_lead() from public, anon, authenticated;

-- The manual re-roll keeps the rotation as its pick, and is recorded as a manual move so the
-- lead never claims a rule sent it there.
create or replace function public.assign_lead_owner(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
  v_user   uuid;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_role is null or v_role not in ('owner', 'admin', 'sales') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if not exists (select 1 from public.leads l
                  where l.id = p_lead_id and l.tenant_id = v_tenant) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_user := private.next_lead_owner(v_tenant);
  if v_user is null then
    return null;
  end if;

  update public.leads
     set owner_id            = v_user,
         distribution_reason = 'manual',
         distribution_match  = null
   where id = p_lead_id and tenant_id = v_tenant;

  return v_user;
end;
$$;

revoke all on function public.assign_lead_owner(uuid) from public, anon;
grant execute on function public.assign_lead_owner(uuid) to authenticated;

-- 4. What the screens read -------------------------------------------------------------------

-- The settings row plus the rule, in one call, so the screen never has to know whether the
-- tenant has a settings row yet.
create or replace function public.distribution_overview()
returns table (
  enabled               boolean,
  rule                  text,
  last_assigned_user_id uuid,
  assigned_count        integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select coalesce(d.enabled, false),
         coalesce(d.rule, 'round_robin'),
         d.last_assigned_user_id,
         coalesce(d.assigned_count, 0)
  from (select 1) one
  left join public.lead_distribution d on d.tenant_id = v_tenant;
end;
$$;

revoke all on function public.distribution_overview() from public, anon;
grant execute on function public.distribution_overview() to authenticated;

-- The mappings, with whether the member can still take a lead, so the screen can mark a dead
-- mapping instead of showing it as if it worked.
create or replace function public.list_distribution_rules()
returns table (
  id          uuid,
  rule_kind   text,
  match_value text,
  user_id     uuid,
  email       text,
  eligible    boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select r.id,
         r.rule_kind,
         r.match_value,
         r.user_id,
         coalesce(u.email::text, ''),
         exists (
           select 1
           from public.memberships m
           where m.tenant_id = v_tenant
             and m.user_id = r.user_id
             and m.status = 'active'
             and m.role in ('owner', 'admin', 'sales')
         )
  from public.lead_distribution_rules r
  left join auth.users u on u.id = r.user_id
  where r.tenant_id = v_tenant
  order by r.rule_kind, r.match_value;
end;
$$;

revoke all on function public.list_distribution_rules() from public, anon;
grant execute on function public.list_distribution_rules() to authenticated;

-- Writing a mapping goes through one function so the screen cannot store a value the trigger
-- would reject with a raw constraint error, and so a repeat of the same value updates the
-- member instead of failing.
create or replace function public.set_distribution_rule(
  p_rule_kind   text,
  p_match_value text,
  p_user_id     uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
  v_value  text := lower(btrim(coalesce(p_match_value, '')));
  v_id     uuid;
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_rule_kind is null or p_rule_kind not in ('source', 'area') then
    raise exception 'unknown_rule_kind' using errcode = '22023';
  end if;

  if v_value = '' or char_length(v_value) > 120 then
    raise exception 'distribution_value_required' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.memberships m
    where m.tenant_id = v_tenant
      and m.user_id = p_user_id
      and m.status = 'active'
      and m.role in ('owner', 'admin', 'sales')
  ) then
    raise exception 'distribution_member_not_eligible' using errcode = '23514';
  end if;

  insert into public.lead_distribution_rules
    (tenant_id, rule_kind, match_value, user_id, created_by)
  values
    (v_tenant, p_rule_kind, v_value, p_user_id, (select auth.uid()))
  on conflict (tenant_id, rule_kind, match_value) do update
    set user_id    = excluded.user_id,
        updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.set_distribution_rule(text, text, uuid) from public, anon;
grant execute on function public.set_distribution_rule(text, text, uuid) to authenticated;

create or replace function public.remove_distribution_rule(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  delete from public.lead_distribution_rules r
   where r.id = p_id
     and r.tenant_id = v_tenant;
end;
$$;

revoke all on function public.remove_distribution_rule(uuid) from public, anon;
grant execute on function public.remove_distribution_rule(uuid) to authenticated;

-- The rule is the owner's decision, like the switch itself.
create or replace function public.set_distribution_rule_kind(p_rule text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_rule is null or p_rule not in ('round_robin', 'by_source', 'by_area') then
    raise exception 'unknown_distribution_rule' using errcode = '22023';
  end if;

  insert into public.lead_distribution (tenant_id, enabled, rule, updated_by)
  values (v_tenant, false, p_rule, (select auth.uid()))
  on conflict (tenant_id) do update
    set rule       = excluded.rule,
        updated_by = excluded.updated_by;
end;
$$;

revoke all on function public.set_distribution_rule_kind(text) from public, anon;
grant execute on function public.set_distribution_rule_kind(text) to authenticated;

-- Why one lead went where it went, for the lead screen.
create or replace function public.lead_distribution_info(p_lead_id uuid)
returns table (
  owner_id uuid,
  reason   text,
  matched  text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select l.owner_id, l.distribution_reason, l.distribution_match
  from public.leads l
  where l.id = p_lead_id
    and l.tenant_id = v_tenant;
end;
$$;

revoke all on function public.lead_distribution_info(uuid) from public, anon;
grant execute on function public.lead_distribution_info(uuid) to authenticated;
