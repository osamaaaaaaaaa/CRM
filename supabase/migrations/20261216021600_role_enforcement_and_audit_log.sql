-- Role enforcement in the database, and an append-only audit log.
--
-- The hole this closes: every policy on the business tables checked the tenant and nothing
-- else, so any active member could write with the API whatever their role said. A viewer
-- could insert a lead with a REST call, and a support member could rewrite an invoice.
-- The role lives in `memberships`, and `private.current_member_role()` (added with
-- sales_targets) already reads it there instead of trusting the `tenant_role` claim in the
-- token, so a demoted member loses the pen on their next query, not on their next sign-in.
--
-- Two layers, on purpose:
--   1. Policies. The insert/update/delete policy on each business table now carries the
--      role predicate, so PostgREST refuses the write for the caller before it runs.
--   2. A row trigger. Policies do not protect a `security definer` RPC: inside one, the
--      caller's role is not re-checked, and a viewer calling `convert_lead_to_contact()`
--      would still insert a contact. `private.enforce_member_role_write()` runs as a BEFORE
--      trigger on the same tables, so every write path is covered, including the RPCs that
--      predate this slice. Requests with no end user in the token (service_role, the SQL
--      editor, migrations, seeds) are not member writes and pass through.
--
-- Role matrix after this migration:
--   owner, admin      write everything
--   sales             write business records and money records
--   support           write business records, but no money record and no money column
--                     (any *_minor amount, vat_rate_bp, currency, commission terms)
--   viewer            read only: no insert, no update, no delete anywhere
-- Tables that were already narrower than this (custom_fields, lead_distribution,
-- sales_targets, tenants, memberships) are left exactly as they were.
--
-- The audit log is written by triggers, never by the client: `public.activity_log` has no
-- insert, update or delete grant for `anon` or `authenticated`, and a trigger refuses
-- update and delete even for a role that somehow got one. Reads are limited by policy to
-- the owner and admin of the tenant.

-- ---------------------------------------------------------------------------------------
-- 1. Role helpers
-- ---------------------------------------------------------------------------------------

-- Writing a business record: every member role except the viewer.
create or replace function private.can_write_business()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.current_member_role() in ('owner', 'admin', 'sales', 'support'), false)
$$;

-- Writing a money record: the viewer and the support desk are both out.
create or replace function private.can_write_money()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.current_member_role() in ('owner', 'admin', 'sales'), false)
$$;

revoke execute on function private.can_write_business() from public, anon;
revoke execute on function private.can_write_money()    from public, anon;
grant  execute on function private.can_write_business() to authenticated;
grant  execute on function private.can_write_money()    to authenticated;

