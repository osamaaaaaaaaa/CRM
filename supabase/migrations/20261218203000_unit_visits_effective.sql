-- One instant per visit, for the tab, the sort and the row.
--
-- A visit stores scheduled_at, and it mirrors an activity whose due_at is the appointment's
-- real instant. On at least one live row the two disagree by two hours, so a screen that
-- filters on one and prints the other can show a December date inside the "upcoming" tab.
--
-- This view exposes the visit's own columns plus effective_scheduled_at: the activity's due_at
-- when the visit has one, and the stored column otherwise. The visits list filters, sorts and
-- prints that one column, so the three cannot disagree.
--
-- Read-only view over the caller's own rows (security_invoker), no data change.

create or replace view public.unit_visits_effective
with (security_invoker = true) as
select
  v.id,
  v.tenant_id,
  v.unit_id,
  v.lead_id,
  v.contact_id,
  v.title,
  v.scheduled_at,
  v.duration_minutes,
  v.status,
  v.outcome,
  v.notes,
  v.assigned_to,
  v.activity_id,
  v.completed_at,
  v.created_by,
  v.created_at,
  v.updated_at,
  coalesce(a.due_at, v.scheduled_at) as effective_scheduled_at
from public.unit_visits v
left join public.activities a on a.id = v.activity_id;

revoke all on public.unit_visits_effective from anon, authenticated;
grant select on public.unit_visits_effective to authenticated;
