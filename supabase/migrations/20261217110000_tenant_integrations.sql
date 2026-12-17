-- Per-tenant integrations: WhatsApp Cloud API, the payment gateways, the Egyptian Tax
-- Authority e-invoice, and accounting.
--
-- This is a SaaS product. Every subscribing company enters its own keys in its own
-- settings screen, the keys are used only for that company's records, and no key is ever
-- global to the product: not in the code, not in a build-time variable, not shared
-- between tenants.
--
-- Four things this file decides, each for a reason.
--
--   1. The screen's state and the keys live in different tables. `tenant_integrations`
--      carries the provider, the state, the non-secret settings and a masked hint per
--      secret, and every member of the tenant may read it. `tenant_integration_secrets`
--      carries the keys themselves and has no grant and no policy for anon or
--      authenticated, so a signed-in browser cannot read a byte of it, not even its own
--      tenant's row. The only writer of either is the `integrations` edge function, which
--      holds the service key. A key can be replaced; it can never be read back.
--
--   2. Every attempt leaves a row in `integration_events`. A failed test, a rejected
--      webhook and a refused submission each keep the provider's own words, so the owner
--      reads what actually happened instead of a friendly summary that hides it.
--
--   3. The three records the features produce are their own tables: `whatsapp_messages`
--      (both directions, with the id the provider returns), `payment_requests` (one row
--      per payment link, carrying the reference the gateway echoes back) and
--      `eta_documents` (the Tax Authority's uuid, long id, QR and validation errors).
--      Money stays integer minor units, as everywhere else.
--
--   4. Nothing here can be written from the browser. There is no insert, update or delete
--      grant for anon or authenticated on any of these tables; the function is the only
--      writer and it checks the caller's role itself.

-- ---------------------------------------------------------------------------------------
-- 1. The tenant's integration state, and the keys behind it
-- ---------------------------------------------------------------------------------------

create table public.tenant_integrations (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null default private.current_tenant_id()
                  references public.tenants(id) on delete cascade,
  provider      text not null
                  check (provider in ('whatsapp', 'paymob', 'fawry', 'eta', 'daftra', 'qeed')),
  status        text not null default 'not_connected'
                  check (status in ('not_connected', 'connected', 'error')),
  -- The non-secret half of the connection: the phone number id, the integration id, the
  -- subdomain, the environment. Shown on the screen and safe to read.
  config        jsonb not null default '{}'::jsonb
                  check (jsonb_typeof(config) = 'object'),
  -- One masked hint per secret, so the screen can say which key is stored without ever
  -- carrying it: {"token": "…a1b2"}.
  secret_hints  jsonb not null default '{}'::jsonb
                  check (jsonb_typeof(secret_hints) = 'object'),
  last_error    text,
  last_error_at timestamptz,
  last_ok_at    timestamptz,
  connected_at  timestamptz,
  connected_by  uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, provider)
);

create index tenant_integrations_tenant_idx on public.tenant_integrations (tenant_id);

alter table public.tenant_integrations enable row level security;
revoke all on table public.tenant_integrations from anon, authenticated;
grant select on table public.tenant_integrations to authenticated;
grant all on table public.tenant_integrations to service_role;

-- Every member sees whether the company is connected: a sales rep needs to know the
-- WhatsApp button will work. Nobody writes through the browser.
create policy tenant_integrations_select on public.tenant_integrations
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger tenant_integrations_tenant_immutable
  before update of tenant_id on public.tenant_integrations
  for each row execute function private.reject_tenant_change();
create trigger tenant_integrations_touch before update on public.tenant_integrations
  for each row execute function private.touch_updated_at();

