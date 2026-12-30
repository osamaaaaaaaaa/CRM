-- Money integrity: payment races, void races, status re-derivation, and
-- collections that count partial payments.
--
-- Before this migration:
--   * two concurrent payments could both pass the overpayment check;
--   * a payment could land while void_invoice was cancelling the invoice;
--   * editing a sent invoice's discount/lines never re-derived its status;
--   * collections only looked at status = 'sent' and full totals, so the
--     first partial payment made an invoice vanish from collections while
--     its balance was still owed, and Forecast counted only fully paid
--     invoices as collected.

-- 1. Payments lock their invoice row before checking anything. The lock is
--    the same one void_invoice takes, so payment-vs-void and
--    payment-vs-payment serialise on the invoice.
create or replace function private.invoice_payments_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_status text;
  v_total  bigint;
  v_others bigint;
begin
  -- Moving a payment between invoices locks both rows, in id order so two
  -- opposite moves cannot deadlock each other.
  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform 1 from public.invoices i
     where i.id in (old.invoice_id, new.invoice_id)
     order by i.id
     for update;
  end if;

  select i.tenant_id, i.status, i.total_minor
    into v_tenant, v_status, v_total
    from public.invoices i
   where i.id = new.invoice_id
   for update;

  if v_tenant is null then
    raise exception 'invoice_not_found' using errcode = '23503';
  end if;

  new.tenant_id := v_tenant;

  if v_status = 'void' then
    raise exception 'invoice_is_void' using errcode = '22023';
  end if;

  if v_status = 'draft' then
    raise exception 'invoice_is_draft' using errcode = '22023';
  end if;

  select coalesce(sum(p.amount_minor), 0)
    into v_others
    from public.invoice_payments p
   where p.invoice_id = new.invoice_id
     and p.id <> new.id;

  if v_others + new.amount_minor > v_total then
    raise exception 'payment_exceeds_invoice' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function private.invoice_payments_before() from public, anon, authenticated;

-- 2. Invoice validation gains the money guards the direct-update path lacked:
--    voiding with payments (not only through the RPC), shrinking the total
--    below what was already paid, and editing the money of an invoice that
--    already has payments.
create or replace function private.invoices_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lines    integer;
  v_subtotal bigint;
  v_paid     bigint;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'invoice_must_start_as_draft' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;

    return new;
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_paid
    from public.invoice_payments p
   where p.invoice_id = new.id;

  if new.status = 'void' then
    if new.void_reason is null or char_length(btrim(new.void_reason)) < 3 then
      raise exception 'void_reason_required' using errcode = '22023';
    end if;
    if old.status = 'void' and new.void_reason is distinct from old.void_reason then
      raise exception 'invoice_is_void' using errcode = '42501';
    end if;
    if old.status <> 'void' and v_paid > 0 then
      raise exception 'invoice_has_payments' using errcode = '22023';
    end if;
    return new;
  end if;

  if old.status = 'void' and new.status is distinct from old.status then
    raise exception 'invoice_is_void' using errcode = '42501';
  end if;

  -- Once money is recorded, the invoice's money is frozen. Correcting it
  -- means reversing the payment first, then editing, then re-recording.
  if v_paid > 0 and (
       new.discount_minor is distinct from old.discount_minor
       or new.vat_rate_bp is distinct from old.vat_rate_bp
       or new.subtotal_minor is distinct from old.subtotal_minor
       or new.total_minor is distinct from old.total_minor
     ) then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  if new.total_minor < v_paid then
    raise exception 'payment_exceeds_invoice' using errcode = '22023';
  end if;

  if new.status in ('paid', 'partially_paid') and new.status is distinct from old.status then
    if new.status = 'paid' and v_paid < new.total_minor then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;

    if new.status = 'partially_paid' and v_paid <= 0 then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;
  end if;

  if new.status <> 'draft' and new.status is distinct from old.status then
    select count(*), coalesce(sum(l.line_total_minor), 0)
      into v_lines, v_subtotal
      from public.invoice_lines l
     where l.invoice_id = new.id;

    if v_lines = 0 or v_subtotal - new.discount_minor <= 0 then
      raise exception 'invoice_needs_lines' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.invoices_validate() from public, anon, authenticated;

-- 3. Lines of an invoice with payments are frozen too: the recalc they
--    trigger would otherwise rewrite a paid invoice's total.
create or replace function private.invoice_lines_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_tenant uuid;
  v_paid           bigint;
begin
  select i.tenant_id into v_invoice_tenant
  from public.invoices i
  where i.id = coalesce(new.invoice_id, old.invoice_id);

  if v_invoice_tenant is null then
    raise exception 'invoice_not_found' using errcode = '23503';
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_paid
    from public.invoice_payments p
   where p.invoice_id = coalesce(new.invoice_id, old.invoice_id);

  if v_paid > 0 then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  new.tenant_id := v_invoice_tenant;
  new.line_total_minor := (new.unit_price_minor * new.quantity_milli + 500) / 1000;
  return new;
end;
$$;

revoke all on function private.invoice_lines_before() from public, anon, authenticated;

drop trigger if exists invoice_lines_before_write on public.invoice_lines;
create trigger invoice_lines_before_write
  before insert or update or delete on public.invoice_lines
  for each row execute function private.invoice_lines_before();

-- 4. Re-derive payment state whenever totals move (discount/rate edit or a
--    line change), so status can never disagree with the money.
create or replace function private.invoices_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal bigint;
  v_base     bigint;
  v_vat      bigint;
  v_discount bigint;
