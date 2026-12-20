-- Totals for list headers and list columns that are sums, not rows.
--
-- PostgREST on this project has aggregate functions disabled (`PGRST123`), so a `sum()` cannot
-- be asked for over REST. Any figure that adds money up has to be computed here.
--
-- Both functions are `security invoker` and `stable`: row-level security decides which rows
-- they add up, exactly as it does for a direct select.

-- The leads strip: total, how many are new, how many are engaged (qualified or won), and the
-- potential value. It used to be computed from the capped list the page had loaded.
create or replace function public.leads_totals()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*)::bigint,
    'newCount', count(*) filter (where status = 'new')::bigint,
    'qualifiedCount', count(*) filter (where status in ('qualified', 'won'))::bigint,
    'potentialMinor', coalesce(sum(amount_minor), 0)::bigint
  )
  from public.leads;
$$;

revoke all on function public.leads_totals() from public, anon;
grant execute on function public.leads_totals() to authenticated;

-- The companies list carries each company's deal value. One call for a whole page of companies.
create or replace function public.company_deal_totals(p_company_ids uuid[])
returns table (
  company_id  uuid,
  deals_count bigint,
  total_minor bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    d.company_id,
    count(*)::bigint,
    coalesce(sum(d.amount_minor), 0)::bigint
  from public.deals d
  where d.company_id = any(p_company_ids)
  group by d.company_id;
$$;

revoke all on function public.company_deal_totals(uuid[]) from public, anon;
grant execute on function public.company_deal_totals(uuid[]) to authenticated;