create table public.tenant_integration_secrets (
  integration_id uuid primary key
                   references public.tenant_integrations(id) on delete cascade,
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  -- {"token": "…", "hmac_secret": "…"} — the shape is the provider's, and the function is
  -- the only reader.
  secrets        jsonb not null check (jsonb_typeof(secrets) = 'object'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index tenant_integration_secrets_tenant_idx on public.tenant_integration_secrets (tenant_id);

alter table public.tenant_integration_secrets enable row level security;
-- No grant and no policy for anon or authenticated: this table is invisible to the
-- browser, which is the point. The edge function uses the service key, which bypasses row
-- level security, so the grant below is all it needs.
revoke all on table public.tenant_integration_secrets from anon, authenticated;
grant all on table public.tenant_integration_secrets to service_role;

create trigger tenant_integration_secrets_tenant_immutable
  before update of tenant_id on public.tenant_integration_secrets
  for each row execute function private.reject_tenant_change();
create trigger tenant_integration_secrets_touch before update on public.tenant_integration_secrets
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------
-- 2. What every attempt left behind
-- ---------------------------------------------------------------------------------------

create table public.integration_events (
  id             bigint generated always as identity primary key,
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  integration_id uuid references public.tenant_integrations(id) on delete cascade,
  kind           text not null
                   check (kind in ('connect', 'test', 'disconnect', 'send', 'receive',
                                   'payment_link', 'payment_callback', 'eta_submit',
                                   'accounting_push', 'webhook')),
  status         text not null check (status in ('ok', 'error', 'ignored')),
  message        text,
  detail         jsonb,
  created_at     timestamptz not null default now()
);

create index integration_events_tenant_idx
  on public.integration_events (tenant_id, created_at desc);

alter table public.integration_events enable row level security;
revoke all on table public.integration_events from anon, authenticated;
grant select on table public.integration_events to authenticated;
grant all on table public.integration_events to service_role;

-- The log can name a customer, a phone number and a provider error, so it is the owner's
-- and the admin's to read, like the audit log.
create policy integration_events_select on public.integration_events
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

-- ---------------------------------------------------------------------------------------
-- 3. WhatsApp: both directions, on the record they belong to
-- ---------------------------------------------------------------------------------------

create table public.whatsapp_messages (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  integration_id uuid references public.tenant_integrations(id) on delete set null,
  direction      text not null check (direction in ('outbound', 'inbound')),
  status         text not null default 'queued'
                   check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  -- The provider's message id. Present on everything Meta accepted; null on a send that
  -- never left, where `error` says why.
  wamid          text,
  phone          text not null check (char_length(btrim(phone)) between 5 and 32),
  body           text not null check (char_length(body) between 1 and 4096),
  error          text,
  lead_id        uuid references public.leads(id) on delete set null,
  deal_id        uuid references public.deals(id) on delete set null,
  contact_id     uuid references public.contacts(id) on delete set null,
  company_id     uuid references public.companies(id) on delete set null,
  invoice_id     uuid references public.invoices(id) on delete set null,
  -- The timeline row this message also wrote, so the record shows it in one place.
  activity_id    uuid references public.activities(id) on delete set null,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index whatsapp_messages_tenant_idx
  on public.whatsapp_messages (tenant_id, created_at desc);
create index whatsapp_messages_phone_idx on public.whatsapp_messages (tenant_id, phone);
create unique index whatsapp_messages_wamid_idx
  on public.whatsapp_messages (tenant_id, wamid) where wamid is not null;

alter table public.whatsapp_messages enable row level security;
revoke all on table public.whatsapp_messages from anon, authenticated;
grant select on table public.whatsapp_messages to authenticated;
grant all on table public.whatsapp_messages to service_role;

create policy whatsapp_messages_select on public.whatsapp_messages
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger whatsapp_messages_tenant_immutable
  before update of tenant_id on public.whatsapp_messages
  for each row execute function private.reject_tenant_change();
create trigger whatsapp_messages_touch before update on public.whatsapp_messages
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------
-- 4. Payments: one row per link, with the reference the gateway will echo back
-- ---------------------------------------------------------------------------------------

create table public.payment_requests (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null default private.current_tenant_id()
                       references public.tenants(id) on delete cascade,
  integration_id     uuid references public.tenant_integrations(id) on delete set null,
  invoice_id         uuid not null references public.invoices(id) on delete cascade,
  provider           text not null check (provider in ('paymob', 'fawry')),
  status             text not null default 'created'
                       check (status in ('created', 'paid', 'failed', 'expired', 'canceled')),
  amount_minor       bigint not null check (amount_minor > 0),
  currency           text not null default 'EGP' check (char_length(currency) = 3),
  -- What we send as the merchant order id, and what the callback carries back. Unique per
  -- tenant so a callback can be matched without trusting anything else in the payload.
  reference          text not null check (char_length(reference) between 6 and 64),
  provider_order_id  text,
  provider_reference text,
  checkout_url       text,
  method             text,
  failure_reason     text,
  paid_at            timestamptz,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (tenant_id, reference)
);

create index payment_requests_tenant_idx on public.payment_requests (tenant_id, created_at desc);
create index payment_requests_invoice_idx on public.payment_requests (invoice_id);

alter table public.payment_requests enable row level security;
revoke all on table public.payment_requests from anon, authenticated;
grant select on table public.payment_requests to authenticated;
grant all on table public.payment_requests to service_role;

create policy payment_requests_select on public.payment_requests
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger payment_requests_tenant_immutable
  before update of tenant_id on public.payment_requests
  for each row execute function private.reject_tenant_change();
create trigger payment_requests_touch before update on public.payment_requests
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------
-- 5. The Tax Authority: what we submitted and what it answered
-- ---------------------------------------------------------------------------------------

create table public.eta_documents (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null default private.current_tenant_id()
                   references public.tenants(id) on delete cascade,
  integration_id uuid references public.tenant_integrations(id) on delete set null,
  invoice_id     uuid not null unique references public.invoices(id) on delete cascade,
  status         text not null default 'submitted'
                   check (status in ('submitted', 'accepted', 'rejected', 'failed')),
  submission_id  text,
  eta_uuid       text,
  eta_long_id    text,
  -- The QR the Tax Authority returns with an accepted document. Null until then: a QR we
  -- drew ourselves would not be theirs.
  qr             text,
  errors         jsonb,
  submitted_at   timestamptz not null default now(),
  accepted_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index eta_documents_tenant_idx on public.eta_documents (tenant_id, created_at desc);

alter table public.eta_documents enable row level security;
revoke all on table public.eta_documents from anon, authenticated;
grant select on table public.eta_documents to authenticated;
grant all on table public.eta_documents to service_role;

create policy eta_documents_select on public.eta_documents
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger eta_documents_tenant_immutable
  before update of tenant_id on public.eta_documents
  for each row execute function private.reject_tenant_change();
create trigger eta_documents_touch before update on public.eta_documents
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------------------
-- 6. The platform owner sees connected or not, and never the key
-- ---------------------------------------------------------------------------------------

-- The console above every tenant answers one question about integrations: is this tenant
-- connected? It gets the provider and the state, no config, no hint, no key. A tenant's
-- own settings screen is the only place a key is ever handled.
create or replace function public.platform_integration_states()
returns table (tenant_id uuid, provider text, status text, last_ok_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.platform_admins pa where pa.user_id = (select auth.uid())
  ) then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  return query
    select ti.tenant_id, ti.provider, ti.status, ti.last_ok_at
    from public.tenant_integrations ti
    order by ti.tenant_id, ti.provider;
end;
$$;

revoke execute on function public.platform_integration_states() from public, anon;
grant execute on function public.platform_integration_states() to authenticated;
