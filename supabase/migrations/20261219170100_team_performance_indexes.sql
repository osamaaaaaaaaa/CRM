-- ---------------------------------------------------------------------------------------
-- The indexes «أداء الفريق» reads through.
--
-- `team_performance` groups leads, deals and tasks by owner, and every list a member page
-- opens filters the same way. The existing indexes are all on `(tenant_id, created_at)` or on
-- a single foreign key, so each of those reads walked the tenant's rows.
--
-- A read-only change in effect: three indexes, no column, no policy, no data.
-- ---------------------------------------------------------------------------------------

create index if not exists leads_tenant_owner_touch_idx
  on public.leads (tenant_id, owner_id, updated_at desc);

create index if not exists deals_tenant_owner_touch_idx
  on public.deals (tenant_id, owner_id, updated_at desc);

create index if not exists activities_tenant_assignee_due_idx
  on public.activities (tenant_id, assigned_to, due_at asc);
