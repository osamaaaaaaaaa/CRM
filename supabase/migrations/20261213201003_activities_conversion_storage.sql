-- Activities, tasks, calls, WhatsApp logs, meetings, and notes
create table public.activities (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  kind         text not null default 'task'
                 check (kind in ('call', 'whatsapp', 'meeting', 'email', 'note', 'task')),
  subject      text not null check (char_length(btrim(subject)) between 1 and 200),
  description  text,
  due_at       timestamptz,
  completed_at timestamptz,
  priority     text not null default 'medium'
                 check (priority in ('low', 'medium', 'high')),
  lead_id      uuid references public.leads(id) on delete cascade,
  deal_id      uuid references public.deals(id) on delete cascade,
  contact_id   uuid references public.contacts(id) on delete cascade,
  company_id   uuid references public.companies(id) on delete cascade,
  assigned_to  uuid references auth.users(id),
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index activities_tenant_created_idx on public.activities (tenant_id, created_at desc);
create index activities_tenant_due_idx     on public.activities (tenant_id, due_at asc);
create index activities_lead_idx           on public.activities (lead_id);
create index activities_deal_idx           on public.activities (deal_id);
create index activities_contact_idx        on public.activities (contact_id);
create index activities_company_idx        on public.activities (company_id);

alter table public.activities enable row level security;
revoke all on table public.activities from anon, authenticated;
grant select, insert, update, delete on table public.activities to authenticated;

create policy activities_select on public.activities
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy activities_insert on public.activities
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy activities_update on public.activities
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy activities_delete on public.activities
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger activities_tenant_immutable before update of tenant_id on public.activities
  for each row execute function private.reject_tenant_change();
create trigger activities_touch before update on public.activities
  for each row execute function private.touch_updated_at();

-- Convert a lead into a contact (+ optional company + optional deal) atomically
create or replace function public.convert_lead_to_contact(
  p_lead_id           uuid,
  p_create_company    boolean default true,
  p_create_deal       boolean default false,
  p_deal_title        text default null,
  p_deal_amount_minor bigint default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := (select auth.uid());
  v_tenant     uuid := (select private.active_tenant_id());
  v_lead       record;
  v_company_id uuid;
  v_contact_id uuid;
  v_stage_id   uuid;
  v_deal_id    uuid;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_lead
  from public.leads l
  where l.id = p_lead_id
    and l.tenant_id = v_tenant;

  if v_lead.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_lead.converted_contact_id is not null then
    return v_lead.converted_contact_id;
  end if;

  if p_create_company and v_lead.company_name is not null and char_length(btrim(v_lead.company_name)) > 0 then
    insert into public.companies (tenant_id, name, phone, city, notes, owner_id, created_by)
    values (v_tenant, btrim(v_lead.company_name), v_lead.phone, v_lead.city, v_lead.notes, coalesce(v_lead.owner_id, v_user), v_user)
    returning id into v_company_id;
  end if;

  insert into public.contacts (
    tenant_id, company_id, name, job_title, phone, whatsapp, email, city, source, notes, owner_id, created_by
  )
  values (
    v_tenant,
    v_company_id,
    v_lead.name,
    v_lead.job_title,
    v_lead.phone,
    coalesce(v_lead.whatsapp, v_lead.phone),
    v_lead.email,
    v_lead.city,
    v_lead.source,
    v_lead.notes,
    coalesce(v_lead.owner_id, v_user),
    v_user
  )
  returning id into v_contact_id;

  update public.leads
     set status = 'qualified',
         converted_contact_id = v_contact_id
   where id = v_lead.id
     and tenant_id = v_tenant;

  if p_create_deal then
    perform public.ensure_default_pipeline_stages();

    select ps.id into v_stage_id
    from public.pipeline_stages ps
    where ps.tenant_id = v_tenant
      and ps.is_won = false
      and ps.is_lost = false
    order by ps.position asc
    limit 1;

    if v_stage_id is not null then
      insert into public.deals (
        tenant_id, title, stage_id, lead_id, contact_id, company_id, amount_minor, owner_id, created_by
      )
      values (
        v_tenant,
        coalesce(nullif(btrim(p_deal_title), ''), v_lead.name),
        v_stage_id,
        v_lead.id,
        v_contact_id,
        v_company_id,
        greatest(coalesce(p_deal_amount_minor, v_lead.amount_minor, 0), 0),
        coalesce(v_lead.owner_id, v_user),
        v_user
      )
      returning id into v_deal_id;
    end if;
  end if;

  insert into public.activities (
    tenant_id, kind, subject, completed_at, lead_id, contact_id, company_id, deal_id, created_by
  )
  values (
    v_tenant,
    'note',
    'تم تحويل العميل المحتمل إلى جهة اتصال معتمدة',
    now(),
    v_lead.id,
    v_contact_id,
    v_company_id,
    v_deal_id,
    v_user
  );

  return v_contact_id;
end;
$$;

revoke all on function public.convert_lead_to_contact(uuid, boolean, boolean, text, bigint) from public, anon;
grant execute on function public.convert_lead_to_contact(uuid, boolean, boolean, text, bigint) to authenticated;

-- Private storage bucket for tenant assets (company logos), one prefix per tenant
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tenant-assets',
  'tenant-assets',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

drop policy if exists tenant_assets_select on storage.objects;
create policy tenant_assets_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] = (select private.active_tenant_id())::text
  );

drop policy if exists tenant_assets_insert on storage.objects;
create policy tenant_assets_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] = (select private.active_tenant_id())::text
  );

drop policy if exists tenant_assets_update on storage.objects;
create policy tenant_assets_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] = (select private.active_tenant_id())::text
  )
  with check (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] = (select private.active_tenant_id())::text
  );

drop policy if exists tenant_assets_delete on storage.objects;
create policy tenant_assets_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] = (select private.active_tenant_id())::text
  );
