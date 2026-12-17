-- The name a person carries on their own account, next to the one the tenant gave them.
--
-- Why: the app now prints a person by name everywhere, and never by their address. The
-- membership's `display_name` is the first choice, but most members have not set one, so
-- the second choice is the name their account was created with (`full_name` in the auth
-- user's metadata). Without it the screen would have to fall back to the handle in front
-- of the `@`, which is a poor name for a colleague.
--
-- `list_team_members()` is the only way the browser reads the team, so the column is
-- added there and nowhere else: `auth.users` stays out of reach of the API, and this
-- function keeps its `security definer` grant as it was. The field is nullable, so a
-- member whose account carries no name simply reads null and the app moves on to the
-- handle.

-- ---------------------------------------------------------------------------------------
-- 1. list_team_members() carries the account name
-- ---------------------------------------------------------------------------------------
-- The return type changes, and `create or replace` cannot change a return type, so the
-- function is dropped and recreated. The grants travel with it.

drop function if exists public.list_team_members();

create function public.list_team_members()
returns table (
  id           uuid,
  tenant_id    uuid,
  user_id      uuid,
  email        text,
  display_name text,
  full_name    text,
  role         public.member_role,
  status       text,
  created_at   timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select
    m.id,
    m.tenant_id,
    m.user_id,
    coalesce(u.email::text, ''),
    m.display_name,
    nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
    m.role,
    m.status,
    m.created_at
  from public.memberships m
  join auth.users u on u.id = m.user_id
  where m.tenant_id = v_tenant
    and m.status = 'active'
  order by m.created_at asc;
end;
$$;

comment on function public.list_team_members() is
  'Every active member of the caller''s tenant: the address, the name the tenant set, and the name on the member''s own account. The app prints a name, never the address.';

revoke all on function public.list_team_members() from public, anon;
grant execute on function public.list_team_members() to authenticated;
