-- A gap-free invoice series, and cancelling instead of deleting.
--
-- The series was `max(serial_no) + 1`. That is sequential until someone deletes an invoice:
-- delete the newest and the next invoice takes the number that was already on a customer's
-- paper; delete one in the middle and the number is gone for good. The live tenant shows the
-- second half of that: serials 1 and 23 to 33, twenty-one numbers eaten by deletes. Egyptian
-- e-invoicing expects an unbroken series, so the counter moves out of the rows and into a
-- per-tenant, per-year row that only ever goes up.
--
-- Delete goes away with it. An invoice is cancelled by voiding it: a status, a reason, who
-- cancelled it and when. The number stays on the record and is never reused, which is what
-- makes the series unbroken. The void is refused while the invoice carries payments, because
-- cancelling a document that has money against it has to start with the money.
--
-- Existing numbers are untouched: the counters are seeded from the highest serial each tenant
-- already issued, so the next invoice continues from there instead of renumbering history.

create table if not exists private.invoice_number_counters (
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  serial_year integer not null check (serial_year between 2000 and 2100),
  last_serial integer not null default 0 check (last_serial >= 0),
  primary key (tenant_id, serial_year)
);

-- Seed from what each tenant has already issued. greatest() so re-running this migration on a
-- tenant that has written invoices since can never walk the counter backwards.
insert into private.invoice_number_counters (tenant_id, serial_year, last_serial)
select i.tenant_id, i.serial_year, max(i.serial_no)
  from public.invoices i
 group by i.tenant_id, i.serial_year
on conflict (tenant_id, serial_year) do update
  set last_serial = greatest(private.invoice_number_counters.last_serial, excluded.last_serial);

create or replace function private.assign_invoice_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer;
  v_next integer;
begin
  v_year := extract(year from new.issue_date)::integer;

  -- Serialise numbering per tenant and year so two tabs cannot take the same serial.
  perform pg_advisory_xact_lock(
    hashtextextended('invoice:' || new.tenant_id::text || ':' || v_year::text, 0)
  );

  insert into private.invoice_number_counters (tenant_id, serial_year, last_serial)
  values (new.tenant_id, v_year, 0)
  on conflict (tenant_id, serial_year) do nothing;

  update private.invoice_number_counters
     set last_serial = last_serial + 1
   where tenant_id = new.tenant_id
     and serial_year = v_year
  returning last_serial into v_next;

  new.serial_year := v_year;
  new.serial_no := v_next;
  new.number := 'INV-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
  return new;
end;
$$;

revoke all on function private.assign_invoice_number() from public, anon, authenticated;

-- Cancelling instead of deleting.
alter table public.invoices add column if not exists void_reason text;
alter table public.invoices add column if not exists voided_at timestamptz;
alter table public.invoices add column if not exists voided_by uuid references auth.users(id);

alter table public.invoices drop constraint if exists invoices_void_reason_len;
alter table public.invoices
  add constraint invoices_void_reason_len
  check (void_reason is null or char_length(btrim(void_reason)) between 3 and 300);

create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant  uuid := private.active_tenant_id();
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
  v_invoice public.invoices;
begin
  if v_tenant is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'void_reason_required' using errcode = '22023';
  end if;

  select * into v_invoice
    from public.invoices i
   where i.id = p_invoice_id
     and i.tenant_id = v_tenant
   for update;

  if v_invoice.id is null then
    raise exception 'invoice_not_found' using errcode = '22023';
  end if;

  if v_invoice.status = 'void' then
    raise exception 'invoice_already_void' using errcode = '22023';
  end if;

  if exists (select 1 from public.invoice_payments p where p.invoice_id = v_invoice.id) then
    raise exception 'invoice_has_payments' using errcode = '22023';
  end if;

  update public.invoices
     set status = 'void',
         void_reason = v_reason,
         voided_at = now(),
         voided_by = (select auth.uid()),
         paid_at = null
   where id = v_invoice.id
  returning * into v_invoice;

  return v_invoice;
end;
$$;

revoke all on function public.void_invoice(uuid, text) from public, anon;
grant execute on function public.void_invoice(uuid, text) to authenticated;

-- No delete path: not the screen's, not an RPC's.
drop policy if exists invoices_delete on public.invoices;
revoke delete on table public.invoices from authenticated;

create or replace function private.invoices_no_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'invoice_delete_not_allowed' using errcode = '42501';
end;
$$;

revoke all on function private.invoices_no_delete() from public, anon, authenticated;

drop trigger if exists invoices_no_delete on public.invoices;
create trigger invoices_no_delete before delete on public.invoices
  for each row execute function private.invoices_no_delete();

-- The payment plan used to delete the drafts it had generated when a plan was rebuilt. It
-- cancels them now, with a reason, so a rebuilt plan never leaves a hole in the series.
create or replace function private.drop_plan_invoices(p_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issued integer;
begin
  select count(*)
    into v_issued
  from public.installments i
  join public.invoices v on v.id = i.invoice_id
  where i.plan_id = p_plan_id
    and v.status not in ('draft', 'void');

  if v_issued > 0 then
    raise exception 'payment_plan_invoices_issued' using errcode = '23514';
  end if;

  update public.invoices v
     set status = 'void',
         void_reason = 'خطة السداد اتغيرت',
         voided_at = now(),
         voided_by = (select auth.uid()),
         paid_at = null
    from public.installments i
   where i.plan_id = p_plan_id
     and v.id = i.invoice_id
     and v.status = 'draft';
end;
$$;

revoke all on function private.drop_plan_invoices(uuid) from public, anon, authenticated;
