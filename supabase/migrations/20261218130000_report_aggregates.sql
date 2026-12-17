-- Server-side aggregates for the screens that show a figure rather than a list.
--
-- Why this exists: the reports, the forecast, the collections screen and the dashboard used
-- to compute their totals in the browser from capped queries. PostgREST on this project has
-- aggregate functions disabled (`PGRST123 Use of aggregate functions is not allowed`), so a
-- `sum()` or a grouped `count()` cannot be asked for over REST at all. The only place these
-- numbers can be computed honestly is the database.
--
-- Rules kept identical to the TypeScript they replace (`src/features/reports/aggregate.ts`,
-- `src/features/collections/aging.ts`, `src/features/forecast/forecast.ts`), because the
-- screens and their tests already agree on them:
--
--   * a range is half-open: `created_at >= p_from and created_at < p_to`;
--   * a deal's weighted value is its amount times its stage probability, rounded once per
--     deal to the piastre, then summed — never the rounded total;
--   * the funnel follows the cohort of leads created inside the range, and looks at every
--     deal ever linked to those leads;
--   * a Cairo calendar day decides which day a row belongs to, so a 23:00 Cairo row is not
--     counted tomorrow;
--   * an owed invoice is a `sent` invoice; drafts are counted apart and paid ones are the
--     collected total;
--   * days late are whole days from the due date to today, never negative.
--
-- Every function is `security invoker`, so row-level security applies to the caller exactly as
-- it does to a direct select: a member sees the totals of the rows they could have read.

-- ---------------------------------------------------------------------------------------
-- 1. The reports screen: one snapshot for a range, plus a per-day series for the trend.
-- ---------------------------------------------------------------------------------------

create or replace function public.report_snapshot(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with range_deals as (
    select d.id, d.stage_id, d.lead_id, d.amount_minor, d.created_at
    from public.deals d
    where d.created_at >= p_from and d.created_at < p_to
  ),
  stage_rows as (
    select
      s.id,
      s.name,
      s.color,
      s.is_won,
      s.is_lost,
      s.probability,
      s.position,
      s.created_at as stage_created_at,
      count(rd.id) as deal_count,
      coalesce(sum(rd.amount_minor), 0)::bigint as value_minor,
      coalesce(sum(round(rd.amount_minor * s.probability / 100.0)), 0)::bigint as weighted_minor
    from public.pipeline_stages s
    left join range_deals rd on rd.stage_id = s.id
    group by s.id, s.name, s.color, s.is_won, s.is_lost, s.probability, s.position, s.created_at
  ),
  totals as (
    select
      coalesce(sum(rd.amount_minor) filter (where not s.is_won and not s.is_lost), 0)::bigint as open_value_minor,
      coalesce(sum(round(rd.amount_minor * s.probability / 100.0)) filter (where not s.is_won and not s.is_lost), 0)::bigint as weighted_minor,
      count(rd.id) filter (where s.is_won)::bigint as won_count,
      coalesce(sum(rd.amount_minor) filter (where s.is_won), 0)::bigint as won_value_minor,
      count(rd.id) filter (where s.is_lost)::bigint as lost_count,
      count(rd.id)::bigint as deals_count
    from range_deals rd
    join public.pipeline_stages s on s.id = rd.stage_id
  ),
  leads_in_range as (
    select l.id, l.status, l.source, l.converted_contact_id
    from public.leads l
    where l.created_at >= p_from and l.created_at < p_to
  ),
  deal_leads as (
    select distinct d.lead_id from public.deals d where d.lead_id is not null
  ),
  won_leads as (
    select distinct d.lead_id
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
    where s.is_won and d.lead_id is not null
  ),
  funnel as (
    select
      count(*)::bigint as leads_count,
      count(*) filter (
        where l.status <> 'new' or l.converted_contact_id is not null or dl.lead_id is not null
      )::bigint as engaged_count,
      count(*) filter (where dl.lead_id is not null)::bigint as deal_count,
      count(*) filter (where wl.lead_id is not null)::bigint as won_count
    from leads_in_range l
    left join deal_leads dl on dl.lead_id = l.id
    left join won_leads wl on wl.lead_id = l.id
  ),
  source_rows as (
    select
      coalesce(nullif(btrim(l.source), ''), 'none') as key,
      count(*)::bigint as leads_count,
      count(*) filter (where l.converted_contact_id is not null)::bigint as converted_count,
      count(*) filter (where l.status = 'won')::bigint as won_count
    from leads_in_range l
    group by 1
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'leads', (select leads_count from funnel),
      'deals', (select deals_count from totals),
      'openValueMinor', (select open_value_minor from totals),
      'weightedMinor', (select weighted_minor from totals),
      'wonCount', (select won_count from totals),
      'wonValueMinor', (select won_value_minor from totals),
      'lostCount', (select lost_count from totals),
      'conversionPct', case
        when (select leads_count from funnel) > 0
          then round((select won_count from funnel) * 100.0 / (select leads_count from funnel))::int
        else null
      end
    ),
    'pipeline', coalesce((
      select jsonb_agg(jsonb_build_object(
        'stageId', id,
        'name', name,
        'color', color,
        'isWon', is_won,
        'isLost', is_lost,
        'probability', probability,
        'count', deal_count,
        'valueMinor', value_minor,
        'weightedMinor', weighted_minor
      ) order by position, stage_created_at, id)
      from stage_rows
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', key,
        'leads', leads_count,
        'converted', converted_count,
        'won', won_count,
        'sharePct', case
          when (select leads_count from funnel) > 0
            then round(leads_count * 100.0 / (select leads_count from funnel))::int
          else 0
        end,
        'conversionPct', case
          when leads_count > 0 then round(won_count * 100.0 / leads_count)::int
          else null
        end
      ) order by leads_count desc, key asc)
      from source_rows
    ), '[]'::jsonb),
    'funnel', jsonb_build_object(
      'leads', (select leads_count from funnel),
      'engaged', (select engaged_count from funnel),
      'deal', (select deal_count from funnel),
      'won', (select won_count from funnel)
    ),
    'hasData', ((select leads_count from funnel) + (select deals_count from totals)) > 0
  );
