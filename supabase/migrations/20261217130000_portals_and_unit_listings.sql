-- Unit listings on the property portals, and the per-tenant credentials that let a
-- tenant publish them.
--
-- Two tables, on purpose, the same way the mailbox slice does it:
--
--   public.portal_connections  what every member of the tenant may see: which portal,
--                              whether it is connected, the account it is connected
--                              as, when it last synced, and why it failed. Readable
--                              through row level security; written only by the two
--                              functions below, so no screen can forge a state.
--
--   public.portal_credentials  the portal's API key and secret. No grant to anon or
--                              authenticated and no policy, so a signed-in browser
--                              cannot read a byte of it, not even its own tenant's.
--                              Only the server side (service role) reaches it.
--
--   public.unit_listings       what was published where: one row per unit per portal,
--                              with its state, its URL and what changed. No secret in
--                              it, so it is ordinary tenant data with ordinary policies.
--
-- Nothing here is global to the product: every row carries a tenant, every credential
-- belongs to one tenant, and the platform owner side can see a connection's state but
-- never its key.

create table public.portal_connections (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  portal         text not null check (portal in ('aqarmap', 'olx', 'property_finder')),
  state          text not null default 'not_connected'
                   check (state in ('not_connected', 'connected', 'error')),
  account_ref    text check (account_ref is null
                             or char_length(btrim(account_ref)) between 1 and 200),
  last_error     text,
  last_synced_at timestamptz,
  connected_at   timestamptz,
  connected_by   uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (tenant_id, portal)
);

alter table public.portal_connections enable row level security;
revoke all on table public.portal_connections from anon, authenticated;
-- Read only, through the policy below. There is no write grant on purpose: connecting
-- and disconnecting go through the functions at the bottom of this file, which check
-- the caller's role against `memberships`.
grant select on table public.portal_connections to authenticated;
grant all on table public.portal_connections to service_role;

create policy portal_connections_select on public.portal_connections
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger portal_connections_tenant_immutable
  before update of tenant_id on public.portal_connections
  for each row execute function private.reject_tenant_change();
create trigger portal_connections_touch
  before update on public.portal_connections
  for each row execute function private.touch_updated_at();

create table public.portal_credentials (
  connection_id uuid primary key references public.portal_connections(id) on delete cascade,
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  portal        text not null check (portal in ('aqarmap', 'olx', 'property_finder')),
  api_key       text not null check (char_length(btrim(api_key)) between 1 and 500),
  api_secret    text check (api_secret is null or char_length(btrim(api_secret)) between 1 and 500),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index portal_credentials_tenant_idx on public.portal_credentials (tenant_id);

alter table public.portal_credentials enable row level security;
-- No grant and no policy for anon or authenticated: this table is invisible to the
-- browser, which is the point. The sync function uses the service key, which bypasses
-- row level security, so the grant below is all it needs.
revoke all on table public.portal_credentials from anon, authenticated;
grant all on table public.portal_credentials to service_role;

create trigger portal_credentials_touch
  before update on public.portal_credentials
  for each row execute function private.touch_updated_at();

create table public.unit_listings (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  unit_id        uuid not null references public.units(id) on delete cascade,
  portal         text not null check (portal in ('aqarmap', 'olx', 'property_finder')),
  state          text not null default 'draft'
                   check (state in ('draft', 'ready', 'pending', 'published', 'paused', 'error')),
  listing_url    text,
  external_id    text,
  last_error     text,
  last_synced_at timestamptz,
  -- The title and body last sent, so the screen can say what changed since the sync.
  published_title       text,
  published_price_minor bigint,
  published_photos      integer,
  created_by     uuid not null default auth.uid() references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (unit_id, portal)
);

create index unit_listings_tenant_idx on public.unit_listings (tenant_id, unit_id);

alter table public.unit_listings enable row level security;
revoke all on table public.unit_listings from anon, authenticated;
grant select, insert, update, delete on table public.unit_listings to authenticated;

create policy unit_listings_select on public.unit_listings
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy unit_listings_insert on public.unit_listings
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy unit_listings_update on public.unit_listings
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy unit_listings_delete on public.unit_listings
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger unit_listings_tenant_immutable
  before update of tenant_id on public.unit_listings
  for each row execute function private.reject_tenant_change();
create trigger unit_listings_touch
  before update on public.unit_listings
  for each row execute function private.touch_updated_at();

-- Connecting a portal: the tenant's owner or admin writes the key, and the metadata row
-- flips to connected in the same transaction. The role comes from `memberships`, not
-- from the token, so a demoted admin loses the pen on their next attempt.
create or replace function public.connect_portal(
  p_portal      text,
  p_api_key     text,
  p_api_secret  text default null,
  p_account_ref text default null
)
returns public.portal_connections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := (select auth.uid());
  v_tenant  uuid := private.active_tenant_id();
  v_role    text := private.current_member_role();
  v_conn    public.portal_connections;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_portal not in ('aqarmap', 'olx', 'property_finder') then
    raise exception 'bad_portal' using errcode = '22023';
  end if;
  if p_api_key is null or char_length(btrim(p_api_key)) = 0 then
    raise exception 'missing_key' using errcode = '22023';
  end if;

  insert into public.portal_connections (tenant_id, portal, state, account_ref, connected_at, connected_by)
  values (v_tenant, p_portal, 'connected', nullif(btrim(coalesce(p_account_ref, '')), ''), now(), v_user)
  on conflict (tenant_id, portal) do update
    set state        = 'connected',
        account_ref  = nullif(btrim(coalesce(p_account_ref, '')), ''),
        last_error   = null,
        connected_at = now(),
        connected_by = v_user
  returning * into v_conn;

  insert into public.portal_credentials (connection_id, tenant_id, portal, api_key, api_secret)
  values (v_conn.id, v_tenant, p_portal, btrim(p_api_key), nullif(btrim(coalesce(p_api_secret, '')), ''))
  on conflict (connection_id) do update
    set api_key    = excluded.api_key,
        api_secret = excluded.api_secret,
        updated_at = now();

  return v_conn;
end;
$$;

revoke execute on function public.connect_portal(text, text, text, text) from public, anon;
grant execute on function public.connect_portal(text, text, text, text) to authenticated;

-- Disconnecting drops the secret in the same statement that flips the state, so a
-- disconnected portal leaves no key behind.
create or replace function public.disconnect_portal(p_portal text)
returns public.portal_connections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
  v_conn   public.portal_connections;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  delete from public.portal_credentials c
  using public.portal_connections conn
  where c.connection_id = conn.id
    and conn.tenant_id = v_tenant
    and conn.portal = p_portal;

  update public.portal_connections
     set state        = 'not_connected',
         last_error   = null,
         connected_at = null,
         connected_by = null
   where tenant_id = v_tenant
     and portal = p_portal
  returning * into v_conn;

  return v_conn;
end;
$$;

revoke execute on function public.disconnect_portal(text) from public, anon;
grant execute on function public.disconnect_portal(text) to authenticated;
