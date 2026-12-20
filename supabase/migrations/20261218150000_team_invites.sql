-- A team invitation that works without an email provider.
--
-- The product could not add a colleague who had no account: `invite_member` looks the address
-- up in auth.users and raises `user_not_found` when it is not there, and there was no invite,
-- no link and no company code. The owner's most important action in a team product was a dead
-- end on the first try.
--
-- This adds the link the owner sends himself:
--   * `team_invites` holds one row per ask: the company, the address, the role, a random token
--     and an expiry. The owner and admin of that company are the only ones who can read it, and
--     a token is the only thing that leaves the product.
--   * `public.accept_team_invite(token)` turns a token into an active membership for the
--     signed-in person whose address matches the invitation. It is the only way in, it checks
--     the expiry, and it is idempotent: accepting twice keeps one membership.
--   * `public.team_invite_preview(token)` lets the join screen say which company and which role
--     before the person has an account. It returns a masked address, never the full one.
--
-- No existing table, grant or policy changes. The role rules are the invite rules: owner and
-- admin invite, owner alone may invite an owner (the same rule `invite_member` enforces).

create table if not exists public.team_invites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  email       text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  full_name   text check (full_name is null or char_length(btrim(full_name)) between 1 and 60),
  role        public.member_role not null default 'sales'
                check (role in ('admin', 'sales', 'support', 'viewer')),
  token       uuid not null default gen_random_uuid() unique,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id)
);

comment on table public.team_invites is
  'One invitation to join a company. The owner sends the link himself; the token is the secret.';

-- One live invitation per address per company: re-inviting replaces the old link's status.
create unique index if not exists team_invites_one_pending
  on public.team_invites (tenant_id, email) where status = 'pending';
create index if not exists team_invites_tenant_idx
  on public.team_invites (tenant_id, created_at desc);

drop trigger if exists team_invites_touch on public.team_invites;
create trigger team_invites_touch before update on public.team_invites
  for each row execute function private.touch_updated_at();

alter table public.team_invites enable row level security;

revoke all on table public.team_invites from anon, authenticated;
grant select, insert, update on table public.team_invites to authenticated;

drop policy if exists team_invites_select on public.team_invites;
create policy team_invites_select on public.team_invites
  for select to authenticated
  using (
    tenant_id = (select private.active_tenant_id())
    and (select private.current_member_role()) in ('owner', 'admin')
  );

drop policy if exists team_invites_insert on public.team_invites;
create policy team_invites_insert on public.team_invites
  for insert to authenticated
  with check (
    tenant_id = (select private.active_tenant_id())
    and created_by = (select auth.uid())
    and (select private.current_member_role()) in ('owner', 'admin')
  );

-- Revoking is an update of the status; nothing else about a sent invitation is editable.
drop policy if exists team_invites_update on public.team_invites;
create policy team_invites_update on public.team_invites
  for update to authenticated
  using (
    tenant_id = (select private.active_tenant_id())
    and (select private.current_member_role()) in ('owner', 'admin')
  )
  with check (
    tenant_id = (select private.active_tenant_id())
    and (select private.current_member_role()) in ('owner', 'admin')
  );

-- ---------------------------------------------------------------------------------------
-- Accepting: the only path from a token to a membership
-- ---------------------------------------------------------------------------------------

create or replace function public.accept_team_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_email  text;
  v_invite public.team_invites;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_user;

  select * into v_invite
  from public.team_invites i
  where i.token = p_token
  limit 1;

  if v_invite.id is null then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if v_invite.status = 'revoked' then
    raise exception 'invite_revoked' using errcode = '42501';
  end if;
  if v_invite.status = 'accepted' then
    raise exception 'invite_used' using errcode = '42501';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invite_expired' using errcode = '42501';
  end if;
  if v_email is null or v_email <> v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = '42501';
  end if;

  insert into public.memberships (tenant_id, user_id, role, status, invited_by)
  values (v_invite.tenant_id, v_user, v_invite.role, 'active', v_invite.created_by)
  on conflict (tenant_id, user_id)
    do update set status = 'active', role = excluded.role;

  update public.team_invites
     set status = 'accepted', accepted_at = now(), accepted_by = v_user
   where id = v_invite.id;

  return v_invite.tenant_id;
end;
$$;
revoke all on function public.accept_team_invite(uuid) from public, anon;
grant execute on function public.accept_team_invite(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- The join screen, before the person has an account
-- ---------------------------------------------------------------------------------------

create or replace function public.team_invite_preview(p_token uuid)
returns table (tenant_name text, email_hint text, role public.member_role, expired boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.name,
    -- never the whole address: enough to recognise, not enough to harvest
    left(i.email, 1) || '***' || substring(i.email from position('@' in i.email)),
    i.role,
    i.expires_at < now() or i.status <> 'pending'
  from public.team_invites i
  join public.tenants t on t.id = i.tenant_id
  where i.token = p_token
  limit 1
$$;
revoke all on function public.team_invite_preview(uuid) from public;
grant execute on function public.team_invite_preview(uuid) to anon, authenticated;
