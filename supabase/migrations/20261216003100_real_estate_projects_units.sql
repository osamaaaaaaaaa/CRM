-- Real-estate inventory: projects (مشاريع) and their units (وحدات).
--
-- Why these tables exist: the CRM's spine is lead -> deal -> quotation -> invoice, which
-- sells a quantity of something. A real-estate business sells one specific unit, so the
-- unit has to be a record of its own with a status the whole app agrees on, and units are
-- grouped under a project (a compound, a tower, a phase).
--
-- Decisions taken here, so a later session does not re-litigate them:
--
--   1. units.deal_id is the single link from a unit to the deal that sells it. It is
--      nullable, it is set by whoever creates the deal from the unit (the reservation
--      screen owns that flow), and the unit page renders the deal from it. Nothing in this
--      migration creates, reads or changes a deal.
--   2. price_minor is integer piastres (invariant 4). area_sqm is numeric because it is a
--      measurement, not money, and carries no *_minor name.
--   3. Photos are rows in unit_photos, one per image with a position, because a unit has
--      many and their order matters. A project has a single cover_path. Both columns store
--      a path inside the existing private `tenant-assets` bucket under
--      <tenant>/projects/ and <tenant>/units/, so that bucket's tenant-prefix storage
--      policies apply unchanged and no new bucket is introduced.
--   4. Tenant integrity is enforced by composite foreign keys on (id, tenant_id) rather
--      than by trusting the client: a unit cannot point at another tenant's project, and a
--      photo cannot point at another tenant's unit. The deal link is checked by trigger
--      instead, because deals belongs to another slice and this migration does not alter it.
--   5. status is text with a check constraint, matching how every other status in this
--      schema is written. status_changed_at moves only when the status actually changes, so
--      the reservation slice can show how long a hold has been running without a second
--      table.
--   6. Deleting a project deletes its units, and deleting a unit deletes its photos. A unit
--      that is referenced by a deal survives a deal delete (on delete set null), so deleting
--      a deal never removes inventory.

-- 1. Projects -----------------------------------------------------------------------

create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 160),
  developer   text,
  location    text,
  description text,
  cover_path  text,
  start_date  date,
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Redundant on its own, but it is the target of the composite foreign key on units.
alter table public.projects
  add constraint projects_id_tenant_key unique (id, tenant_id);

create index projects_tenant_created_idx on public.projects (tenant_id, created_at desc);
create index projects_tenant_name_idx    on public.projects (tenant_id, name);

alter table public.projects enable row level security;
revoke all on table public.projects from anon, authenticated;
grant select, insert, update, delete on table public.projects to authenticated;

create policy projects_select on public.projects
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy projects_insert on public.projects
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy projects_update on public.projects
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy projects_delete on public.projects
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger projects_tenant_immutable before update of tenant_id on public.projects
  for each row execute function private.reject_tenant_change();
create trigger projects_touch before update on public.projects
  for each row execute function private.touch_updated_at();

-- 2. Units --------------------------------------------------------------------------

create table public.units (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null default private.current_tenant_id()
                      references public.tenants(id) on delete cascade,
  project_id        uuid not null,
  code              text not null check (char_length(btrim(code)) between 1 and 40),
  unit_type         text not null default 'residential'
                      check (unit_type in ('residential', 'commercial', 'administrative')),
  area_sqm          numeric(10, 2) check (area_sqm is null or area_sqm > 0),
  bedrooms          integer check (bedrooms is null or bedrooms between 0 and 20),
  bathrooms         integer check (bathrooms is null or bathrooms between 0 and 20),
  floor             text,
  building          text,
  price_minor       bigint not null default 0 check (price_minor >= 0),
  currency          char(3) not null default 'EGP',
  status            text not null default 'available'
                      check (status in ('available', 'reserved', 'contracted', 'sold')),
  deal_id           uuid references public.deals(id) on delete set null,
  notes             text,
  status_changed_at timestamptz not null default now(),
  created_by        uuid not null default auth.uid() references auth.users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

alter table public.units
  add constraint units_id_tenant_key unique (id, tenant_id),
  add constraint units_project_code_key unique (project_id, code),
  add constraint units_project_same_tenant
    foreign key (project_id, tenant_id)
    references public.projects (id, tenant_id) on delete cascade;

create index units_tenant_status_idx   on public.units (tenant_id, status);
create index units_tenant_project_idx  on public.units (tenant_id, project_id);
create index units_tenant_type_idx     on public.units (tenant_id, unit_type);
create index units_tenant_price_idx    on public.units (tenant_id, price_minor);
create index units_deal_idx            on public.units (deal_id);

-- The deal link crosses into another slice's table, so its tenant is checked here rather
-- than by a composite key: deals has no (id, tenant_id) unique constraint and this
-- migration does not alter it. Security definer so the check reads the real row, not the
-- caller's RLS-filtered view; the explicit tenant comparison is the authority.
create or replace function private.units_check_deal_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deal_id is not null then
    if not exists (
      select 1 from public.deals d
      where d.id = new.deal_id
        and d.tenant_id = new.tenant_id
    ) then
      raise exception 'deal_not_in_tenant' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.units_check_deal_tenant() from public, anon, authenticated;

-- status_changed_at is the clock the reservation screen shows. It moves only on a real
-- status change, so an unrelated edit never restarts the hold timer.
create or replace function private.units_touch_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.units_touch_status() from public, anon, authenticated;

alter table public.units enable row level security;
revoke all on table public.units from anon, authenticated;
grant select, insert, update, delete on table public.units to authenticated;

create policy units_select on public.units
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy units_insert on public.units
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy units_update on public.units
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy units_delete on public.units
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger units_tenant_immutable before update of tenant_id on public.units
  for each row execute function private.reject_tenant_change();
create trigger units_touch before update on public.units
  for each row execute function private.touch_updated_at();
create trigger units_deal_tenant before insert or update of deal_id, tenant_id on public.units
  for each row execute function private.units_check_deal_tenant();
create trigger units_status_stamp before update of status on public.units
  for each row execute function private.units_touch_status();

-- 3. Unit photos --------------------------------------------------------------------

create table public.unit_photos (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null default private.current_tenant_id()
               references public.tenants(id) on delete cascade,
  unit_id    uuid not null,
  path       text not null check (char_length(btrim(path)) between 1 and 400),
  position   integer not null default 0 check (position between 0 and 1000),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.unit_photos
  add constraint unit_photos_unit_path_key unique (unit_id, path),
  add constraint unit_photos_unit_same_tenant
    foreign key (unit_id, tenant_id)
    references public.units (id, tenant_id) on delete cascade;

create index unit_photos_unit_idx on public.unit_photos (unit_id, position);

alter table public.unit_photos enable row level security;
revoke all on table public.unit_photos from anon, authenticated;
grant select, insert, update, delete on table public.unit_photos to authenticated;

create policy unit_photos_select on public.unit_photos
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy unit_photos_insert on public.unit_photos
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy unit_photos_update on public.unit_photos
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy unit_photos_delete on public.unit_photos
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger unit_photos_tenant_immutable before update of tenant_id on public.unit_photos
  for each row execute function private.reject_tenant_change();
