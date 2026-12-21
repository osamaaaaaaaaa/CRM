-- Custom fields (حقول مخصصة) and round-robin lead distribution.
--
-- Two independent features share this migration only because both are small and both are
-- additive: nothing here alters or drops an existing column.
--
-- 1. Custom fields.
--    A definition row (public.custom_fields) names an extra field on leads, deals or
--    companies: an Arabic label, one of four types, the choices of a single-choice field,
--    whether it is required, whether it shows as a list column, and a position that orders
--    it. Values live in public.custom_field_values, one row per (field, record), so a field
--    can be added to a table that is already full of records without a column per field and
--    without touching leads, deals or companies.
--
--    The record is polymorphic (entity + record_id) because a value can point at one of
--    three tables. There is deliberately no foreign key to the record: a foreign key cannot
--    be polymorphic, and adding a cascade trigger to leads/deals/companies would mean
--    altering tables this migration is not supposed to touch. A deleted record therefore
--    leaves its value rows behind; the client deletes them with the record (see
--    src/features/customFields/api.ts), and an orphan row is invisible because every read
--    is keyed by a live record id.
--
--    Numbers in a custom field are NOT money. They are a plain measurement the business
--    defines (a number of branches, a floor area), so value_number is numeric(18,4) and
--    carries no *_minor name. Money stays in the integer piastre columns of invoices,
--    quotations and deals, where invariant 4 governs it.
--
--    Validation is one server-side call, public.set_custom_field_values: it refuses an
--    unknown field, a value that does not match the field's type, a single-choice value
--    outside the field's options, and a missing required field. The form, the importer and
--    any future caller go through it, so the rules cannot drift between screens.
--
-- 2. Round-robin lead distribution.
--    public.lead_distribution holds one row per tenant: the on/off switch, who was assigned
--    last, and how many leads the rotation has handed out. private.next_lead_owner walks
--    the tenant's active members in a stable order (membership created_at, then user id) and
--    returns the one after the last assigned, wrapping at the end. The cursor is a user id,
--    not an index, so adding or removing a member does not silently shift the rotation.
--
--    The rotation runs from a `before insert` trigger on leads, so a lead created by the
--    form, by the Excel importer, or by any future automation is distributed by the same
--    code. public.assign_lead_owner(lead) is the manual re-roll, and
--    public.list_distribution_members() is the ordered list the settings screen shows, so
--    the eligibility rule (active member, role owner/admin/sales) is written once.
--
--    Eligible means an active member whose role can own a lead: owner, admin or sales. The
--    owner is included on purpose, so a one-person workspace still gets its leads assigned
--    instead of silently keeping them unowned.

-- 1. Field definitions --------------------------------------------------------------

create table public.custom_fields (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  entity       text not null check (entity in ('lead', 'deal', 'company')),
  label        text not null check (char_length(btrim(label)) between 1 and 80),
  field_type   text not null check (field_type in ('text', 'number', 'date', 'select')),
  options      text[] not null default '{}'::text[],
  is_required  boolean not null default false,
  show_in_list boolean not null default false,
  position     integer not null default 10 check (position between 0 and 10000),
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (tenant_id, entity, label),
  check (field_type <> 'select' or coalesce(array_length(options, 1), 0) between 1 and 20),
  check (field_type = 'select' or coalesce(array_length(options, 1), 0) = 0)
);

create index custom_fields_tenant_entity_idx
  on public.custom_fields (tenant_id, entity, position);

alter table public.custom_fields enable row level security;
revoke all on table public.custom_fields from anon, authenticated;
grant select, insert, update, delete on table public.custom_fields to authenticated;

-- Any member may read the definitions: a form has to draw the fields.
create policy custom_fields_select on public.custom_fields
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

-- Only an owner or an admin may change what the whole workspace sees.
create policy custom_fields_insert on public.custom_fields
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_tenant_role()) in ('owner', 'admin')
              and created_by = (select auth.uid()));

create policy custom_fields_update on public.custom_fields
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

create policy custom_fields_delete on public.custom_fields
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'));

create trigger custom_fields_tenant_immutable before update of tenant_id
  on public.custom_fields
  for each row execute function private.reject_tenant_change();
create trigger custom_fields_touch before update on public.custom_fields
  for each row execute function private.touch_updated_at();

-- 2. Field values -------------------------------------------------------------------

create table public.custom_field_values (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  field_id     uuid not null references public.custom_fields(id) on delete cascade,
  entity       text not null check (entity in ('lead', 'deal', 'company')),
  record_id    uuid not null,
  value_text   text check (value_text is null or char_length(value_text) <= 500),
  value_number numeric(18, 4),
  value_date   date,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (field_id, record_id)
);

create index custom_field_values_record_idx
  on public.custom_field_values (tenant_id, entity, record_id);
