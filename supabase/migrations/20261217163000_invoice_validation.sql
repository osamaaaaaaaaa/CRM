-- An invoice that cannot be empty, undated, or marked paid without money.
--
-- Two live invoices are the reason for this: INV-2026-0023 for 0.00 with no lines at all, and
-- INV-2026-0032 sent with no due date, which the collections screen then treats as "not due
-- yet" forever. Both were accepted because nothing checked the row before it was written.
--
-- The rules, in one place:
--   * a new invoice is always a draft, and always has a due date;
--   * an invoice can only leave draft when it has lines, a value, and a due date;
--   * "paid" and "partially paid" are only reachable from recorded payments;
--   * a cancelled invoice says why, and stays cancelled.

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

  if new.status = 'void' then
    if new.void_reason is null or char_length(btrim(new.void_reason)) < 3 then
      raise exception 'void_reason_required' using errcode = '22023';
    end if;
    if old.status = 'void' and new.void_reason is distinct from old.void_reason then
      raise exception 'invoice_is_void' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.status = 'void' and new.status is distinct from old.status then
    raise exception 'invoice_is_void' using errcode = '42501';
  end if;

  if new.status in ('paid', 'partially_paid') and new.status is distinct from old.status then
    select coalesce(sum(p.amount_minor), 0) into v_paid
      from public.invoice_payments p
     where p.invoice_id = new.id;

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

drop trigger if exists invoices_validate on public.invoices;
create trigger invoices_validate before insert or update on public.invoices
  for each row execute function private.invoices_validate();
