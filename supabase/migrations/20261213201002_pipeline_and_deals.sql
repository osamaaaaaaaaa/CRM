-- Pipeline stages per tenant
create table public.pipeline_stages (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  position    integer not null default 10,
  probability integer not null default 20 check (probability between 0 and 100),
  color       text not null default 'teal'
                check (color in ('sky', 'teal', 'violet', 'amber', 'emerald', 'rose')),
  is_won      boolean not null default false,
  is_lost     boolean not null default false,
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (not (is_won and is_lost))
);

create index pipeline_stages_tenant_pos_idx on public.pipeline_stages (tenant_id, position asc);

alter table public.pipeline_stages enable row level security;
revoke all on table public.pipeline_stages from anon, authenticated;
grant select, insert, update, delete on table public.pipeline_stages to authenticated;

create policy pipeline_stages_select on public.pipeline_stages
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy pipeline_stages_insert on public.pipeline_stages
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy pipeline_stages_update on public.pipeline_stages
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy pipeline_stages_delete on public.pipeline_stages
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger pipeline_stages_tenant_immutable before update of tenant_id on public.pipeline_stages
  for each row execute function private.reject_tenant_change();
create trigger pipeline_stages_touch before update on public.pipeline_stages
  for each row execute function private.touch_updated_at();

-- Deals table (money in integer minor piastres)
create table public.deals (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null default private.current_tenant_id()
                        references public.tenants(id) on delete cascade,
  title               text not null check (char_length(btrim(title)) between 1 and 180),
  stage_id            uuid not null references public.pipeline_stages(id) on delete restrict,
  lead_id             uuid references public.leads(id) on delete set null,
  contact_id          uuid references public.contacts(id) on delete set null,
  company_id          uuid references public.companies(id) on delete set null,
  amount_minor        bigint not null default 0 check (amount_minor >= 0),
  currency            char(3) not null default 'EGP',
  expected_close_date date,
  priority            text not null default 'medium'
                        check (priority in ('low', 'medium', 'high')),
  lost_reason         text,
  notes               text,
  owner_id            uuid references auth.users(id),
  created_by          uuid not null default auth.uid() references auth.users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index deals_tenant_created_idx on public.deals (tenant_id, created_at desc);
create index deals_stage_idx          on public.deals (stage_id);
create index deals_company_idx        on public.deals (company_id);
create index deals_contact_idx        on public.deals (contact_id);
create index deals_lead_idx           on public.deals (lead_id);

alter table public.deals enable row level security;
revoke all on table public.deals from anon, authenticated;
grant select, insert, update, delete on table public.deals to authenticated;

create policy deals_select on public.deals
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy deals_insert on public.deals
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy deals_update on public.deals
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy deals_delete on public.deals
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger deals_tenant_immutable before update of tenant_id on public.deals
  for each row execute function private.reject_tenant_change();
create trigger deals_touch before update on public.deals
  for each row execute function private.touch_updated_at();

-- Idempotent helper RPC to seed default stages for the active tenant
create or replace function public.ensure_default_pipeline_stages()
returns setof public.pipeline_stages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := (select private.active_tenant_id());
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if not exists (select 1 from public.pipeline_stages ps where ps.tenant_id = v_tenant) then
    insert into public.pipeline_stages (tenant_id, name, position, probability, color, is_won, is_lost, created_by)
    values
      (v_tenant, 'تواصل أولي',       10, 20,  'sky',     false, false, v_user),
      (v_tenant, 'تحديد الاحتياجات', 20, 40,  'teal',    false, false, v_user),
      (v_tenant, 'عرض سعر مرسل',    30, 65,  'violet',  false, false, v_user),
      (v_tenant, 'تفاوض ومراجعة',   40, 85,  'amber',   false, false, v_user),
      (v_tenant, 'تم التعاقد',       50, 100, 'emerald', true,  false, v_user),
      (v_tenant, 'مفقود',            60, 0,   'rose',    false, true,  v_user);
  end if;

  return query
  select *
  from public.pipeline_stages ps
  where ps.tenant_id = v_tenant
  order by ps.position asc, ps.created_at asc;
end;
$$;

revoke all on function public.ensure_default_pipeline_stages() from public, anon;
grant execute on function public.ensure_default_pipeline_stages() to authenticated;