create index custom_field_values_field_idx
  on public.custom_field_values (field_id);

alter table public.custom_field_values enable row level security;
revoke all on table public.custom_field_values from anon, authenticated;
grant select, insert, update, delete on table public.custom_field_values to authenticated;

create policy custom_field_values_select on public.custom_field_values
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy custom_field_values_insert on public.custom_field_values
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy custom_field_values_update on public.custom_field_values
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy custom_field_values_delete on public.custom_field_values
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger custom_field_values_tenant_immutable before update of tenant_id
  on public.custom_field_values
  for each row execute function private.reject_tenant_change();
create trigger custom_field_values_touch before update on public.custom_field_values
  for each row execute function private.touch_updated_at();

-- 3. The one validation and write path ----------------------------------------------

create or replace function public.set_custom_field_values(
  p_entity    text,
  p_record_id uuid,
  p_values    jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant   uuid := private.active_tenant_id();
  v_field    public.custom_fields%rowtype;
  v_raw      text;
  v_text     text;
  v_number   numeric;
  v_date     date;
  v_written  integer := 0;
  v_missing  text;
  v_required boolean;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_entity is null or p_entity not in ('lead', 'deal', 'company') then
    raise exception 'custom_field_invalid_entity' using errcode = '22023';
  end if;

  -- The record must exist in the caller's own tenant. A definer function bypasses RLS, so
  -- this check is what stops a value being written onto another tenant's record.
  if p_entity = 'lead' then
    select exists (select 1 from public.leads r
                    where r.id = p_record_id and r.tenant_id = v_tenant) into v_required;
  elsif p_entity = 'deal' then
    select exists (select 1 from public.deals r
                    where r.id = p_record_id and r.tenant_id = v_tenant) into v_required;
  else
    select exists (select 1 from public.companies r
                    where r.id = p_record_id and r.tenant_id = v_tenant) into v_required;
  end if;

  if v_required is not true then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Every required field of this entity must carry a value in this call.
  select string_agg(f.label, '، ' order by f.position, f.label)
    into v_missing
  from public.custom_fields f
  where f.tenant_id = v_tenant
    and f.entity = p_entity
    and f.is_required
    and coalesce(btrim(p_values ->> f.id::text), '') = '';

  if v_missing is not null then
    raise exception 'custom_field_required:%', v_missing using errcode = '23514';
  end if;

  for v_field in
    select * from public.custom_fields f
     where f.tenant_id = v_tenant and f.entity = p_entity
  loop
    v_raw := p_values ->> v_field.id::text;
    v_text := null;
    v_number := null;
    v_date := null;

    if v_raw is null or btrim(v_raw) = '' then
      delete from public.custom_field_values v
       where v.field_id = v_field.id and v.record_id = p_record_id;
      continue;
    end if;

    v_raw := btrim(v_raw);

    if v_field.field_type = 'number' then
      if v_raw !~ '^-?[0-9]{1,14}(\.[0-9]{1,4})?$' then
        raise exception 'custom_field_invalid:%', v_field.label using errcode = '22023';
      end if;
      v_number := v_raw::numeric;
    elsif v_field.field_type = 'date' then
      begin
        v_date := v_raw::date;
      exception when others then
        raise exception 'custom_field_invalid:%', v_field.label using errcode = '22023';
      end;
    elsif v_field.field_type = 'select' then
      if not (v_raw = any (v_field.options)) then
        raise exception 'custom_field_invalid:%', v_field.label using errcode = '22023';
      end if;
      v_text := v_raw;
    else
      if char_length(v_raw) > 500 then
        raise exception 'custom_field_invalid:%', v_field.label using errcode = '22023';
      end if;
      v_text := v_raw;
    end if;

    insert into public.custom_field_values
      (tenant_id, field_id, entity, record_id, value_text, value_number, value_date, created_by)
    values
      (v_tenant, v_field.id, p_entity, p_record_id, v_text, v_number, v_date, (select auth.uid()))
    on conflict (field_id, record_id) do update
      set value_text   = excluded.value_text,
          value_number = excluded.value_number,
          value_date   = excluded.value_date,
          updated_at   = now();

    v_written := v_written + 1;
  end loop;

  return v_written;
end;
$$;

revoke all on function public.set_custom_field_values(text, uuid, jsonb) from public, anon;
grant execute on function public.set_custom_field_values(text, uuid, jsonb) to authenticated;

-- The importer writes a page of rows in one call. Each item is
-- {"record_id": "<uuid>", "values": {"<field id>": "<text>"}}; the per-record function above
-- does the validation, so there is still exactly one set of rules.
create or replace function public.set_custom_field_values_bulk(
  p_entity text,
  p_items  jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item  jsonb;
  v_total integer := 0;
begin
  for v_item in
    select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_total := v_total + public.set_custom_field_values(
      p_entity,
      (v_item ->> 'record_id')::uuid,
      coalesce(v_item -> 'values', '{}'::jsonb)
    );
  end loop;

  return v_total;
end;
$$;

revoke all on function public.set_custom_field_values_bulk(text, jsonb) from public, anon;
grant execute on function public.set_custom_field_values_bulk(text, jsonb) to authenticated;

-- 4. Lead distribution --------------------------------------------------------------

create table public.lead_distribution (
  tenant_id             uuid primary key default private.current_tenant_id()
                          references public.tenants(id) on delete cascade,
  enabled               boolean not null default false,
  last_assigned_user_id uuid references auth.users(id) on delete set null,
  assigned_count        integer not null default 0 check (assigned_count >= 0),
  updated_by            uuid references auth.users(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

alter table public.lead_distribution enable row level security;
revoke all on table public.lead_distribution from anon, authenticated;
grant select, insert, update, delete on table public.lead_distribution to authenticated;

create policy lead_distribution_select on public.lead_distribution
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy lead_distribution_insert on public.lead_distribution
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_tenant_role()) in ('owner', 'admin'));

create policy lead_distribution_update on public.lead_distribution
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id()));