begin
  select coalesce(sum(l.line_total_minor), 0)
    into v_subtotal
  from public.invoice_lines l
  where l.invoice_id = new.id;

  v_discount := least(new.discount_minor, v_subtotal);
  v_base := v_subtotal - v_discount;
  v_vat := (v_base * new.vat_rate_bp + 5000) / 10000;

  if new.subtotal_minor <> v_subtotal
     or new.discount_minor <> v_discount
     or new.vat_minor <> v_vat
     or new.total_minor <> v_base + v_vat then
    update public.invoices
       set subtotal_minor = v_subtotal,
           discount_minor = v_discount,
           vat_minor = v_vat,
           total_minor = v_base + v_vat
     where id = new.id;
    perform private.recalc_invoice_payment_state(new.id);
  end if;

  return null;
end;
$$;

revoke all on function private.invoices_after_update() from public, anon, authenticated;

create or replace function private.invoice_lines_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_invoice_totals(old.invoice_id);
    perform private.recalc_invoice_payment_state(old.invoice_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform private.recalc_invoice_totals(old.invoice_id);
    perform private.recalc_invoice_payment_state(old.invoice_id);
  end if;

  perform private.recalc_invoice_totals(new.invoice_id);
  perform private.recalc_invoice_payment_state(new.invoice_id);
  return null;
end;
$$;

revoke all on function private.invoice_lines_after() from public, anon, authenticated;

-- 5. Collections count what is still owed: sent AND partially paid, at
--    balance (total minus receipts), never below zero.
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
      greatest(i.total_minor - coalesce(p.paid_minor, 0), 0)::bigint as balance_minor,
      i.buyer_name,
      case
        when i.due_date is null then 0
        else greatest(0, p_today - i.due_date)
      end as days_late
    from public.invoices i
    left join (
      select invoice_id, sum(amount_minor) as paid_minor
      from public.invoice_payments
      group by invoice_id
    ) p on p.invoice_id = i.id
    where i.status in ('sent', 'partially_paid')
      and i.total_minor - coalesce(p.paid_minor, 0) > 0
  ),
  bucketed as (
    select
      o.id,
      o.balance_minor,
      o.buyer_name,
      case
        when o.days_late = 0 then 'not_due'
        when o.days_late <= 30 then 'late_1_30'
        when o.days_late <= 60 then 'late_31_60'
        else 'late_60_plus'
      end as bucket
    from owed o
  )
  select jsonb_build_object(
    'outstandingMinor', coalesce((select sum(balance_minor) from bucketed), 0)::bigint,
    'overdueMinor', coalesce((select sum(balance_minor) from bucketed where bucket <> 'not_due'), 0)::bigint,
    'owedCount', (select count(*) from bucketed)::bigint,
    'collectedMinor', coalesce((
      select sum(p.amount_minor)
      from public.invoice_payments p
      join public.invoices i on i.id = p.invoice_id
      where i.status <> 'void'
    ), 0)::bigint,
    'paidCount', (select count(*) from public.invoices i where i.status = 'paid')::bigint,
    'draftCount', (select count(*) from public.invoices i where i.status = 'draft')::bigint,
    'customerCount', (
      select count(distinct lower(btrim(regexp_replace(buyer_name, '\s+', ' ', 'g'))))
      from bucketed
    )::bigint,
    'buckets', jsonb_build_array(
      jsonb_build_object(
        'bucket', 'not_due',
        'count', (select count(*) from bucketed where bucket = 'not_due')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'not_due'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_1_30',
        'count', (select count(*) from bucketed where bucket = 'late_1_30')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_1_30'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_31_60',
        'count', (select count(*) from bucketed where bucket = 'late_31_60')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_31_60'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_60_plus',
        'count', (select count(*) from bucketed where bucket = 'late_60_plus')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_60_plus'), 0)::bigint
      )
    )
  );
$$;

revoke all on function public.collections_totals(date) from public, anon;
grant execute on function public.collections_totals(date) to authenticated;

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
      greatest(i.total_minor - coalesce(p.paid_minor, 0), 0)::bigint as balance_minor,
      i.buyer_name,
      i.contact_id,
      i.company_id,
      i.due_date,
      case when i.due_date is null then 0 else greatest(0, p_today - i.due_date) end as days_late
    from public.invoices i
    left join (
      select invoice_id, sum(amount_minor) as paid_minor
      from public.invoice_payments
      group by invoice_id
    ) p on p.invoice_id = i.id
    where i.status in ('sent', 'partially_paid')
      and i.total_minor - coalesce(p.paid_minor, 0) > 0
  ),
  in_bucket as (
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
      sum(o.balance_minor)::bigint as outstanding_minor,
      coalesce(sum(o.balance_minor) filter (where o.days_late > 0), 0)::bigint as overdue_minor,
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
    o.customer_key asc
  limit greatest(coalesce(p_limit, 25), 0)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.collections_customers(date, integer, integer, text, text, text, text)
  from public, anon;
grant execute on function public.collections_customers(date, integer, integer, text, text, text, text)
  to authenticated;

-- 6. Forecast "collected in range" counts receipts in the range, partial
--    payments included, instead of only invoices that reached paid.
create or replace function public.collected_in_range(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'paidCount', count(distinct p.invoice_id)::bigint,
    'collectedMinor', coalesce(sum(p.amount_minor), 0)::bigint
  )
  from public.invoice_payments p
  join public.invoices i on i.id = p.invoice_id
  where i.status <> 'void'
    and p.paid_on >= (p_from at time zone 'Africa/Cairo')::date
    and p.paid_on < (p_to at time zone 'Africa/Cairo')::date;
$$;

revoke all on function public.collected_in_range(timestamptz, timestamptz) from public, anon;
grant execute on function public.collected_in_range(timestamptz, timestamptz) to authenticated;
