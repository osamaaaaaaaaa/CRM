-- Payments are a table, and an invoice's paid figure is the sum of them.
--
-- Until now "تحصيل" was one button that flipped a status text and stamped paid_at. There was
-- no record of how much was received, when, how, or by whom, so a customer who paid 100,000 of
-- 285,000 could not be recorded at all, and the collected total on the collections screen was a
-- number no row in the database backed.
--
-- This migration:
--   * adds public.invoice_payments, one row per receipt: amount, method, date, reference,
--     note, and who recorded it;
--   * refuses a payment that would take the invoice past its total, and refuses any payment on
--     a draft (nothing has been sent yet) or a void invoice;
--   * derives the invoice status from the payments: sent -> partially_paid -> paid, with
--     paid_at set only when the invoice is fully paid;
--   * writes one payment for every invoice the old button had already marked paid, dated with
--     the paid_at it stamped, so the ledger explains the number the collections screen shows.
--
-- The role rules are the invoice rules, unchanged: recording a payment is a money write, which
-- is the same permission that already lets a member edit an invoice.

create table if not exists public.invoice_payments (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  invoice_id   uuid not null references public.invoices(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  method       text not null default 'cash'
                 check (method in ('cash', 'bank_transfer', 'cheque', 'card', 'wallet', 'other')),
  paid_on      date not null default (now() at time zone 'Africa/Cairo')::date,
  reference    text check (reference is null or char_length(btrim(reference)) between 1 and 120),
  note         text check (note is null or char_length(btrim(note)) between 1 and 500),
  recorded_by  uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists invoice_payments_invoice_idx on public.invoice_payments (invoice_id, paid_on asc, created_at asc);
create index if not exists invoice_payments_tenant_idx  on public.invoice_payments (tenant_id, paid_on desc);

alter table public.invoice_payments enable row level security;
revoke all on table public.invoice_payments from anon, authenticated;
grant select, insert, update, delete on table public.invoice_payments to authenticated;

drop policy if exists invoice_payments_select on public.invoice_payments;
create policy invoice_payments_select on public.invoice_payments
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

drop policy if exists invoice_payments_insert on public.invoice_payments;
create policy invoice_payments_insert on public.invoice_payments
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and recorded_by = (select auth.uid())
              and (select private.can_write_money()));

drop policy if exists invoice_payments_update on public.invoice_payments;
create policy invoice_payments_update on public.invoice_payments
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()) and (select private.can_write_money()))
  with check (tenant_id = (select private.active_tenant_id()) and (select private.can_write_money()));

drop policy if exists invoice_payments_delete on public.invoice_payments;
create policy invoice_payments_delete on public.invoice_payments
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()) and (select private.can_write_money()));

drop trigger if exists invoice_payments_tenant_immutable on public.invoice_payments;
create trigger invoice_payments_tenant_immutable before update of tenant_id on public.invoice_payments
  for each row execute function private.reject_tenant_change();

drop trigger if exists invoice_payments_touch on public.invoice_payments;
create trigger invoice_payments_touch before update on public.invoice_payments
  for each row execute function private.touch_updated_at();

-- The same role gate the invoice tables carry, so a support member cannot record money.
drop trigger if exists invoice_payments_role_guard on public.invoice_payments;
create trigger invoice_payments_role_guard before insert or update or delete on public.invoice_payments
  for each row execute function private.enforce_member_role_write('money');

-- Every payment is a money movement: it belongs in the audit log beside the invoice it settles.
drop trigger if exists invoice_payments_audit on public.invoice_payments;
create trigger invoice_payments_audit after insert or update or delete on public.invoice_payments
  for each row execute function private.audit_row();

-- A payment row belongs to its invoice's tenant, and cannot overpay it.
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
  select i.tenant_id, i.status, i.total_minor
    into v_tenant, v_status, v_total
    from public.invoices i
   where i.id = new.invoice_id;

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

drop trigger if exists invoice_payments_before_write on public.invoice_payments;
create trigger invoice_payments_before_write before insert or update on public.invoice_payments
  for each row execute function private.invoice_payments_before();

-- The invoice's paid figure, derived. Nothing else sets status to paid or partially paid.
create or replace function private.recalc_invoice_payment_state(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status   text;
  v_total    bigint;
  v_paid     bigint;
  v_paid_at  timestamptz;
  v_last_on  date;
begin
  select i.status, i.total_minor, i.paid_at
    into v_status, v_total, v_paid_at
    from public.invoices i
   where i.id = p_invoice_id
   for update;

  if v_status is null then
    return;
  end if;

  select coalesce(sum(p.amount_minor), 0), max(p.paid_on)
    into v_paid, v_last_on
    from public.invoice_payments p
   where p.invoice_id = p_invoice_id;

  if v_status = 'void' then
    update public.invoices set paid_at = null where id = p_invoice_id;
    return;
  end if;

  if v_paid <= 0 then
    update public.invoices
       set status = case when v_status in ('paid', 'partially_paid') then 'sent' else v_status end,
           paid_at = null
     where id = p_invoice_id;
    return;
  end if;

  if v_paid < v_total then
    update public.invoices
       set status = 'partially_paid',
           paid_at = null
     where id = p_invoice_id;
    return;
  end if;

  update public.invoices
     set status = 'paid',
         paid_at = coalesce(v_paid_at, v_last_on::timestamp at time zone 'Africa/Cairo', now())
   where id = p_invoice_id;
end;
$$;

revoke all on function private.recalc_invoice_payment_state(uuid) from public, anon, authenticated;

create or replace function private.invoice_payments_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_invoice_payment_state(old.invoice_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform private.recalc_invoice_payment_state(old.invoice_id);
  end if;

  perform private.recalc_invoice_payment_state(new.invoice_id);
  return null;
end;
$$;

revoke all on function private.invoice_payments_after() from public, anon, authenticated;

drop trigger if exists invoice_payments_after_write on public.invoice_payments;
create trigger invoice_payments_after_write after insert or update or delete on public.invoice_payments
  for each row execute function private.invoice_payments_after();

-- The status column learns the two words the payments produce, and one for a cancelled
-- invoice; the old check only knew draft, sent and paid.
alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices
  add constraint invoices_status_check
  check (status in ('draft', 'sent', 'partially_paid', 'paid', 'void'));

-- The old button left invoices marked paid with no receipt behind them. Write the receipt the
-- button implied, dated the day it was pressed, so the ledger explains the collected figure.
insert into public.invoice_payments (
  tenant_id, invoice_id, amount_minor, method, paid_on, reference, note, recorded_by, created_at
)
select i.tenant_id,
       i.id,
       i.total_minor,
       'other',
       coalesce((i.paid_at at time zone 'Africa/Cairo')::date, i.issue_date),
       'ترحيل',
       null,
       i.created_by,
       coalesce(i.paid_at, i.created_at)
  from public.invoices i
 where i.status = 'paid'
   and i.total_minor > 0
   and not exists (select 1 from public.invoice_payments p where p.invoice_id = i.id);
