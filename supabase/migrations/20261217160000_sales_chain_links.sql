-- The chain, linked: lead -> deal -> quotation -> invoice -> payments.
--
-- Before this migration a quotation had a deal_id column nothing ever filled, and an invoice
-- had no way back to the quotation it was written from: the four numbers a customer sees
-- (deal, quotation, invoice, collected) were four unrelated records. This migration gives the
-- invoice its quotation, makes the deal a requirement on a quotation, and keeps the two
-- pointers agreeing with each other in the database rather than in the screen that wrote them.
--
-- The VAT rate becomes a tenant setting. Until now the invoice rate was a column default of
-- 1400 and the deal-generated invoices arrived with 0 because the payment plan form sent 0:
-- a zero-rated invoice was the default, not a decision. The default now comes from the tenant,
-- and the screens have to ask for zero explicitly.
--
-- Existing rows are not renumbered and not deleted. Quotations written before this migration
-- keep their empty deal until someone links them on the quotation screen; the guard below only
-- requires a deal on insert, so an old row can still be edited and linked.

-- 1. The tenant's VAT rate. 14% is the Egyptian standard rate and stays the default.
alter table public.tenants
  add column if not exists vat_rate_bp integer not null default 1400;

alter table public.tenants
  drop constraint if exists tenants_vat_rate_bp_check;
alter table public.tenants
  add constraint tenants_vat_rate_bp_check check (vat_rate_bp between 0 and 10000);

-- The rate a new invoice or quotation starts on, read from the tenant at insert time. A
-- default of 1400 was the standard rate by coincidence of the constant; this makes it the
-- tenant's own setting, so a company on 5% does not have to correct every invoice by hand.
create or replace function private.tenant_vat_rate()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select t.vat_rate_bp from public.tenants t where t.id = private.current_tenant_id()),
    1400
  )
$$;

revoke all on function private.tenant_vat_rate() from public, anon;
grant execute on function private.tenant_vat_rate() to authenticated;

alter table public.invoices   alter column vat_rate_bp set default private.tenant_vat_rate();
alter table public.quotations alter column vat_rate_bp set default private.tenant_vat_rate();

-- 2. The invoice's way back to its quotation, and the index that walks it.
alter table public.invoices
  add column if not exists quotation_id uuid references public.quotations(id) on delete set null;

create index if not exists invoices_quotation_idx on public.invoices (quotation_id);

-- One quotation becomes one invoice, ever. The conversion guard refuses a second conversion;
-- this makes the same rule true for anything writing the column directly.
create unique index if not exists invoices_quotation_unique
  on public.invoices (quotation_id) where quotation_id is not null;

-- 3. Backfill the link both ways from what the old conversion already recorded.
update public.invoices i
   set quotation_id = q.id
  from public.quotations q
 where q.invoice_id = i.id
   and i.quotation_id is null;

update public.invoices i
   set deal_id = q.deal_id
  from public.quotations q
 where q.id = i.quotation_id
   and i.deal_id is null
   and q.deal_id is not null;

-- 4. A quotation belongs to a deal: required on insert, never unset afterwards, and the deal
--    has to be one of this tenant's.
create or replace function private.quotations_deal_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal_tenant uuid;
begin
  if new.deal_id is null then
    raise exception 'quotation_needs_deal' using errcode = '22023';
  end if;

  select d.tenant_id into v_deal_tenant from public.deals d where d.id = new.deal_id;

  if v_deal_tenant is null then
    raise exception 'quotation_deal_not_found' using errcode = '23503';
  end if;

  if v_deal_tenant <> new.tenant_id then
    raise exception 'quotation_deal_tenant_mismatch' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.quotations_deal_guard() from public, anon, authenticated;

drop trigger if exists quotations_deal_required on public.quotations;
create trigger quotations_deal_required before insert on public.quotations
  for each row execute function private.quotations_deal_guard();

-- An old quotation may still be linked from the screen; it may not be unlinked.
create or replace function private.quotations_deal_keep()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal_tenant uuid;
begin
  if new.deal_id is null then
    if old.deal_id is not null then
      raise exception 'quotation_needs_deal' using errcode = '22023';
    end if;
    return new;
  end if;

  select d.tenant_id into v_deal_tenant from public.deals d where d.id = new.deal_id;

  if v_deal_tenant is null then
    raise exception 'quotation_deal_not_found' using errcode = '23503';
  end if;

  if v_deal_tenant <> new.tenant_id then
    raise exception 'quotation_deal_tenant_mismatch' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.quotations_deal_keep() from public, anon, authenticated;