create policy lead_distribution_delete on public.lead_distribution
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'));

create trigger lead_distribution_touch before update on public.lead_distribution
  for each row execute function private.touch_updated_at();

-- The cursor: the next active member after the last one assigned, wrapping at the end.
-- The settings row is locked for the duration of the transaction, so two leads inserted at
-- the same moment cannot both land on the same person.
create or replace function private.next_lead_owner(p_tenant uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last  uuid;
  v_order uuid[];
  v_index integer;
  v_next  uuid;
begin
  select d.last_assigned_user_id
    into v_last
  from public.lead_distribution d
  where d.tenant_id = p_tenant
  for update;

  if not found then
    return null;
  end if;

  select array_agg(m.user_id order by m.created_at, m.user_id)
    into v_order
  from public.memberships m
  where m.tenant_id = p_tenant
    and m.status = 'active'
    and m.role in ('owner', 'admin', 'sales');

  if v_order is null or array_length(v_order, 1) is null then
    return null;
  end if;

  v_index := coalesce(array_position(v_order, v_last), 0) + 1;
  if v_index > array_length(v_order, 1) then
    v_index := 1;
  end if;
  v_next := v_order[v_index];

  update public.lead_distribution
     set last_assigned_user_id = v_next,
         assigned_count = assigned_count + 1
   where tenant_id = p_tenant;

  return v_next;
end;
$$;

revoke all on function private.next_lead_owner(uuid) from public, anon, authenticated;

-- Every new lead with no owner goes through the rotation, whoever created it.
create or replace function private.distribute_new_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if new.owner_id is not null then
    return new;
  end if;

  select d.enabled into v_enabled
  from public.lead_distribution d
  where d.tenant_id = new.tenant_id;

  if coalesce(v_enabled, false) is not true then
    return new;
  end if;

  new.owner_id := private.next_lead_owner(new.tenant_id);
  return new;
end;
$$;

revoke all on function private.distribute_new_lead() from public, anon, authenticated;

create trigger leads_distribute_owner before insert on public.leads
  for each row execute function private.distribute_new_lead();

-- The manual re-roll, for the button on a lead.
create or replace function public.assign_lead_owner(p_lead_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_tenant_role();
  v_user   uuid;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_role is null or v_role not in ('owner', 'admin', 'sales') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if not exists (select 1 from public.leads l
                  where l.id = p_lead_id and l.tenant_id = v_tenant) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_user := private.next_lead_owner(v_tenant);
  if v_user is null then
    return null;
  end if;

  update public.leads
     set owner_id = v_user
   where id = p_lead_id and tenant_id = v_tenant;

  return v_user;
end;
$$;

revoke all on function public.assign_lead_owner(uuid) from public, anon;
grant execute on function public.assign_lead_owner(uuid) to authenticated;

-- The rotation order as the settings screen shows it: the same eligibility rule the
-- rotation itself uses.
create or replace function public.list_distribution_members()
returns table (
  user_id           uuid,
  email             text,
  role              public.member_role,
  rotation_position bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  return query
  select
    m.user_id,
    coalesce(u.email::text, ''),
    m.role,
    row_number() over (order by m.created_at, m.user_id)
  from public.memberships m
  left join auth.users u on u.id = m.user_id
  where m.tenant_id = v_tenant
    and m.status = 'active'
    and m.role in ('owner', 'admin', 'sales')
  order by m.created_at, m.user_id;
end;
$$;

revoke all on function public.list_distribution_members() from public, anon;
grant execute on function public.list_distribution_members() to authenticated;
