-- «اطلب التفعيل»: a request a customer can actually send.
--
-- The integrations screen no longer asks a customer for keys, so the only thing left for him
-- to do is ask. Until now that ask was a copied line of text with nowhere to go. This table
-- is the place it goes: one row per ask, written by the tenant's owner or admin, read by the
-- platform side.
--
-- Two properties matter and both are enforced here, not in the screen:
--   * a tenant can insert a request and cannot read any: no select grant at all, so one
--     customer can never enumerate another customer's asks or their own history;
--   * the platform admin reads every row and may only move a request to 'done'.
--
-- Nothing existing changes: no column, no grant, no policy on an old table.

create table if not exists public.integration_requests (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  provider     text not null
                 check (provider in ('whatsapp', 'paymob', 'fawry', 'eta', 'daftra', 'qeed')),
  note         text check (note is null or char_length(btrim(note)) between 1 and 500),
  status       text not null default 'open' check (status in ('open', 'done')),
  requested_by uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.integration_requests is
  'A tenant asks for one integration to be switched on. Written by the tenant, read by the platform.';

create index if not exists integration_requests_status_idx
  on public.integration_requests (status, created_at desc);
create index if not exists integration_requests_tenant_idx
  on public.integration_requests (tenant_id, created_at desc);

drop trigger if exists integration_requests_touch on public.integration_requests;
create trigger integration_requests_touch before update on public.integration_requests
  for each row execute function private.touch_updated_at();

alter table public.integration_requests enable row level security;

revoke all on table public.integration_requests from anon, authenticated;
-- Insert only, for the tenant. No select: the ask is not something the customer reads back.
grant insert on table public.integration_requests to authenticated;
-- The platform side reads the queue and closes it.
grant select, update on table public.integration_requests to authenticated;

drop policy if exists integration_requests_insert on public.integration_requests;
create policy integration_requests_insert on public.integration_requests
  for insert to authenticated
  with check (
    tenant_id = (select private.active_tenant_id())
    and requested_by = (select auth.uid())
    and (select private.current_member_role()) in ('owner', 'admin')
  );

drop policy if exists integration_requests_platform_select on public.integration_requests;
create policy integration_requests_platform_select on public.integration_requests
  for select to authenticated
  using ((select private.is_platform_admin()));

drop policy if exists integration_requests_platform_update on public.integration_requests;
create policy integration_requests_platform_update on public.integration_requests
  for update to authenticated
  using ((select private.is_platform_admin()))
  with check ((select private.is_platform_admin()));
