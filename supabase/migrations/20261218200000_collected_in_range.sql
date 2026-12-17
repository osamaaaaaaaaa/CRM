-- ---------------------------------------------------------------------------------------
-- collected_in_range: the money that actually came in during a range, from the invoices.
--
-- The forecast screen prints "collected this month" next to the outstanding figure. It used to
-- add that up in the browser from a capped list of invoices, which is a wrong cash figure once
-- a tenant has more invoices than the cap. This returns the same two numbers the database can
-- defend: how many invoices were paid in the range, and what they were worth.
--
-- Paid invoices only, counted on paid_at, the moment the money was recorded. Read-only.
-- ---------------------------------------------------------------------------------------

create or replace function public.collected_in_range(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select i.total_minor
    from public.invoices i
    where i.status = 'paid'
      and i.paid_at is not null
      and i.paid_at >= p_from
      and i.paid_at < p_to
  )
  select jsonb_build_object(
    'paidCount', count(*)::bigint,
    'collectedMinor', coalesce(sum(s.total_minor), 0)::bigint
  )
  from scoped s;
$$;

revoke all on function public.collected_in_range(timestamptz, timestamptz) from public, anon;
grant execute on function public.collected_in_range(timestamptz, timestamptz) to authenticated;
