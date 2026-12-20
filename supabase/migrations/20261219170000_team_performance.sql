-- ---------------------------------------------------------------------------------------
-- team_performance: the numbers behind «أداء الفريق», one row per active member.
--
-- The screen used to be imagined as a stack of client-side queries: a head count for every
-- member per metric, which is a request per person per number and still could not say when a
-- member last did anything. This function answers the whole month in one call.
--
-- Every figure is read through the caller's own RLS (security invoker), so a member sees the
-- team the same way they see the leads.
--
-- Returns jsonb:
--   from, to
--   members: [{userId, leadsOwned, leadsTouched, followupsDue, followupsOverdue,
--              dealsOpen, dealsWon, dealsLost, wonMinor, targetMinor, lastActivityAt}]
--   history: [{userId, month, leadsTouched, dealsWon, wonMinor, targetMinor}] last six months
--
-- Definitions, so a later reader does not have to guess:
--   leadsOwned      leads whose owner is the member, whenever they arrived
--   leadsTouched    those with an updated_at inside the range
--   followupsDue    open tasks with a due date inside the range
--   followupsOverdue open tasks whose due date passed before today (or before the range ends,
--                   when looking at a month that is already over)
--   dealsOpen       deals in a stage that is neither won nor lost
--   dealsWon/Lost   closed inside the range, dated by created_at like the forecast screen
--   lastActivityAt  the latest of their task, lead and deal timestamps
--
-- Read-only: counts, sums and maxima, no data change.
-- ---------------------------------------------------------------------------------------

create or replace function public.team_performance(
  p_from date,
  p_to date,
  p_today date default current_date
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scope as (
    select
      p_from as from_day,
      p_to as to_day,
      (p_from::timestamp at time zone 'Africa/Cairo') as from_ts,
      ((p_to + 1)::timestamp at time zone 'Africa/Cairo') as to_ts,
      (least(p_today, p_to)::timestamp at time zone 'Africa/Cairo') as late_ts
  ),
  team as (
    select m.user_id
    from public.memberships m
    where m.status = 'active'
  ),
  owned as (
    select
      l.owner_id as user_id,
      count(*)::bigint as leads_owned,
      count(*) filter (
        where l.updated_at >= s.from_ts and l.updated_at < s.to_ts
      )::bigint as leads_touched,
      max(l.updated_at) as last_lead
    from public.leads l
    cross join scope s
    where l.owner_id is not null
    group by l.owner_id
  ),
  work as (
    select
      a.assigned_to as user_id,
      count(*) filter (
        where a.completed_at is null
          and a.due_at >= s.from_ts
          and a.due_at < s.to_ts
      )::bigint as due,
      count(*) filter (
        where a.completed_at is null
          and a.due_at < s.late_ts
      )::bigint as overdue,
      max(a.created_at) as last_created,
      max(a.completed_at) as last_completed
    from public.activities a
    cross join scope s
    where a.assigned_to is not null
    group by a.assigned_to
  ),
  deal_stats as (
    select
      d.owner_id as user_id,
      count(*) filter (where not st.is_won and not st.is_lost)::bigint as deals_open,
      count(*) filter (
        where st.is_won and d.created_at >= s.from_ts and d.created_at < s.to_ts
      )::bigint as deals_won,
      count(*) filter (
        where st.is_lost and d.created_at >= s.from_ts and d.created_at < s.to_ts
      )::bigint as deals_lost,
      coalesce(sum(d.amount_minor) filter (
        where st.is_won and d.created_at >= s.from_ts and d.created_at < s.to_ts
      ), 0)::bigint as won_minor,
      max(d.updated_at) as last_deal
    from public.deals d
    join public.pipeline_stages st on st.id = d.stage_id
    cross join scope s
    where d.owner_id is not null
    group by d.owner_id
  ),
  targets as (
    select
      t.user_id,
      coalesce(sum(t.target_minor), 0)::bigint as target_minor
    from public.sales_targets t
    cross join scope s
    where t.period_start >= s.from_day and t.period_start <= s.to_day
    group by t.user_id
  ),
  months as (
    select generate_series(
      (date_trunc('month', p_to)::date - interval '5 months')::date,
      date_trunc('month', p_to)::date,
      interval '1 month'
    )::date as month_start
  ),
  history_leads as (
    select
      m.month_start,
      l.owner_id as user_id,
      count(*)::bigint as touched
    from months m
    join public.leads l
      on l.updated_at >= (m.month_start::timestamp at time zone 'Africa/Cairo')
     and l.updated_at < ((m.month_start + interval '1 month')::timestamp at time zone 'Africa/Cairo')
    where l.owner_id is not null
    group by m.month_start, l.owner_id
  ),
  history_deals as (
    select
      m.month_start,
      d.owner_id as user_id,
      count(*) filter (where st.is_won)::bigint as won,
      coalesce(sum(d.amount_minor) filter (where st.is_won), 0)::bigint as won_minor
    from months m
    join public.deals d
      on d.created_at >= (m.month_start::timestamp at time zone 'Africa/Cairo')
     and d.created_at < ((m.month_start + interval '1 month')::timestamp at time zone 'Africa/Cairo')
    join public.pipeline_stages st on st.id = d.stage_id
    where d.owner_id is not null
    group by m.month_start, d.owner_id
  ),
  history_targets as (
    select
      date_trunc('month', t.period_start)::date as month_start,
      t.user_id,
      coalesce(sum(t.target_minor), 0)::bigint as target_minor
    from public.sales_targets t
    where t.period_start >= (select min(month_start) from months)
      and t.period_start <= (select max(month_start) from months) + interval '1 month' - interval '1 day'
    group by 1, 2
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'members', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'userId', t.user_id,
            'leadsOwned', coalesce(o.leads_owned, 0),
            'leadsTouched', coalesce(o.leads_touched, 0),
            'followupsDue', coalesce(w.due, 0),
            'followupsOverdue', coalesce(w.overdue, 0),
            'dealsOpen', coalesce(ds.deals_open, 0),
            'dealsWon', coalesce(ds.deals_won, 0),
            'dealsLost', coalesce(ds.deals_lost, 0),
            'wonMinor', coalesce(ds.won_minor, 0),
            'targetMinor', coalesce(tg.target_minor, 0),
            'lastActivityAt', greatest(o.last_lead, w.last_created, w.last_completed, ds.last_deal)
          )
          order by t.user_id
        )
        from team t
        left join owned o on o.user_id = t.user_id
        left join work w on w.user_id = t.user_id
        left join deal_stats ds on ds.user_id = t.user_id
        left join targets tg on tg.user_id = t.user_id
      ),
      '[]'::jsonb
    ),
    'history', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'userId', t.user_id,
            'month', to_char(m.month_start, 'YYYY-MM'),
            'leadsTouched', coalesce(hl.touched, 0),
            'dealsWon', coalesce(hd.won, 0),
            'wonMinor', coalesce(hd.won_minor, 0),
            'targetMinor', coalesce(ht.target_minor, 0)
          )
          order by t.user_id, m.month_start
        )
        from months m
        cross join team t
        left join history_leads hl on hl.month_start = m.month_start and hl.user_id = t.user_id
        left join history_deals hd on hd.month_start = m.month_start and hd.user_id = t.user_id
        left join history_targets ht on ht.month_start = m.month_start and ht.user_id = t.user_id
      ),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.team_performance(date, date, date) from public, anon;
grant execute on function public.team_performance(date, date, date) to authenticated;
