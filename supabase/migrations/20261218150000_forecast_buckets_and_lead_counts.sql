-- Two more aggregates the last two screens need, so no figure on them comes from the browser.
--
-- 1. `lead_status_counts()` — the dashboard's lead funnel, counted per status.
-- 2. `forecast_snapshot` replaced with the buckets the forecast screen shows beside the
--    forecast itself: what was lost this month, what is open with no close date, what is open
--    outside the month, what was won earlier, and the tenant's total deal count.
--
-- Both are `security invoker` and `stable`, and both are read only.

create or replace function public.lead_status_counts()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*)::bigint,
    'new', count(*) filter (where status = 'new')::bigint,
    'contacted', count(*) filter (where status = 'contacted')::bigint,
    'qualified', count(*) filter (where status = 'qualified')::bigint,
    'won', count(*) filter (where status = 'won')::bigint,
    'lost', count(*) filter (where status = 'lost')::bigint
  )
  from public.leads;
$$;

revoke all on function public.lead_status_counts() from public, anon;
grant execute on function public.lead_status_counts() to authenticated;

create or replace function public.forecast_snapshot(p_month_start date, p_month_end date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with month_bounds as (
    select
      p_month_start::timestamptz as from_ts,
      (p_month_end + 1)::timestamptz as to_ts
  ),
  all_deals as (
    select
      d.id,
      d.owner_id,
      d.stage_id,
      d.amount_minor,
      d.expected_close_date,
      d.created_at,
      s.is_won,
      s.is_lost,
      s.probability
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
  ),
  in_scope as (
    select
      d.*,
      case
        when d.is_won and d.created_at >= b.from_ts and d.created_at < b.to_ts then 'won'
        when d.is_lost and d.created_at >= b.from_ts and d.created_at < b.to_ts then 'lost'
        when d.is_won and d.created_at < b.from_ts then 'won_earlier'
        when not d.is_won and not d.is_lost
             and d.expected_close_date is not null
             and d.expected_close_date >= p_month_start
             and d.expected_close_date <= p_month_end then 'open_month'
        when not d.is_won and not d.is_lost and d.expected_close_date is null then 'open_no_date'
        when not d.is_won and not d.is_lost then 'open_other_month'
        else 'outside'
      end as bucket
    from all_deals d
    cross join month_bounds b
  ),
  owners as (
    select
      owner_id,
      coalesce(sum(amount_minor) filter (where bucket = 'won'), 0)::bigint as won_minor,
      count(*) filter (where bucket = 'won')::bigint as won_count,
      coalesce(sum(round(amount_minor * probability / 100.0)) filter (where bucket = 'open_month'), 0)::bigint as weighted_minor,
      count(*) filter (where bucket = 'open_month')::bigint as open_count,
      coalesce(sum(amount_minor) filter (where bucket = 'open_month'), 0)::bigint as open_value_minor
    from in_scope
    group by owner_id
  ),
  targets as (
    select t.user_id, sum(t.target_minor)::bigint as target_minor
    from public.sales_targets t
    where t.period_start = date_trunc('month', p_month_start)::date
    group by t.user_id
  ),
  stages as (
    select
      stage_id,
      count(*)::bigint as open_count,
      coalesce(sum(amount_minor), 0)::bigint as open_value_minor,
      coalesce(sum(round(amount_minor * probability / 100.0)), 0)::bigint as weighted_minor
    from in_scope
    where bucket = 'open_month'
    group by stage_id
  ),
  buckets as (
    select
      count(*) filter (where bucket = 'lost')::bigint as lost_count,
      coalesce(sum(amount_minor) filter (where bucket = 'lost'), 0)::bigint as lost_minor,
      count(*) filter (where bucket = 'open_no_date')::bigint as no_date_count,
      coalesce(sum(amount_minor) filter (where bucket = 'open_no_date'), 0)::bigint as no_date_value_minor,
      coalesce(sum(round(amount_minor * probability / 100.0)) filter (where bucket = 'open_no_date'), 0)::bigint as no_date_weighted_minor,
      count(*) filter (where bucket = 'open_other_month')::bigint as other_month_count,
      coalesce(sum(amount_minor) filter (where bucket = 'open_other_month'), 0)::bigint as other_month_value_minor,
      coalesce(sum(round(amount_minor * probability / 100.0)) filter (where bucket = 'open_other_month'), 0)::bigint as other_month_weighted_minor,
      count(*) filter (where bucket = 'won_earlier')::bigint as won_earlier_count,
      coalesce(sum(amount_minor) filter (where bucket = 'won_earlier'), 0)::bigint as won_earlier_minor
    from in_scope
  )
  select jsonb_build_object(
    'owners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', o.owner_id,
        'targetMinor', t.target_minor,
        'wonMinor', o.won_minor,
        'wonCount', o.won_count,
        'weightedMinor', o.weighted_minor,
        'openCount', o.open_count,
        'openValueMinor', o.open_value_minor
      ))
      from owners o
      left join targets t on t.user_id = o.owner_id
    ), '[]'::jsonb),
    'stages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'stageId', s.stage_id,
        'openCount', s.open_count,
        'openValueMinor', s.open_value_minor,
        'weightedMinor', s.weighted_minor
      ))
      from stages s
    ), '[]'::jsonb),
    'wonMinor', coalesce((select sum(won_minor) from owners), 0)::bigint,
    'wonCount', coalesce((select sum(won_count) from owners), 0)::bigint,
    'weightedMinor', coalesce((select sum(weighted_minor) from owners), 0)::bigint,
    'openCount', coalesce((select sum(open_count) from owners), 0)::bigint,
    'openValueMinor', coalesce((select sum(open_value_minor) from owners), 0)::bigint,
    'targetMinor', coalesce((select sum(target_minor) from targets), 0)::bigint,
    'lostCount', (select lost_count from buckets),
    'lostMinor', (select lost_minor from buckets),
    'openNoDateCount', (select no_date_count from buckets),
    'openNoDateValueMinor', (select no_date_value_minor from buckets),
    'openNoDateWeightedMinor', (select no_date_weighted_minor from buckets),
    'openOtherMonthCount', (select other_month_count from buckets),
    'openOtherMonthValueMinor', (select other_month_value_minor from buckets),
    'openOtherMonthWeightedMinor', (select other_month_weighted_minor from buckets),
    'wonEarlierCount', (select won_earlier_count from buckets),
    'wonEarlierMinor', (select won_earlier_minor from buckets),
    'tenantDealCount', (select count(*) from public.deals)::bigint
  );
$$;

revoke all on function public.forecast_snapshot(date, date) from public, anon;
grant execute on function public.forecast_snapshot(date, date) to authenticated;
