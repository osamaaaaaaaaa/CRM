-- What a customer asked for, as structured fields on the record they asked from.
--
-- «مطابقة تلقائية»: the rep types the area, the budget, the rooms and the unit type
-- once, on the lead, the deal or the contact, and the availability screen ranks the
-- units that fit instead of the rep hunting through the project list.
--
-- One row per record, enforced by a partial unique index per column rather than a
-- single composite key, because a lead, a deal and a contact are three different
-- parents and exactly one of them is set on any row.

create table public.match_criteria (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null default private.current_tenant_id()
                      references public.tenants(id) on delete cascade,
  lead_id           uuid references public.leads(id) on delete cascade,
  deal_id           uuid references public.deals(id) on delete cascade,
  contact_id        uuid references public.contacts(id) on delete cascade,
  project_id        uuid references public.projects(id) on delete set null,
  district          text check (district is null
                                or char_length(btrim(district)) between 1 and 80),
  budget_from_minor bigint check (budget_from_minor is null or budget_from_minor >= 0),
  budget_to_minor   bigint check (budget_to_minor is null or budget_to_minor >= 0),
  rooms             integer check (rooms is null or rooms between 0 and 20),
  unit_type         text check (unit_type is null
                                or unit_type in ('residential', 'commercial', 'administrative')),
  note              text,
  created_by        uuid not null default auth.uid() references auth.users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint match_criteria_one_record check (
    (case when lead_id is not null then 1 else 0 end)
    + (case when deal_id is not null then 1 else 0 end)
    + (case when contact_id is not null then 1 else 0 end) = 1
  ),
  constraint match_criteria_budget_order check (
    budget_from_minor is null
    or budget_to_minor is null
    or budget_from_minor <= budget_to_minor
  )
);

create unique index match_criteria_lead_idx on public.match_criteria (lead_id)
  where lead_id is not null;
create unique index match_criteria_deal_idx on public.match_criteria (deal_id)
  where deal_id is not null;
create unique index match_criteria_contact_idx on public.match_criteria (contact_id)
  where contact_id is not null;
create index match_criteria_tenant_idx on public.match_criteria (tenant_id);

alter table public.match_criteria enable row level security;
revoke all on table public.match_criteria from anon, authenticated;
grant select, insert, update, delete on table public.match_criteria to authenticated;

create policy match_criteria_select on public.match_criteria
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy match_criteria_insert on public.match_criteria
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy match_criteria_update on public.match_criteria
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy match_criteria_delete on public.match_criteria
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger match_criteria_tenant_immutable before update of tenant_id
  on public.match_criteria
  for each row execute function private.reject_tenant_change();
create trigger match_criteria_touch before update on public.match_criteria
  for each row execute function private.touch_updated_at();