$$;

revoke all on function public.report_snapshot(timestamptz, timestamptz) from public, anon;
grant execute on function public.report_snapshot(timestamptz, timestamptz) to authenticated;

/**
 * One row per Cairo day in the range, for the trend chart and the dashboard sparklines.
 * The screen buckets these days into weeks or months; the database only says what happened
 * on each day, which is the part that has to be counted where the rows live.
 */
create or replace function public.report_daily(p_from timestamptz, p_to timestamptz)
returns table (
  day              date,
  leads_created    bigint,
  deals_created    bigint,
  open_value_minor bigint,
  weighted_minor   bigint,
  won_value_minor  bigint,
  tasks_completed  bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with days as (
    select ((p_from at time zone 'Africa/Cairo')::date + g) as day
    from generate_series(
      0,
      greatest(0, ((p_to at time zone 'Africa/Cairo')::date - (p_from at time zone 'Africa/Cairo')::date))
    ) as g
  ),
  lead_rows as (
    select (l.created_at at time zone 'Africa/Cairo')::date as day, count(*)::bigint as n
    from public.leads l
    where l.created_at >= p_from and l.created_at < p_to
    group by 1
  ),
  deal_rows as (
    select
      (d.created_at at time zone 'Africa/Cairo')::date as day,
      count(*)::bigint as deals_created,
      coalesce(sum(d.amount_minor) filter (where not s.is_won and not s.is_lost), 0)::bigint as open_value_minor,
      coalesce(sum(round(d.amount_minor * s.probability / 100.0)) filter (where not s.is_won and not s.is_lost), 0)::bigint as weighted_minor,
      coalesce(sum(d.amount_minor) filter (where s.is_won), 0)::bigint as won_value_minor
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
    where d.created_at >= p_from and d.created_at < p_to
    group by 1
  ),
  task_rows as (
    select (a.completed_at at time zone 'Africa/Cairo')::date as day, count(*)::bigint as n
    from public.activities a
    where a.completed_at is not null
      and a.completed_at >= p_from and a.completed_at < p_to
    group by 1
  )
  select
    days.day,
    coalesce(lead_rows.n, 0),
    coalesce(deal_rows.deals_created, 0),
    coalesce(deal_rows.open_value_minor, 0),
    coalesce(deal_rows.weighted_minor, 0),
    coalesce(deal_rows.won_value_minor, 0),
    coalesce(task_rows.n, 0)
  from days
  left join lead_rows on lead_rows.day = days.day
  left join deal_rows on deal_rows.day = days.day
  left join task_rows on task_rows.day = days.day
  order by days.day;
$$;

revoke all on function public.report_daily(timestamptz, timestamptz) from public, anon;
grant execute on function public.report_daily(timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. Collections: what is owed, how late, and who owes it.
-- ---------------------------------------------------------------------------------------

/** The tiles and the ageing bars for the collections screen. */
create or replace function public.collections_totals(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with owed as (
    select
      i.id,
      i.total_minor,
      i.buyer_name,
      case
        when i.due_date is null then 0
        else greatest(0, p_today - i.due_date)
      end as days_late
    from public.invoices i
    where i.status = 'sent'
  ),
  bucketed as (
    select
      o.id,
      o.total_minor,
      case
        when o.days_late = 0 then 'not_due'
        when o.days_late <= 30 then 'late_1_30'
        when o.days_late <= 60 then 'late_31_60'
        else 'late_60_plus'
      end as bucket
    from owed o
  )
  select jsonb_build_object(
    'outstandingMinor', coalesce((select sum(total_minor) from bucketed), 0)::bigint,
    'overdueMinor', coalesce((select sum(total_minor) from bucketed where bucket <> 'not_due'), 0)::bigint,
    'owedCount', (select count(*) from bucketed)::bigint,
    'collectedMinor', coalesce((select sum(i.total_minor) from public.invoices i where i.status = 'paid'), 0)::bigint,
    'paidCount', (select count(*) from public.invoices i where i.status = 'paid')::bigint,
    'draftCount', (select count(*) from public.invoices i where i.status = 'draft')::bigint,
    'customerCount', (
      select count(distinct lower(btrim(regexp_replace(buyer_name, '\s+', ' ', 'g')))) from bucketed b
      join public.invoices i on i.id = b.id
    )::bigint,
    'buckets', jsonb_build_array(
      jsonb_build_object(
        'bucket', 'not_due',
        'count', (select count(*) from bucketed where bucket = 'not_due')::bigint,
        'amountMinor', coalesce((select sum(total_minor) from bucketed where bucket = 'not_due'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_1_30',
        'count', (select count(*) from bucketed where bucket = 'late_1_30')::bigint,
        'amountMinor', coalesce((select sum(total_minor) from bucketed where bucket = 'late_1_30'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_31_60',
        'count', (select count(*) from bucketed where bucket = 'late_31_60')::bigint,
        'amountMinor', coalesce((select sum(total_minor) from bucketed where bucket = 'late_31_60'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_60_plus',
        'count', (select count(*) from bucketed where bucket = 'late_60_plus')::bigint,
        'amountMinor', coalesce((select sum(total_minor) from bucketed where bucket = 'late_60_plus'), 0)::bigint
      )
    )
  );
$$;

revoke all on function public.collections_totals(date) from public, anon;
grant execute on function public.collections_totals(date) to authenticated;

/**
 * One row per customer who owes money, paged and counted in the database. `total_count` is
 * the number of such customers for the whole filter, not the number on this page.
 */
create or replace function public.collections_customers(
  p_today date,
  p_limit integer default 25,
  p_offset integer default 0,
  p_search text default null,
  p_sort text default 'overdue',
  p_dir text default 'desc'
)
returns table (
  customer_key      text,
  name              text,
  contact_id        uuid,
  company_id        uuid,
  outstanding_minor bigint,
  overdue_minor     bigint,
  invoice_count     bigint,
  oldest_due_date   date,
  max_days_late     integer,
  chase_invoice_id  uuid,
  total_count       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with owed as (
    select
      i.id,
      i.total_minor,
      i.buyer_name,
      i.contact_id,
      i.company_id,
      i.due_date,
      case when i.due_date is null then 0 else greatest(0, p_today - i.due_date) end as days_late
    from public.invoices i
    where i.status = 'sent'
  ),
  grouped as (
    select
      lower(btrim(regexp_replace(o.buyer_name, '\s+', ' ', 'g'))) as customer_key,
      min(btrim(regexp_replace(o.buyer_name, '\s+', ' ', 'g'))) as name,
      (array_agg(o.contact_id order by o.contact_id nulls last))[1] as contact_id,
      (array_agg(o.company_id order by o.company_id nulls last))[1] as company_id,
      sum(o.total_minor)::bigint as outstanding_minor,
      sum(o.total_minor) filter (where o.days_late > 0)::bigint as overdue_minor,
      count(*)::bigint as invoice_count,
      min(o.due_date) as oldest_due_date,
      max(o.days_late)::integer as max_days_late,
      (array_agg(o.id order by o.days_late desc, coalesce(o.due_date, '9999-12-31'::date) asc))[1] as chase_invoice_id
    from owed o
    group by 1
  ),
  filtered as (
    select g.*
    from grouped g
    where p_search is null
      or btrim(p_search) = ''
      or g.name ilike '%' || btrim(p_search) || '%'
  ),
  counted as (
    select f.*, count(*) over ()::bigint as total_count
    from filtered f
  )
  select
    o.customer_key, o.name, o.contact_id, o.company_id, o.outstanding_minor, o.overdue_minor,
    o.invoice_count, o.oldest_due_date, o.max_days_late, o.chase_invoice_id, o.total_count
  from counted o
  -- The ORDER BY belongs on the statement that limits, not on the CTE it reads.
  order by
    case when p_dir = 'asc' then
      case p_sort when 'name' then o.name end
    end asc nulls last,
    case when p_dir = 'desc' then
      case p_sort when 'name' then o.name end
    end desc nulls last,
    case when p_dir = 'asc' then
      case p_sort
        when 'outstanding' then o.outstanding_minor
        when 'count' then o.invoice_count
        when 'days' then o.max_days_late::bigint
        else o.overdue_minor
      end
    end asc nulls last,
    case when p_dir = 'desc' then
      case p_sort
        when 'outstanding' then o.outstanding_minor
        when 'count' then o.invoice_count
        when 'days' then o.max_days_late::bigint
        else o.overdue_minor
      end
    end desc nulls last,
    o.name asc
  limit greatest(1, least(p_limit, 200))
  offset greatest(0, p_offset);
$$;

revoke all on function public.collections_customers(date, integer, integer, text, text, text) from public, anon;
grant execute on function public.collections_customers(date, integer, integer, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Forecast: what was won this month, and what the open pipeline should close.
-- ---------------------------------------------------------------------------------------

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
  deals_in_scope as (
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
    cross join month_bounds b
    where
      -- won this month: measured on created_at, the same basis /reports uses
      (s.is_won and d.created_at >= b.from_ts and d.created_at < b.to_ts)
      -- still open, expected to close inside the month
      or (not s.is_won and not s.is_lost
          and d.expected_close_date is not null
          and d.expected_close_date >= p_month_start
          and d.expected_close_date <= p_month_end)
  ),
  owners as (
    select
      d.owner_id,
      coalesce(sum(d.amount_minor) filter (where d.is_won), 0)::bigint as won_minor,
      count(*) filter (where d.is_won)::bigint as won_count,
      coalesce(sum(round(d.amount_minor * d.probability / 100.0)) filter (where not d.is_won and not d.is_lost), 0)::bigint as weighted_minor,
      count(*) filter (where not d.is_won and not d.is_lost)::bigint as open_count,
      coalesce(sum(d.amount_minor) filter (where not d.is_won and not d.is_lost), 0)::bigint as open_value_minor
    from deals_in_scope d
    group by d.owner_id
  ),
  targets as (
    select t.user_id, sum(t.target_minor)::bigint as target_minor
    from public.sales_targets t
    where t.period_start = date_trunc('month', p_month_start)::date
    group by t.user_id
  ),
  stages as (
    select
      d.stage_id,
      count(*)::bigint as open_count,
      coalesce(sum(d.amount_minor), 0)::bigint as open_value_minor,
      coalesce(sum(round(d.amount_minor * d.probability / 100.0)), 0)::bigint as weighted_minor
    from deals_in_scope d
    where not d.is_won and not d.is_lost
    group by d.stage_id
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
    'targetMinor', coalesce((select sum(target_minor) from targets), 0)::bigint
  );
$$;

revoke all on function public.forecast_snapshot(date, date) from public, anon;
grant execute on function public.forecast_snapshot(date, date) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. The dashboard tiles: counts and values for the tenant, no range, no cap.
-- ---------------------------------------------------------------------------------------

create or replace function public.dashboard_snapshot(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with stage_deals as (
    select d.amount_minor, s.is_won, s.is_lost, s.probability
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
  )
  select jsonb_build_object(
    'leads', (select count(*) from public.leads)::bigint,
    'deals', (select count(*) from public.deals)::bigint,
    'contacts', (select count(*) from public.contacts)::bigint,
    'companies', (select count(*) from public.companies)::bigint,
    'units', (select count(*) from public.units)::bigint,
    'availableUnits', (select count(*) from public.units where status = 'available')::bigint,
    'visitsUpcoming', (
      select count(*) from public.unit_visits
      where scheduled_at >= (p_today::timestamp at time zone 'Africa/Cairo')
    )::bigint,
    'openTasks', (
      select count(*) from public.activities where completed_at is null
    )::bigint,
    'openValueMinor', coalesce((select sum(amount_minor) from stage_deals where not is_won and not is_lost), 0)::bigint,
    'weightedMinor', coalesce((select sum(round(amount_minor * probability / 100.0)) from stage_deals where not is_won and not is_lost), 0)::bigint,
    'wonValueMinor', coalesce((select sum(amount_minor) from stage_deals where is_won), 0)::bigint,
    'lostValueMinor', coalesce((select sum(amount_minor) from stage_deals where is_lost), 0)::bigint,
    'outstandingMinor', coalesce((select sum(total_minor) from public.invoices where status = 'sent'), 0)::bigint
  );
$$;

revoke all on function public.dashboard_snapshot(date) from public, anon;
grant execute on function public.dashboard_snapshot(date) to authenticated;
