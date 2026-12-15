-- Sales targets: what one member of the team is expected to close in one month.
--
-- One row per member per Cairo month. The month's target is the sum of its rows, so the
-- number the forecast is measured against has exactly one home: there is no tenant-level
-- target column to disagree with the per-person rows, and no second money column anywhere.
--
-- Money is integer piastres in `target_minor`, like every other money column in this schema.
-- The month is stored as its first day in `period_start`, enforced by a check, so two rows
-- can never describe the same month for the same person (the unique constraint below).
--
-- Reading is open to every member of the tenant: a salesperson has to be able to see the
-- number they are measured against. Writing is limited to the owner and the admin, and that
-- role is read from `memberships` through `private.current_member_role()`, not from the JWT
-- claim, so a demoted admin loses the pen on their next query instead of on their next token.

-- The caller's role from the authority table, not from the token.
create or replace function private.current_member_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role::text
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.tenant_id = private.current_tenant_id()
    and m.status = 'active'
$$;

revoke execute on function private.current_member_role() from public, anon;
grant  execute on function private.current_member_role() to authenticated;

create table public.sales_targets (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  target_minor bigint not null check (target_minor >= 0),
  currency     char(3) not null default 'EGP',
  note         text,
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (tenant_id, user_id, period_start),
  check (period_start = date_trunc('month', period_start)::date)
);

create index sales_targets_tenant_period_idx on public.sales_targets (tenant_id, period_start desc);
create index sales_targets_user_idx on public.sales_targets (user_id);

alter table public.sales_targets enable row level security;
revoke all on table public.sales_targets from anon, authenticated;
grant select, insert, update, delete on table public.sales_targets to authenticated;

create policy sales_targets_select on public.sales_targets
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy sales_targets_insert on public.sales_targets
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.current_member_role()) in ('owner', 'admin'));

create policy sales_targets_update on public.sales_targets
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) in ('owner', 'admin'));

create policy sales_targets_delete on public.sales_targets
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create trigger sales_targets_tenant_immutable before update of tenant_id on public.sales_targets
  for each row execute function private.reject_tenant_change();
create trigger sales_targets_touch before update on public.sales_targets
  for each row execute function private.touch_updated_at();
