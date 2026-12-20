-- Business type on the tenant decides which modules exist for that tenant.
--
-- Until now every tenant saw every module: the nav was a constant, and the real-estate
-- screens sat next to the sales screens whether or not the business sells units. A tenant
-- that sells software does not have «وحدات» or «حجوزات», and a tenant that develops
-- compounds has no use for an empty quotation pipeline it never fills.
--
-- Decisions taken here, so a later session does not re-litigate them:
--
--   1. The preset lives in the database (public.modules_for_business_type), not in the
--      browser. Which modules a tenant has is a fact about the tenant, so it is readable by
--      every member of the tenant through the existing tenants select policy and it does not
--      depend on which tab, build or browser is open.
--   2. tenants.enabled_modules is the single source of truth for "does this tenant have
--      module X". The preset is applied when the type is set or changed; a manual toggle
--      afterwards wins and is never re-derived, so a tenant can keep a module its preset
--      left out and can drop one its preset turned on.
--   3. Changing the type re-applies the new preset, discarding manual toggles. The settings
--      screen says so before the change is saved, because a silent reset of hand-picked
--      modules is exactly the kind of surprise that makes someone stop trusting the screen.
--   4. Existing tenants keep every module they have today. The backfill writes the whole
--      catalog to every existing row, so no one loses a screen they are already using, and a
--      tenant that already holds real-estate records (a project, a unit, a hold, a visit or a
--      broker) is moved to 'real_estate' whatever its free-text industry field says.
--   5. The module list is a closed set, checked on the column. A typo in a module key would
--      otherwise be a nav item that never appears and a route that never unlocks, with
--      nothing anywhere saying why.
--   6. The six non-real-estate types share the same baseline preset today: leads, deals,
--      quotations, invoices, collections, reports, automation, forecast, custom fields and
--      email, and never the real-estate group. The preset is per type rather than one
--      "not real estate" list so a later slice can split them without a schema change.
--   7. Modules that are not a toggleable product area stay on for everyone and are not in
--      this list: the dashboard, contacts, companies, activities, reminders, the team screen
--      and the company settings. They are the frame the modules hang on.
--
-- The client mirror of this list lives in src/features/modules/types.ts; the two are kept in
-- step by supabase/tests/tenant_modules_test.sql and src/features/modules/modules.test.ts.

-- 1. The catalog and the presets ------------------------------------------------------

create or replace function public.module_catalog()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'reports', 'forecast', 'leads', 'deals', 'quotations', 'invoices', 'collections',
    'automation', 'custom_fields', 'email',
    'projects', 'units', 'reservations', 'brokers', 'visits'
  ]::text[]
$$;

create or replace function public.modules_for_business_type(p_business_type text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case
    when p_business_type = 'real_estate' then public.module_catalog()
    else array[
      'reports', 'forecast', 'leads', 'deals', 'quotations', 'invoices', 'collections',
      'automation', 'custom_fields', 'email'
    ]::text[]
  end
$$;

-- The check constraint on the column and the trigger both call these, so every role that
-- writes a tenant needs execute. The functions read no data and expose nothing.
revoke execute on function public.module_catalog() from public, anon;
revoke execute on function public.modules_for_business_type(text) from public, anon;
grant execute on function public.module_catalog() to authenticated, service_role;
grant execute on function public.modules_for_business_type(text) to authenticated, service_role;

-- 2. The two columns ------------------------------------------------------------------

alter table public.tenants
  add column if not exists business_type text not null default 'other'
    check (business_type in (
      'real_estate', 'software', 'trading', 'services', 'contracting', 'education', 'other'
    )),
  add column if not exists enabled_modules text[] not null default '{}';

alter table public.tenants
  drop constraint if exists tenants_enabled_modules_known;

alter table public.tenants
  add constraint tenants_enabled_modules_known
  check (enabled_modules <@ public.module_catalog());

comment on column public.tenants.business_type is
  'What the tenant does. Chooses the module preset applied at creation and on change.';
comment on column public.tenants.enabled_modules is
  'The modules this tenant has. Written by the preset trigger, then by hand from settings.';

-- 3. The preset trigger ---------------------------------------------------------------

create or replace function private.tenant_modules_from_business_type()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.enabled_modules is null or cardinality(new.enabled_modules) = 0 then
      new.enabled_modules := public.modules_for_business_type(new.business_type);
    end if;
  elsif new.business_type is distinct from old.business_type then
    -- A caller that changes the type on its own gets the new preset. A caller that sends a
    -- module list in the same statement means it, and that list is stored as sent, so the
    -- settings screen shows what will be saved instead of guessing what the trigger will do
    -- behind it.
    if new.enabled_modules is not distinct from old.enabled_modules then
      new.enabled_modules := public.modules_for_business_type(new.business_type);
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.tenant_modules_from_business_type() from public, anon;
grant execute on function private.tenant_modules_from_business_type() to authenticated, service_role;

drop trigger if exists tenants_modules_from_business_type on public.tenants;
create trigger tenants_modules_from_business_type
  before insert or update on public.tenants
  for each row execute function private.tenant_modules_from_business_type();

-- 4. Onboarding picks the type --------------------------------------------------------

-- The one-argument form is dropped rather than overloaded: with both present a call with one
-- argument would be ambiguous, and every caller in the app now sends the type.
drop function if exists public.create_tenant(text);

create or replace function public.create_tenant(p_name text, p_business_type text default 'other')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- The type is checked before the membership so a caller who sends a bad value hears
  -- about the value, not about the tenant they already have.
  if p_business_type is null
     or p_business_type not in (
       'real_estate', 'software', 'trading', 'services', 'contracting', 'education', 'other'
     ) then
    raise exception 'unknown_business_type' using errcode = '22023';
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

  return v_tenant;
end;
$$;

revoke all on function public.create_tenant(text, text) from public, anon;
grant execute on function public.create_tenant(text, text) to authenticated;

-- 5. Backfill -------------------------------------------------------------------------

-- A tenant that already holds real-estate records is on عقارات, whatever its industry says.
update public.tenants t
set business_type = 'real_estate'
where t.business_type <> 'real_estate'
  and (
    exists (select 1 from public.projects p    where p.tenant_id = t.id)
    or exists (select 1 from public.units u     where u.tenant_id = t.id)
    or exists (select 1 from public.unit_holds h where h.tenant_id = t.id)
    or exists (select 1 from public.unit_visits v where v.tenant_id = t.id)
    or exists (select 1 from public.brokers b   where b.tenant_id = t.id)
  );

-- No existing tenant loses a screen: every tenant that has a type set keeps the whole
-- catalog until someone changes the type on purpose or toggles a module by hand.
update public.tenants
set enabled_modules = public.module_catalog()
where enabled_modules is null or cardinality(enabled_modules) = 0;
