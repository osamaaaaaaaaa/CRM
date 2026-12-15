-- Extend tenants with business profile fields
alter table public.tenants
  add column if not exists industry text,
  add column if not exists phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists city text,
  add column if not exists address text,
  add column if not exists tax_number text,
  add column if not exists commercial_register text,
  add column if not exists logo_path text;

drop trigger if exists tenants_touch on public.tenants;
create trigger tenants_touch before update on public.tenants
  for each row execute function private.touch_updated_at();

-- Companies (client organizations)
create table public.companies (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null default private.current_tenant_id()
                         references public.tenants(id) on delete cascade,
  name                 text not null check (char_length(btrim(name)) between 1 and 160),
  industry             text,
  phone                text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  website              text,
  city                 text,
  address              text,
  tax_number           text,
  commercial_register  text,
  logo_path            text,
  annual_revenue_minor bigint check (annual_revenue_minor is null or annual_revenue_minor >= 0),
  currency             char(3) not null default 'EGP',
  employees_count      integer check (employees_count is null or employees_count >= 1),
  notes                text,
  owner_id             uuid references auth.users(id),
  created_by           uuid not null default auth.uid() references auth.users(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index companies_tenant_created_idx on public.companies (tenant_id, created_at desc);
create index companies_tenant_name_idx    on public.companies (tenant_id, name);

alter table public.companies enable row level security;
revoke all on table public.companies from anon, authenticated;
grant select, insert, update, delete on table public.companies to authenticated;

create policy companies_select on public.companies
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy companies_insert on public.companies
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy companies_update on public.companies
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy companies_delete on public.companies
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger companies_tenant_immutable before update of tenant_id on public.companies
  for each row execute function private.reject_tenant_change();
create trigger companies_touch before update on public.companies
  for each row execute function private.touch_updated_at();

-- Contacts (people at client companies or individual customers)
create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  company_id  uuid references public.companies(id) on delete set null,
  name        text not null check (char_length(btrim(name)) between 1 and 160),
  job_title   text,
  phone       text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp    text check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  email       text,
  city        text,
  source      text,
  notes       text,
  owner_id    uuid references auth.users(id),
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index contacts_tenant_created_idx on public.contacts (tenant_id, created_at desc);
create index contacts_company_idx        on public.contacts (company_id);

alter table public.contacts enable row level security;
revoke all on table public.contacts from anon, authenticated;
grant select, insert, update, delete on table public.contacts to authenticated;

create policy contacts_select on public.contacts
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy contacts_insert on public.contacts
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy contacts_update on public.contacts
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy contacts_delete on public.contacts
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger contacts_tenant_immutable before update of tenant_id on public.contacts
  for each row execute function private.reject_tenant_change();
create trigger contacts_touch before update on public.contacts
  for each row execute function private.touch_updated_at();

-- Enrich leads with qualification, priority, company, follow-up, and conversion reference
alter table public.leads
  add column if not exists company_name text,
  add column if not exists job_title text,
  add column if not exists city text,
  add column if not exists whatsapp text check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  add column if not exists next_follow_up_at timestamptz,
  add column if not exists lost_reason text,
  add column if not exists notes text,
  add column if not exists converted_contact_id uuid references public.contacts(id) on delete set null;

create index if not exists leads_converted_contact_idx on public.leads (converted_contact_id);

-- Tenant-scoped RPC to read active team members with their email from auth.users
create or replace function public.list_team_members()
returns table (
  id         uuid,
  tenant_id  uuid,
  user_id    uuid,
  email      text,
  role       public.member_role,
  status     text,
  created_at timestamptz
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