drop trigger if exists quotations_deal_kept on public.quotations;
create trigger quotations_deal_kept before update of deal_id on public.quotations
  for each row execute function private.quotations_deal_keep();

-- 5. An invoice that came from a quotation carries that quotation's deal, always.
create or replace function private.invoices_chain_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal   uuid;
  v_tenant uuid;
begin
  if new.quotation_id is null then
    return new;
  end if;

  select q.deal_id, q.tenant_id into v_deal, v_tenant
    from public.quotations q
   where q.id = new.quotation_id;

  if v_tenant is null then
    raise exception 'invoice_quotation_not_found' using errcode = '23503';
  end if;

  if v_tenant <> new.tenant_id then
    raise exception 'invoice_quotation_tenant_mismatch' using errcode = '42501';
  end if;

  if v_deal is null then
    raise exception 'quotation_needs_deal' using errcode = '22023';
  end if;

  new.deal_id := v_deal;
  return new;
end;
$$;

revoke all on function private.invoices_chain_guard() from public, anon, authenticated;

drop trigger if exists invoices_chain_guard on public.invoices;
create trigger invoices_chain_guard before insert or update of quotation_id, deal_id, tenant_id
  on public.invoices
  for each row execute function private.invoices_chain_guard();

-- 6. Conversion writes the link, from any status the customer could have said yes to, and
--    refuses a quotation that has no deal instead of writing an invoice nobody can trace.
create or replace function public.convert_quotation_to_invoice(p_quotation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant       uuid;
  v_quotation    public.quotations;
  v_invoice_id   uuid;
  v_invoice_date date;
  v_notes        text;
begin
  v_tenant := private.active_tenant_id();
  if v_tenant is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_quotation
    from public.quotations q
   where q.id = p_quotation_id
     and q.tenant_id = v_tenant
   for update;

  if v_quotation.id is null then
    raise exception 'quotation_not_found' using errcode = '22023';
  end if;

  if v_quotation.invoice_id is not null then
    raise exception 'quotation_already_converted' using errcode = '22023';
  end if;

  if v_quotation.status = 'rejected' then
    raise exception 'quotation_rejected' using errcode = '22023';
  end if;

  if v_quotation.deal_id is null then
    raise exception 'quotation_needs_deal' using errcode = '22023';
  end if;

  if v_quotation.total_minor <= 0
     or not exists (select 1 from public.quotation_lines l where l.quotation_id = v_quotation.id) then
    raise exception 'quotation_has_no_lines' using errcode = '22023';
  end if;

  v_invoice_date := (now() at time zone 'Africa/Cairo')::date;

  -- The link to the quotation is the record now, so the note only has to read right on the
  -- customer's copy.
  v_notes := 'صادر عن عرض السعر ' || v_quotation.number
             || coalesce(E'\n' || nullif(btrim(v_quotation.notes), ''), '');

  insert into public.invoices (
    tenant_id, issue_date, due_date, company_id, contact_id, deal_id, quotation_id, currency,
    seller_name, seller_tax_number, seller_address,
    buyer_name, buyer_tax_number, buyer_address,
    discount_minor, vat_rate_bp, notes, owner_id
  ) values (
    v_tenant, v_invoice_date, v_invoice_date + 14, v_quotation.company_id,
    v_quotation.contact_id, v_quotation.deal_id, v_quotation.id, v_quotation.currency,
    v_quotation.seller_name, v_quotation.seller_tax_number, v_quotation.seller_address,
    v_quotation.buyer_name, v_quotation.buyer_tax_number, v_quotation.buyer_address,
    0, v_quotation.vat_rate_bp, v_notes, v_quotation.owner_id
  )
  returning id into v_invoice_id;

  insert into public.invoice_lines (
    invoice_id, description, item_code, quantity_milli, unit_price_minor, position
  )
  select v_invoice_id, l.description, l.item_code, l.quantity_milli, l.unit_price_minor, l.position
    from public.quotation_lines l
   where l.quotation_id = v_quotation.id
   order by l.position asc, l.created_at asc;

  if v_quotation.discount_minor > 0 then
    update public.invoices
       set discount_minor = v_quotation.discount_minor
     where id = v_invoice_id;
  end if;

  update public.quotations
     set invoice_id = v_invoice_id,
         status = 'accepted',
         accepted_at = coalesce(accepted_at, now())
   where id = v_quotation.id;

  return v_invoice_id;
end;
$$;

revoke all on function public.convert_quotation_to_invoice(uuid) from public, anon;
grant execute on function public.convert_quotation_to_invoice(uuid) to authenticated;
