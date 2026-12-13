-- 3.7 Leads table, policies, and triggers
create table public.leads (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 160),
  phone        text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email        text,
  source       text,
  status       text not null default 'new'
                 check (status in ('new', 'contacted', 'qualified', 'won', 'lost')),
  owner_id     uuid references auth.users(id),
  amount_minor bigint check (amount_minor is null or amount_minor >= 0),
  currency     char(3) not null default 'EGP',
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index leads_tenant_created_idx on public.leads (tenant_id, created_at desc);
create index leads_tenant_status_idx  on public.leads (tenant_id, status);

alter table public.leads enable row level security;
revoke all on table public.leads from anon, authenticated;
grant select, insert, update, delete on table public.leads to authenticated;

create policy leads_select on public.leads
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy leads_insert on public.leads
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy leads_update on public.leads
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy leads_delete on public.leads
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create or replace function private.reject_tenant_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger leads_tenant_immutable before update of tenant_id on public.leads
  for each row execute function private.reject_tenant_change();
create trigger leads_touch before update on public.leads
  for each row execute function private.touch_updated_at();
