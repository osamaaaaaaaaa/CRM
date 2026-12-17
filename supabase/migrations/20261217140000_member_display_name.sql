-- A name for a person, and the follow-up log's author line.
--
-- Why: the timeline on a lead, a deal and a contact lists what happened but not who
-- wrote it, and the only identity a member has today is the address they signed up
-- with. The name belongs on the membership: one row per person per tenant, the same
-- row the role already lives on, so a name set once shows on every note that person
-- writes afterwards and on the team page.
--
-- `display_name` is nullable on purpose. Null means nobody has set it yet, and the app
-- prints the email instead, so the two members that exist today need no backfill and
-- no screen breaks while a name is still missing.
--
-- The column is not writable through PostgREST: `memberships` has no update grant, so
-- the only way in is `set_member_display_name()`, which checks who is asking. That is
-- the same shape the delete policy already uses: the owner and the admin manage the
-- team, and a member may rename themselves. A viewer cannot rename anybody, not even
-- themselves, because the role is the tenant's to set.

-- ---------------------------------------------------------------------------------------
-- 1. The column
-- ---------------------------------------------------------------------------------------

alter table public.memberships
  add column if not exists display_name text
    check (display_name is null or char_length(btrim(display_name)) between 1 and 60);

comment on column public.memberships.display_name is
  'How this person is shown in the app (a follow-up note''s author, the team list). Null until someone sets it; the app falls back to the email.';

-- ---------------------------------------------------------------------------------------
-- 2. list_team_members() carries the name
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

revoke all on function public.list_team_members() from public, anon;
grant execute on function public.list_team_members() to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. The one way to write it
-- ---------------------------------------------------------------------------------------

create or replace function public.set_member_display_name(
  p_membership_id uuid,
  p_display_name  text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := (select private.current_member_role());
  v_name   text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_row    public.memberships%rowtype;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_row
  from public.memberships m
  where m.id = p_membership_id
    and m.tenant_id = v_tenant
    and m.status = 'active';

  if not found then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  if not (v_role in ('owner', 'admin') or v_row.user_id = v_user) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_name is not null and char_length(v_name) > 60 then
    raise exception 'display_name_too_long' using errcode = '22001';
  end if;

  -- An empty string clears the name back to "not set", which is what the screen's
  -- empty field means. The update is a no-op when nothing changed.
  update public.memberships
     set display_name = v_name,
         updated_at   = now()
   where id = v_row.id;
end;
$$;

revoke all on function public.set_member_display_name(uuid, text) from public, anon;
grant execute on function public.set_member_display_name(uuid, text) to authenticated;
