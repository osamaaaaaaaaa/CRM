-- Phase 1 professional hardening: privilege escalation, subscription gate,
-- weekly-report tick verification, and an AI rate limit.
--
-- Safe on live data: no column drops, no data rewrites. Every change either
-- narrows who may do something or adds a new object.

-- ---------------------------------------------------------------------------------------
-- 1. invite_member: an admin must not demote an existing owner (or edit themselves)
-- ---------------------------------------------------------------------------------------

create or replace function public.invite_member(p_email text, p_role public.member_role)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := (select auth.uid());
  v_tenant  uuid;
  v_role    public.member_role;
  v_target  uuid;
  v_member  uuid;
  v_existing public.member_role;
  v_status  text;
  v_owners  integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select m.tenant_id, m.role into v_tenant, v_role
  from public.memberships m
  where m.user_id = v_user and m.status = 'active'
  limit 1;

  if v_tenant is null then
    raise exception 'no_tenant' using errcode = '28000';
  end if;

  if v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_role = 'owner' and v_role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select u.id into v_target
  from auth.users u
  where lower(u.email) = lower(btrim(p_email))
  limit 1;

  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  -- Nobody changes their own role through the invite path.
  if v_target = v_user then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select m.role, m.status into v_existing, v_status
  from public.memberships m
  where m.tenant_id = v_tenant and m.user_id = v_target;

  if v_existing is not null then
    -- Only an owner may change an existing owner's role. This closes the
    -- on-conflict demotion: an admin re-inviting the owner as viewer.
    if v_existing = 'owner' and v_role <> 'owner' then
      raise exception 'not_allowed' using errcode = '42501';
    end if;

    -- The tenant must always keep at least one active owner.
    if v_existing = 'owner' and v_status = 'active' and p_role <> 'owner' then
      select count(*) into v_owners
      from public.memberships m
      where m.tenant_id = v_tenant and m.role = 'owner' and m.status = 'active';
      if v_owners <= 1 then
        raise exception 'last_owner' using errcode = '42501';
      end if;
    end if;
  else
    -- A person active in another tenant gets a readable refusal instead of a
    -- raw unique-violation from memberships_one_active_per_user.
    if exists (
      select 1 from public.memberships m
      where m.user_id = v_target and m.status = 'active'
    ) then
      raise exception 'already_in_another_tenant' using errcode = '23505';
    end if;
  end if;

  insert into public.memberships (tenant_id, user_id, role, status, invited_by)
  values (v_tenant, v_target, p_role, 'active', v_user)
  on conflict (tenant_id, user_id)
    do update set status = 'active', role = excluded.role
  returning id into v_member;

  return v_member;
end;
$$;

revoke all on function public.invite_member(text, public.member_role) from public, anon;
grant execute on function public.invite_member(text, public.member_role) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. memberships_delete / tenants_update: read the role from the database,
--    not from a possibly stale JWT claim.
-- ---------------------------------------------------------------------------------------

drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin')
         and role <> 'owner'
         and user_id <> (select auth.uid()));

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
  for update to authenticated
  using (id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

-- ---------------------------------------------------------------------------------------
-- 3. bootstrap_platform_admin: closed after first setup.
--    The function stays for a manual, operator-run bootstrap on a fresh
--    database, but no signed-in user may call it through the Data API.
-- ---------------------------------------------------------------------------------------

create or replace function public.bootstrap_platform_admin()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  -- Operator sessions only (SQL editor / service role). A normal signed-in
  -- user can never claim platform admin, even if the table is emptied.
  if session_user in ('authenticated', 'anon') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(918273645);
  if exists (select 1 from public.platform_admins) then
    return false;
  end if;
  insert into public.platform_admins (user_id, note) values (v_user, 'bootstrap');
  return true;
end;
$$;

revoke all on function public.bootstrap_platform_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. Restore the subscription write gate dropped by the marketing-role rewrite.
--    Full current guard (viewer/support/marketing) plus the subscription check.
-- ---------------------------------------------------------------------------------------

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
  v_tenant uuid;
  v_row    jsonb;
  v_old    jsonb;
  v_money  text[];
begin
  -- No end user in the token: service_role, a migration, a seed, the SQL editor.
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

  -- An expired or canceled subscription may read and export, but not write.
  v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;
  if v_tenant is not null and not private.subscription_allows_writes(v_tenant) then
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

  if v_role = 'marketing' then
    if tg_table_name is distinct from 'leads' then
      raise exception 'marketing_cannot_write' using errcode = '42501';
    end if;

    if tg_op = 'DELETE' then
      raise exception 'marketing_cannot_delete_lead' using errcode = '42501';
    end if;

    if tg_op = 'UPDATE' then
      v_money := private.money_fields_changed(to_jsonb(old), to_jsonb(new));
      if array_length(v_money, 1) > 0 then
        raise exception 'marketing_cannot_change_value' using errcode = '42501';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function private.enforce_member_role_write() from public, anon, authenticated;

-- The gate helper is internal: no signed-in user needs to probe another
-- tenant's subscription state through it.
revoke execute on function private.subscription_allows_writes(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 5. verify_report_tick: the function the weekly-report cron path calls.
--    Service-role only, so it cannot become a token-guessing oracle.
-- ---------------------------------------------------------------------------------------

create or replace function public.verify_report_tick(provided text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select provided is not null
     and provided <> ''
     and exists (
       select 1 from private.report_tick t
       where t.id and t.token = provided
     )
$$;

revoke all on function public.verify_report_tick(text) from public, anon, authenticated;
grant execute on function public.verify_report_tick(text) to service_role;

-- ---------------------------------------------------------------------------------------
-- 6. ai-assist authorization + rate limit.
--    One RPC the edge function calls with the caller's own JWT before any
--    paid provider call: active membership, a role that may use AI,
--    an active subscription, and a fixed hourly window per user.
-- ---------------------------------------------------------------------------------------

create table if not exists private.ai_rate_limits (
  user_id      uuid not null,
  window_start timestamptz not null,
  calls        integer not null default 0,
  primary key (user_id, window_start)
);

revoke all on table private.ai_rate_limits from public, anon, authenticated;

create or replace function public.ai_assist_authorize()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
  v_role   text;
  v_window timestamptz := date_trunc('hour', now());
  v_calls  integer;
  v_limit  constant integer := 60;
begin
  if v_user is null then
    return 'unauthorized';
  end if;

  select m.tenant_id, m.role::text into v_tenant, v_role
  from public.memberships m
  where m.user_id = v_user and m.status = 'active'
  limit 1;

  if v_tenant is null then
    return 'no_membership';
  end if;

  if v_role = 'viewer' then
    return 'viewer_cannot_use_ai';
  end if;

  if not private.subscription_allows_writes(v_tenant) then
    return 'subscription_inactive';
  end if;

  insert into private.ai_rate_limits (user_id, window_start, calls)
  values (v_user, v_window, 1)
  on conflict (user_id, window_start)
    do update set calls = private.ai_rate_limits.calls + 1
  returning calls into v_calls;

  if v_calls > v_limit then
    return 'rate_limited';
  end if;

  return 'ok';
end;
$$;

revoke all on function public.ai_assist_authorize() from public, anon;
grant execute on function public.ai_assist_authorize() to authenticated;
