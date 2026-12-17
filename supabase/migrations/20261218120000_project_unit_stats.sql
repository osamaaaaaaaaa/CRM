-- Per-project unit rollups for the projects list and the project detail screen.
--
-- Why it exists: the projects screens showed «عدد الوحدات» and the availability breakdown
-- by loading the tenant's units into the browser and counting them there. The units query
-- is capped (PostgREST stops at 1000 rows, the app asked for 500), so past that size the
-- figures on the card were quietly wrong — a project with 1,200 units read as 500. A count
-- on a card has to come from the database that holds the rows.
--
-- Shape: one call for a whole page of projects (`p_project_ids`), so the list makes one
-- request instead of one per card. Rows with no units are simply absent; the caller shows
-- zero for a project it did not get a row back for.
--
-- Security: `security invoker`, so `units` row-level security applies to the caller exactly
-- as it does to a direct select. The function adds no reach: it cannot read a project the
-- caller cannot already read.

create or replace function public.project_unit_stats(p_project_ids uuid[])
returns table (
  project_id      uuid,
  total_count     bigint,
  available_count bigint,
  reserved_count  bigint,
  contracted_count bigint,
  sold_count      bigint,
  min_price_minor bigint,
  max_price_minor bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    u.project_id,
    count(*)::bigint,
    count(*) filter (where u.status = 'available')::bigint,
    count(*) filter (where u.status = 'reserved')::bigint,
    count(*) filter (where u.status = 'contracted')::bigint,
    count(*) filter (where u.status = 'sold')::bigint,
    min(nullif(u.price_minor, 0)),
    max(nullif(u.price_minor, 0))
  from public.units u
  where u.project_id = any(p_project_ids)
  group by u.project_id;
$$;

revoke all on function public.project_unit_stats(uuid[]) from public, anon;
grant execute on function public.project_unit_stats(uuid[]) to authenticated;

-- Counts for one project, for the detail screen's four stat tiles.
create or replace function public.project_unit_counts(p_project_id uuid)
returns table (
  total_count     bigint,
  available_count bigint,
  reserved_count  bigint,
  contracted_count bigint,
  sold_count      bigint,
  min_price_minor bigint,
  max_price_minor bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.total_count, s.available_count, s.reserved_count, s.contracted_count, s.sold_count,
         s.min_price_minor, s.max_price_minor
  from public.project_unit_stats(array[p_project_id]) s;
$$;

revoke all on function public.project_unit_counts(uuid) from public, anon;
grant execute on function public.project_unit_counts(uuid) to authenticated;
