-- ---------------------------------------------------------------------------------------
-- quotation_totals: the quotations screen's tiles and tab counters, added up in the database.
--
-- The screen used to add these up in the browser from a capped list of 500 quotations, which
-- prints a wrong accepted value the moment a tenant passes 500. "Expired" is derived here
-- with the same rule the app uses (sent and past its validity date), so the tabs and the
-- tiles cannot disagree with the badge on a row.
--
-- Read-only: counts and sums, no data change.
-- ---------------------------------------------------------------------------------------

create or replace function public.quotation_totals(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select
      q.status,
      q.total_minor,
      case
        when q.status = 'sent' and q.valid_until is not null and q.valid_until < p_today
          then 'expired'
        when q.status in ('sent', 'accepted', 'rejected') then q.status
        else 'draft'
      end as display_status
    from public.quotations q
  ),
  counted as (
    select
      count(*)::bigint as total,
      count(*) filter (where display_status = 'draft')::bigint as draft_count,
      count(*) filter (where display_status = 'sent')::bigint as sent_count,
      count(*) filter (where display_status = 'accepted')::bigint as accepted_count,
      count(*) filter (where display_status = 'rejected')::bigint as rejected_count,
      count(*) filter (where display_status = 'expired')::bigint as expired_count,
      coalesce(sum(total_minor) filter (where display_status = 'accepted'), 0)::bigint
        as accepted_minor,
      coalesce(sum(total_minor) filter (where display_status = 'sent'), 0)::bigint
        as pending_minor
    from scoped
  )
  select jsonb_build_object(
    'total', c.total,
    'draftCount', c.draft_count,
    'sentCount', c.sent_count,
    'acceptedCount', c.accepted_count,
    'rejectedCount', c.rejected_count,
    'expiredCount', c.expired_count,
    'acceptedMinor', c.accepted_minor,
    'pendingMinor', c.pending_minor
  )
  from counted c;
$$;

revoke all on function public.quotation_totals(date) from public, anon;
grant execute on function public.quotation_totals(date) to authenticated;