-- The money columns of a row, before and after, as a sorted list of the ones that moved.
-- On insert there is no "before", so only a real amount counts: a null, a zero or an empty
-- string is the column's default and not a money decision.
create or replace function private.money_fields_changed(p_before jsonb, p_after jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(k order by k), '{}'::text[])
  from jsonb_object_keys(p_after) as k
  where (
          k like '%\_minor' escape '\'
          or k in ('vat_rate_bp', 'currency', 'commission_percent', 'commission_type')
        )
    and (
          (p_before is not null and p_before -> k is distinct from p_after -> k)
          or (
               p_before is null
               and p_after -> k is not null
               and p_after -> k not in ('null'::jsonb, '0'::jsonb, '""'::jsonb)
               and (k like '%\_minor' escape '\')
             )
        )
$$;

revoke execute on function private.money_fields_changed(jsonb, jsonb) from public, anon;
grant  execute on function private.money_fields_changed(jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. The write guard, attached to every business table
-- ---------------------------------------------------------------------------------------

create or replace function private.enforce_member_role_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_role  text;
  v_kind  text := coalesce(tg_argv[0], 'business');
  v_row   jsonb;
  v_old   jsonb;
  v_money text[];
begin
  -- No end user in the token: service_role, a migration, a seed, the SQL editor.
  if v_actor is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_role := private.current_member_role();

  if v_role is null then
    raise exception 'no_membership' using errcode = '42501';
  end if;

  if v_role = 'viewer' then
    raise exception 'viewer_cannot_write' using errcode = '42501';
  end if;

  if v_kind = 'money' and v_role = 'support' then
    raise exception 'support_cannot_change_money' using errcode = '42501';
  end if;

  -- On a business table the support desk may still write the record, but not the money in
  -- it: a unit's price, a lead's amount, a company's revenue.
  if v_kind = 'business' and v_role = 'support' then
    v_row := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
    v_old := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
    v_money := private.money_fields_changed(v_old, v_row);
    if array_length(v_money, 1) > 0 then
      raise exception 'support_cannot_change_money' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function private.enforce_member_role_write() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Policies: the same predicate, at the table
-- ---------------------------------------------------------------------------------------

do $$
declare
  spec record;
  v_roles text;
begin
  for spec in
    select * from (values
      ('leads',           'business'),
      ('deals',           'money'),
      ('contacts',        'business'),
      ('companies',       'business'),
      ('quotations',      'money'),
      ('quotation_lines', 'money'),
      ('invoices',        'money'),
      ('invoice_lines',   'money'),
      ('projects',        'business'),
      ('units',           'business'),
      ('unit_photos',     'business'),
      ('brokers',         'money'),
      ('unit_holds',      'business'),
      ('unit_visits',     'business'),
      ('activities',      'business'),
      ('pipeline_stages', 'business'),
      ('automation_rules','business'),
      ('automation_runs', 'business')
    ) as v(tbl, kind)
  loop
    if to_regclass('public.' || spec.tbl) is null then
      continue;
    end if;

    v_roles := case spec.kind
      when 'money' then '(select private.can_write_money())'
      else '(select private.can_write_business())'
    end;

    execute format('drop policy if exists %I on public.%I', spec.tbl || '_insert', spec.tbl);
    execute format($f$
      create policy %I on public.%I
        for insert to authenticated
        with check (tenant_id = (select private.active_tenant_id())
                    and created_by = (select auth.uid())
                    and %s)
    $f$, spec.tbl || '_insert', spec.tbl, v_roles);

    execute format('drop policy if exists %I on public.%I', spec.tbl || '_update', spec.tbl);
    execute format($f$
      create policy %I on public.%I
        for update to authenticated
        using (tenant_id = (select private.active_tenant_id()) and %s)
        with check (tenant_id = (select private.active_tenant_id()) and %s)
    $f$, spec.tbl || '_update', spec.tbl, v_roles, v_roles);

    execute format('drop policy if exists %I on public.%I', spec.tbl || '_delete', spec.tbl);
    execute format($f$
      create policy %I on public.%I
        for delete to authenticated
        using (tenant_id = (select private.active_tenant_id()) and %s)
    $f$, spec.tbl || '_delete', spec.tbl, v_roles);
  end loop;
end $$;

-- The guard trigger, on the same tables plus the money tables that only the RPCs write.
do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('leads',           'business'),
      ('deals',           'money'),
      ('contacts',        'business'),
      ('companies',       'business'),
      ('quotations',      'money'),
      ('quotation_lines', 'money'),
      ('invoices',        'money'),
      ('invoice_lines',   'money'),
      ('projects',        'business'),
      ('units',           'business'),
      ('unit_photos',     'business'),
      ('brokers',         'money'),
      ('unit_holds',      'business'),
      ('unit_visits',     'business'),
      ('activities',      'business'),
      ('pipeline_stages', 'business'),
      ('automation_rules','business'),
      ('automation_runs', 'business'),
      ('payment_plans',   'money'),
      ('installments',    'money'),
      ('sales_targets',   'money')
    ) as v(tbl, kind)
  loop
    if to_regclass('public.' || spec.tbl) is null then
      continue;
    end if;

    execute format('drop trigger if exists %I on public.%I', spec.tbl || '_role_guard', spec.tbl);
    execute format(
      'create trigger %I before insert or update or delete on public.%I
         for each row execute function private.enforce_member_role_write(%L)',
      spec.tbl || '_role_guard', spec.tbl, spec.kind
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------
-- 4. سجل التدقيق: the append-only audit log
-- ---------------------------------------------------------------------------------------

create table if not exists public.activity_log (
  id             bigint generated always as identity primary key,
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  table_name     text not null,
  record_id      uuid not null,
  action         text not null check (action in ('insert', 'update', 'delete')),
  actor_id       uuid,
  actor_email    text,
  actor_role     text,
  changed_fields text[] not null default '{}'::text[],
  before_values  jsonb,
  after_values   jsonb,
  occurred_at    timestamptz not null default now()
);

comment on table public.activity_log is
  'Append-only audit trail written by triggers. No client role may insert, update or delete.';
comment on column public.activity_log.changed_fields is
  'The field names that changed. The values for those fields are in before_values/after_values.';

create index if not exists activity_log_tenant_time_idx
  on public.activity_log (tenant_id, occurred_at desc);
create index if not exists activity_log_tenant_table_idx
  on public.activity_log (tenant_id, table_name, occurred_at desc);
create index if not exists activity_log_tenant_actor_idx
  on public.activity_log (tenant_id, actor_id, occurred_at desc);
create index if not exists activity_log_record_idx
  on public.activity_log (tenant_id, table_name, record_id, occurred_at desc);

alter table public.activity_log enable row level security;
revoke all on table public.activity_log from anon, authenticated;
grant select on table public.activity_log to authenticated;

drop policy if exists activity_log_select on public.activity_log;
create policy activity_log_select on public.activity_log
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

-- Append-only, enforced where the grants are, not only by them: no UPDATE, no DELETE,
-- whatever role reaches the table. Rows leave with the tenant, and only with the tenant.
create or replace function private.activity_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'activity_log_is_append_only' using errcode = '42501';
end;
$$;

revoke execute on function private.activity_log_append_only() from public, anon, authenticated;

drop trigger if exists activity_log_append_only on public.activity_log;
create trigger activity_log_append_only
  before update or delete on public.activity_log
  for each row execute function private.activity_log_append_only();

-- ---------------------------------------------------------------------------------------
-- 5. The trigger that writes it
-- ---------------------------------------------------------------------------------------

-- A row as the log may store it: secret-looking columns never enter the log, whatever the
-- table. Nothing in the audited set holds a token today; this keeps it that way when one
-- grows a credential column later.
create or replace function private.audit_safe_row(p_row jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(p_row)
  where key not like '%token%'
    and key not like '%secret%'
    and key not like '%password%'
    and key not like '%credential%'
    and key not like '%api_key%'
$$;

revoke execute on function private.audit_safe_row(jsonb) from public, anon, authenticated;

create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after  jsonb;
  v_keys   text[];
  v_actor  uuid := (select auth.uid());
  v_email  text;
  v_record record;
begin
  v_record := case when tg_op = 'DELETE' then old else new end;

  if tg_op = 'INSERT' then
    v_after := private.audit_safe_row(to_jsonb(new));
    select coalesce(array_agg(k order by k), '{}'::text[]) into v_keys
      from jsonb_object_keys(v_after) as k;
  elsif tg_op = 'UPDATE' then
    v_before := private.audit_safe_row(to_jsonb(old));
    v_after  := private.audit_safe_row(to_jsonb(new));
    select coalesce(array_agg(k order by k), '{}'::text[]) into v_keys
      from jsonb_object_keys(v_after) as k
     where v_after -> k is distinct from v_before -> k;
    -- A write that changed nothing is not an event.
    if array_length(v_keys, 1) is null then
      return new;
    end if;
    select jsonb_object_agg(k, v_before -> k) into v_before from unnest(v_keys) as k;
    select jsonb_object_agg(k, v_after  -> k) into v_after  from unnest(v_keys) as k;
  else
    v_before := private.audit_safe_row(to_jsonb(old));
    select coalesce(array_agg(k order by k), '{}'::text[]) into v_keys
      from jsonb_object_keys(v_before) as k;
  end if;

  if v_actor is not null then
    select u.email into v_email from auth.users u where u.id = v_actor;
    v_email := coalesce(v_email, (select auth.jwt() ->> 'email'));
  end if;

  insert into public.activity_log (
    tenant_id, table_name, record_id, action,
    actor_id, actor_email, actor_role, changed_fields, before_values, after_values
  ) values (
    v_record.tenant_id,
    tg_table_name,
    v_record.id,
    lower(tg_op),
    v_actor,
    v_email,
    private.current_member_role(),
    v_keys,
    v_before,
    v_after
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function private.audit_row() from public, anon, authenticated;

-- One trigger per audited table. The list is the eight the product calls the main business
-- records, plus the two that hold the payment schedule: this schema has no `payments` table,
-- the money lives in `installments` and `payment_plans`.
do $$
declare
  t text;
  v_tables text[] := array[
    'leads', 'deals', 'contacts', 'companies',
    'quotations', 'invoices', 'units', 'projects',
    'payment_plans', 'installments'
  ];
begin
  foreach t in array v_tables loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function private.audit_row()',
      t || '_audit', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------
-- 6. Who appears in the log, for the screen's person filter
-- ---------------------------------------------------------------------------------------

create or replace function public.activity_log_actors()
returns table (actor_id uuid, actor_email text, events bigint)
language sql
stable
set search_path = ''
as $$
  select a.actor_id, max(a.actor_email) as actor_email, count(*) as events
  from public.activity_log a
  where a.tenant_id = (select private.active_tenant_id())
  group by a.actor_id
  order by count(*) desc, max(a.actor_email) asc
$$;

revoke all on function public.activity_log_actors() from public, anon;
grant execute on function public.activity_log_actors() to authenticated;
