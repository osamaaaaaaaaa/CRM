-- Consistency follow-ups: dashboard outstanding at balance, paid states
-- cannot be walked back by hand, and units.deal_id follows the won deal.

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
    'outstandingMinor', coalesce((
      select sum(greatest(i.total_minor - coalesce(p.paid_minor, 0), 0))
      from public.invoices i
      left join (
        select invoice_id, sum(amount_minor) as paid_minor
        from public.invoice_payments group by invoice_id
      ) p on p.invoice_id = i.id
      where i.status in ('sent', 'partially_paid')
    ), 0)::bigint
  );
$$;

revoke all on function public.dashboard_snapshot(date) from public, anon;
grant execute on function public.dashboard_snapshot(date) to authenticated;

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

  -- Paid states are derived from receipts, never set by hand: an invoice
  -- with money on it cannot be walked back to draft or sent.
  if v_paid > 0 and old.status in ('paid', 'partially_paid')
     and new.status in ('draft', 'sent') then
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

create or replace function private.sync_unit_status_from_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_won     boolean := false;
  v_old_won boolean := false;
begin
  if to_regclass('public.units') is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.unit_id is not null then
      select ps.is_won into v_old_won
      from public.pipeline_stages ps where ps.id = old.stage_id;
      if coalesce(v_old_won, false)
         and not private.unit_has_other_won_deal(old.unit_id, old.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      -- Only this deal's own hold is released by deleting the deal.
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'deleted'
       where unit_id = old.unit_id and status = 'active' and deal_id = old.id;
    end if;
    return old;
  end if;

  select ps.is_won into v_won
  from public.pipeline_stages ps where ps.id = new.stage_id;
  v_won := coalesce(v_won, false);

  if tg_op = 'UPDATE' then
    select ps.is_won into v_old_won
    from public.pipeline_stages ps where ps.id = old.stage_id;
    v_old_won := coalesce(v_old_won, false);

    -- The deal left its old unit: free it if this deal had contracted it.
    if old.unit_id is not null and old.unit_id is distinct from new.unit_id then
      if v_old_won and not private.unit_has_other_won_deal(old.unit_id, new.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'manual'
       where unit_id = old.unit_id and status = 'active' and deal_id = new.id;
    end if;
  end if;

  if new.unit_id is null then
    return new;
  end if;

  if v_won then
    perform private.set_unit_status(new.unit_id, 'contracted');
    update public.units set deal_id = new.id where id = new.unit_id;
    -- Convert this deal's hold, or an unlinked hold on the unit. A hold
    -- linked to a different deal belongs to that deal and stays untouched.
    update public.unit_holds
       set status = 'converted', released_at = now(), release_reason = 'deal_won',
           deal_id = new.id
     where unit_id = new.unit_id and status = 'active'
       and (deal_id is null or deal_id = new.id);
    return new;
  end if;

  -- Not won: only a deal that used to be won gives the unit back. An open
  -- deal that never contracted the unit changes nothing here.
  if tg_op = 'UPDATE' and v_old_won and old.unit_id = new.unit_id
     and not private.unit_has_other_won_deal(new.unit_id, new.id) then
    perform private.set_unit_status(new.unit_id, 'available', 'contracted');
    update public.units set deal_id = null where id = new.unit_id and deal_id = new.id;
    update public.unit_holds
       set status = 'released', released_at = now(), release_reason = 'manual'
     where unit_id = new.unit_id and status = 'active' and deal_id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_unit_status_from_deal() from public, anon, authenticated;
