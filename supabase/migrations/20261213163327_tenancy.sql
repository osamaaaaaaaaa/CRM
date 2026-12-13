-- 3.3 Schema SQL
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner', 'admin', 'sales', 'support', 'viewer');

create table public.tenants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 2 and 120),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  status     text not null default 'active' check (status in ('active', 'suspended', 'canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.member_role not null default 'viewer',
  status     text not null default 'invited' check (status in ('invited', 'active', 'removed')),
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- One active tenant per user in v1. See decision D2.
create unique index memberships_one_active_per_user
  on public.memberships (user_id) where status = 'active';

create index memberships_tenant_idx on public.memberships (tenant_id, status);

-- 3.6 Helper functions (defined before policies that reference them)
create or replace function private.current_tenant_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::uuid
$$;

create or replace function private.current_tenant_role()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'tenant_role', '')
$$;

create or replace function private.active_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.tenant_id
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.tenant_id = private.current_tenant_id()
    and m.status = 'active'
$$;

revoke execute on function private.current_tenant_id()   from public, anon;
revoke execute on function private.current_tenant_role() from public, anon;
revoke execute on function private.active_tenant_id()    from public, anon;
grant  execute on function private.current_tenant_id()   to authenticated;
grant  execute on function private.current_tenant_role() to authenticated;
grant  execute on function private.active_tenant_id()    to authenticated;

-- 3.4 Grants and policies on the tenancy tables
alter table public.tenants enable row level security;
alter table public.memberships enable row level security;

revoke all on table public.tenants, public.memberships from anon, authenticated;

grant select, update on table public.tenants to authenticated;
grant select, delete on table public.memberships to authenticated;

create policy tenants_select on public.tenants
  for select to authenticated
  using (id = (select private.active_tenant_id()));

create policy tenants_update on public.tenants
  for update to authenticated
  using (id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'))
  with check (id = (select private.active_tenant_id()));

create policy memberships_select on public.memberships
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin')
         and role <> 'owner'
         and user_id <> (select auth.uid()));

-- 3.5 Custom Access Token hook
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb;
  m      record;
begin
  claims := coalesce(event -> 'claims', '{}'::jsonb);
  claims := jsonb_set(claims, '{app_metadata}', coalesce(claims -> 'app_metadata', '{}'::jsonb));

  select ms.tenant_id, ms.role
    into m
  from public.memberships ms
  where ms.user_id = (event ->> 'user_id')::uuid
    and ms.status = 'active'
  limit 1;

  if m.tenant_id is null then
    claims := jsonb_set(claims, '{app_metadata}',
                        (claims -> 'app_metadata') - 'tenant_id' - 'tenant_role');
  else
    claims := jsonb_set(claims, '{app_metadata, tenant_id}',   to_jsonb(m.tenant_id));
    claims := jsonb_set(claims, '{app_metadata, tenant_role}', to_jsonb(m.role::text));
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant select on table public.memberships to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;

revoke execute on function public.custom_access_token_hook from authenticated, anon, public;

create policy memberships_auth_admin_read on public.memberships
  for select to supabase_auth_admin
  using (true);

-- 3.8 The two RPCs
create or replace function public.create_tenant(p_name text)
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

  if exists (select 1 from public.memberships m
              where m.user_id = v_user and m.status = 'active') then
    raise exception 'already_in_tenant' using errcode = '23505';
  end if;

  insert into public.tenants (name, slug)
  values (btrim(p_name), 't-' || replace(gen_random_uuid()::text, '-', ''))
  returning id into v_tenant;

  insert into public.memberships (tenant_id, user_id, role, status)
  values (v_tenant, v_user, 'owner', 'active');

  return v_tenant;
end;
$$;

create or replace function public.invite_member(p_email text, p_role public.member_role)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
  v_role   public.member_role;
  v_target uuid;
  v_member uuid;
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

  insert into public.memberships (tenant_id, user_id, role, status, invited_by)
  values (v_tenant, v_target, p_role, 'active', v_user)
  on conflict (tenant_id, user_id)
    do update set status = 'active', role = excluded.role
  returning id into v_member;

  return v_member;
end;
$$;

revoke all on function public.create_tenant(text) from public, anon;
revoke all on function public.invite_member(text, public.member_role) from public, anon;
grant execute on function public.create_tenant(text) to authenticated;
grant execute on function public.invite_member(text, public.member_role) to authenticated;
