-- ---------------------------------------------------------------------------------------
-- collections_customers: add the ageing-bucket argument the collections tiles need.
--
-- The tiles above the customer table show money and invoice counts per ageing bucket. Before
-- this change the tiles could not narrow the table, because the function had no bucket
-- argument: pressing a tile changed nothing below it. The argument filters the invoices the
-- customer rows are built from, so a customer who owes in two buckets appears in both, each
-- time with only that bucket's money. Passing null (or omitting the argument) keeps the old
-- behaviour: every sent invoice, one row per customer.
--
-- The six-argument signature is dropped first so a six-argument call resolves to this function
-- with the default, instead of becoming ambiguous between two overloads.
-- ---------------------------------------------------------------------------------------

drop function if exists public.collections_customers(date, integer, integer, text, text, text);

create or replace function public.collections_customers(
  p_today date,
  p_limit integer default 25,
  p_offset integer default 0,
  p_search text default null,
  p_sort text default 'overdue',
  p_dir text default 'desc',
  p_bucket text default null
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
  in_bucket as (
    -- Buckets match the app's agingBucket(): not_due, late_1_30, late_31_60, late_60_plus.
    select o.*
    from owed o
    where p_bucket is null
      or btrim(p_bucket) = ''
      or (p_bucket = 'not_due' and o.days_late = 0)
      or (p_bucket = 'late_1_30' and o.days_late between 1 and 30)
      or (p_bucket = 'late_31_60' and o.days_late between 31 and 60)
      or (p_bucket = 'late_60_plus' and o.days_late > 60)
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
    from in_bucket o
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

revoke all on function public.collections_customers(date, integer, integer, text, text, text, text) from public, anon;
grant execute on function public.collections_customers(date, integer, integer, text, text, text, text) to authenticated;
