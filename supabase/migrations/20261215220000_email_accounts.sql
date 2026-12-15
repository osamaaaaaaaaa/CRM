-- Email inside the CRM: the mailbox a user connects, and the token that lets the
-- CRM read and send from it.
--
-- Two tables, on purpose.
--
--   public.email_accounts     what the screen shows: the address, the scopes that
--                             were granted, the status. The owner reads their own
--                             row. No client can write it: the only writer is the
--                             `mail` edge function, which holds the Google client
--                             secret and speaks to PostgREST with the service key.
--   public.email_credentials  the OAuth refresh and access tokens. No grant to anon
--                             or authenticated and no policy, so a signed-in browser
--                             cannot read a byte of it, not even its own row. Only
--                             the edge function reaches it.
--
-- A refresh token is a standing key to a mailbox. It lives in its own table so a
-- later screen cannot leak it by selecting a column nobody thought about, and so
-- the metadata the app does read stays readable under ordinary row-level security.

create table public.email_accounts (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null default private.current_tenant_id()
                  references public.tenants(id) on delete cascade,
  user_id       uuid not null default auth.uid()
                  references auth.users(id) on delete cascade,
  provider      text not null default 'gmail' check (provider in ('gmail')),
  address       text not null
                  check (char_length(btrim(address)) between 3 and 320
                         and position('@' in address) > 1),
  scopes        text[] not null default '{}',
  status        text not null default 'connected' check (status in ('connected', 'revoked')),
  connected_at  timestamptz not null default now(),
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- One mailbox per user per provider: connecting again replaces the old one
  -- instead of leaving a second token behind that nobody can see or revoke.
  unique (user_id, provider)
);

create index email_accounts_tenant_idx on public.email_accounts (tenant_id, user_id);

alter table public.email_accounts enable row level security;
revoke all on table public.email_accounts from anon, authenticated;
-- Read only, and only through the policy below. There is no insert, update or
-- delete grant on purpose: those writes belong to the edge function.
grant select on table public.email_accounts to authenticated;
grant all on table public.email_accounts to service_role;

create policy email_accounts_select on public.email_accounts
  for select to authenticated
  using (user_id = (select auth.uid())
         and tenant_id = (select private.active_tenant_id()));

create trigger email_accounts_tenant_immutable before update of tenant_id on public.email_accounts
  for each row execute function private.reject_tenant_change();
create trigger email_accounts_touch before update on public.email_accounts
  for each row execute function private.touch_updated_at();

create table public.email_credentials (
  account_id        uuid primary key references public.email_accounts(id) on delete cascade,
  refresh_token     text not null check (char_length(refresh_token) > 0),
  access_token      text,
  access_expires_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

alter table public.email_credentials enable row level security;
-- No grant and no policy for anon or authenticated: this table is invisible to
-- the browser, which is the point. The edge function uses the service key, which
-- bypasses row level security, so the grant below is all it needs.
revoke all on table public.email_credentials from anon, authenticated;
grant all on table public.email_credentials to service_role;

create trigger email_credentials_touch before update on public.email_credentials
  for each row execute function private.touch_updated_at();
