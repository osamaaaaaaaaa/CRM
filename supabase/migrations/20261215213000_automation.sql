-- Automation rules and their run log.
--
-- A rule is a trigger, an optional cheap condition and one or two actions, written by the
-- tenant's own team in plain Arabic. This project has no server cron, so a rule is evaluated
-- in the browser: when the app opens (a catch-up pass over the records that match right now)
-- and again right after the record that triggers it changes. Nothing runs while the app is
-- closed, and the rules screen says so in one line instead of pretending otherwise.
--
-- automation_runs is the log and the idempotency key at the same time: one row per
-- (rule, record event). The unique constraint turns a second evaluation of the same event
-- into a no-op instead of a second reminder, which is what stops two open tabs from acting
-- twice on the same deal.
--
-- Nothing here alters or drops an existing object. Every statement is short because the
-- dashboard SQL editor truncates a long one silently; the readable form below is the same
-- set of statements, one per line group.

create table public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant_id()
    references public.tenants(id) on delete cascade,
  name text not null,
  trigger_type text not null
);

alter table public.automation_rules add column is_active boolean not null default true;
alter table public.automation_rules add column trigger_stage_id uuid
  references public.pipeline_stages(id) on delete cascade;
alter table public.automation_rules add column condition jsonb;
alter table public.automation_rules add column actions jsonb not null default '[]'::jsonb;
alter table public.automation_rules add column created_by uuid not null
  default auth.uid() references auth.users(id);
alter table public.automation_rules add column created_at timestamptz not null default now();
alter table public.automation_rules add column updated_at timestamptz not null default now();

alter table public.automation_rules add constraint automation_rules_name_len
  check (char_length(btrim(name)) between 1 and 120);
alter table public.automation_rules add constraint automation_rules_trigger
  check (trigger_type in ('deal_stage', 'lead_created', 'invoice_overdue'));
alter table public.automation_rules add constraint automation_rules_stage
  check ((trigger_type = 'deal_stage') = (trigger_stage_id is not null));
alter table public.automation_rules add constraint automation_rules_actions
  check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) between 1 and 2);
alter table public.automation_rules add constraint automation_rules_condition
  check (condition is null or jsonb_typeof(condition) = 'object');

create index automation_rules_tenant_idx on public.automation_rules (tenant_id, created_at desc);
create index automation_rules_stage_idx on public.automation_rules (trigger_stage_id);

alter table public.automation_rules enable row level security;
revoke all on table public.automation_rules from anon, authenticated;
grant select, insert, update, delete on table public.automation_rules to authenticated;

create policy automation_rules_select on public.automation_rules
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy automation_rules_insert on public.automation_rules
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy automation_rules_update on public.automation_rules
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy automation_rules_delete on public.automation_rules
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger automation_rules_tenant_immutable before update of tenant_id
  on public.automation_rules
  for each row execute function private.reject_tenant_change();
create trigger automation_rules_touch before update on public.automation_rules
  for each row execute function private.touch_updated_at();

-- The run log. One row per rule per record event, and the unique key is what makes a
-- repeated evaluation harmless.

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default private.current_tenant_id()
    references public.tenants(id) on delete cascade,
  rule_id uuid not null references public.automation_rules(id) on delete cascade,
  dedupe_key text not null,
  record_type text not null,
  record_id uuid not null
);

alter table public.automation_runs add column record_label text not null default '';
alter table public.automation_runs add column summary text not null default '';
alter table public.automation_runs add column status text not null default 'done';
alter table public.automation_runs add column error text;
alter table public.automation_runs add column created_by uuid not null
  default auth.uid() references auth.users(id);
alter table public.automation_runs add column created_at timestamptz not null default now();

alter table public.automation_runs add constraint automation_runs_record
  check (record_type in ('deal', 'lead', 'invoice'));
alter table public.automation_runs add constraint automation_runs_status
  check (status in ('done', 'failed'));
alter table public.automation_runs add constraint automation_runs_dedupe_len
  check (char_length(dedupe_key) between 1 and 200);
alter table public.automation_runs add constraint automation_runs_label_len
  check (char_length(record_label) <= 200);
alter table public.automation_runs add constraint automation_runs_summary_len
  check (char_length(summary) <= 400);
alter table public.automation_runs add constraint automation_runs_once
  unique (tenant_id, rule_id, dedupe_key);

create index automation_runs_tenant_idx on public.automation_runs (tenant_id, created_at desc);
create index automation_runs_rule_idx on public.automation_runs (rule_id, created_at desc);

alter table public.automation_runs enable row level security;
revoke all on table public.automation_runs from anon, authenticated;
grant select, insert, update, delete on table public.automation_runs to authenticated;

create policy automation_runs_select on public.automation_runs
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy automation_runs_insert on public.automation_runs
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy automation_runs_update on public.automation_runs
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy automation_runs_delete on public.automation_runs
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger automation_runs_tenant_immutable before update of tenant_id
  on public.automation_runs
  for each row execute function private.reject_tenant_change();
