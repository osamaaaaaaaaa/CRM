-- ---------------------------------------------------------------------------------------
-- dashboard_deal_totals: the dashboard's stage chart and its two deal counters.
--
-- dashboard_snapshot already carries the money totals. What the dashboard still had to work
-- out in the browser was, per stage, how many deals sit there and what they are worth, plus
-- how many deals are open and how many are won. Those came from every deal row in the tenant
-- loaded into the page, which at volume is both slow and a number nobody could check.
--
-- Returns jsonb:
--   openCount, wonCount, lostCount, dealCount
--   stages: [{stageId, count, totalMinor, weightedMinor, isWon, isLost}]
-- Counts include closed deals in their stage; the stage flags say which is which.
--
-- Read-only: counts and sums, no data change.
-- ---------------------------------------------------------------------------------------

create or replace function public.dashboard_deal_totals()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select
      d.stage_id,
      d.amount_minor,
      s.is_won,
      s.is_lost,
      s.probability
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
  ),
  per_stage as (
    select
      o.stage_id,
      count(*)::bigint as count,
      coalesce(sum(o.amount_minor), 0)::bigint as total_minor,
      coalesce(sum(round(o.amount_minor * o.probability / 100.0)), 0)::bigint as weighted_minor,
      bool_or(o.is_won) as is_won,
      bool_or(o.is_lost) as is_lost
    from scoped o
    group by o.stage_id
  ),
  totals as (
    select
      count(*)::bigint as deal_count,
      count(*) filter (where not is_won and not is_lost)::bigint as open_count,
      count(*) filter (where is_won)::bigint as won_count,
      count(*) filter (where is_lost)::bigint as lost_count
    from scoped
  )
  select jsonb_build_object(
    'dealCount', t.deal_count,
    'openCount', t.open_count,
    'wonCount', t.won_count,
    'lostCount', t.lost_count,
    'stages', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'stageId', p.stage_id,
            'count', p.count,
            'totalMinor', p.total_minor,
            'weightedMinor', p.weighted_minor,
            'isWon', p.is_won,
            'isLost', p.is_lost
          )
          order by p.stage_id
        )
        from per_stage p
      ),
      '[]'::jsonb
    )
  )
  from totals t;
$$;

revoke all on function public.dashboard_deal_totals() from public, anon;
grant execute on function public.dashboard_deal_totals() to authenticated;
