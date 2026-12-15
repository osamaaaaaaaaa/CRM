-- Quotations (عرض سعر) and quotation lines.
--
-- A quotation is the paper the customer says yes to; the invoice is the one they pay.
-- The money rules are the invoice rules, restated here rather than re-invented: money is
-- integer piastres in every *_minor column, quantity is integer thousandths
-- (quantity_milli), and the same rounding rule applies:
--
--   line_total = round_half_up(unit_price_minor * quantity_milli / 1000)
--   subtotal   = sum(line_total) of the quotation's lines
--   vat        = round_half_up((subtotal - discount) * vat_rate_bp / 10000)
--   total      = subtotal - discount + vat
--
-- round_half_up is integer arithmetic: (a + b / 2) / b with an even b, so nothing passes
-- through a float. VAT is computed once on the discounted base, as on the invoice.
--
-- The invoice triggers of 20261215180600_invoices.sql cannot be reused as they are: they
-- are bound to the invoices tables by name, and that migration is already applied and must
-- never be edited. The arithmetic therefore lives in two immutable helpers below
-- (private.money_line_total, private.money_vat) so this migration states the rule once,
-- and the quotation triggers call them.
--
-- The quotation number is assigned by the database: one series per tenant per Cairo year,
-- QTN-2026-0001, QTN-2026-0002, ... serialised by a per-tenant advisory lock and made
-- unique twice (tenant + year + serial, tenant + number). It is immutable after insert.
--
-- Status is draft -> sent -> accepted or rejected. "Expired" is never stored: the UI
-- derives it from status = 'sent' and a valid_until before today in Cairo, the same way
-- "overdue" is derived for an invoice.
--
-- Conversion is one call: public.convert_quotation_to_invoice(uuid) inserts a draft
-- invoice with the quotation's lines, lets the invoice triggers compute the money, and
-- links both records. It only converts a quotation the customer accepted, and it never
-- converts one twice.

-- The two arithmetic helpers, used by the quotation triggers below.
create or replace function private.money_line_total(p_unit_price_minor bigint, p_quantity_milli bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (p_unit_price_minor * p_quantity_milli + 500) / 1000
$$;

create or replace function private.money_vat(p_base_minor bigint, p_rate_bp integer)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (p_base_minor * p_rate_bp::bigint + 5000) / 10000
$$;

revoke all on function private.money_line_total(bigint, bigint) from public, anon, authenticated;
revoke all on function private.money_vat(bigint, integer) from public, anon, authenticated;

create table public.quotations (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null default private.current_tenant_id()
                       references public.tenants(id) on delete cascade,
  number             text not null,
  serial_year        integer not null check (serial_year between 2000 and 2100),
  serial_no          integer not null check (serial_no >= 1),
  status             text not null default 'draft'
                       check (status in ('draft', 'sent', 'accepted', 'rejected')),
  issue_date         date not null default (now() at time zone 'Africa/Cairo')::date,
  valid_until        date,
  company_id         uuid references public.companies(id) on delete set null,
  contact_id         uuid references public.contacts(id) on delete set null,
  deal_id            uuid references public.deals(id) on delete set null,
  currency           char(3) not null default 'EGP',
  seller_name        text not null default ''
                       check (char_length(seller_name) <= 200),
  seller_tax_number  text,
  seller_address     text,
  buyer_name         text not null default ''
                       check (char_length(buyer_name) <= 200),
  buyer_tax_number   text,
  buyer_address      text,
  subtotal_minor     bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor     bigint not null default 0 check (discount_minor >= 0),
  vat_rate_bp        integer not null default 1400 check (vat_rate_bp between 0 and 10000),
  vat_minor          bigint not null default 0 check (vat_minor >= 0),
  total_minor        bigint not null default 0 check (total_minor >= 0),
  notes              text,
  accepted_at        timestamptz,
  rejected_at        timestamptz,
  invoice_id         uuid references public.invoices(id) on delete set null,
  owner_id           uuid references auth.users(id),
  created_by         uuid not null default auth.uid() references auth.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (tenant_id, serial_year, serial_no),
  unique (tenant_id, number),
  check (valid_until is null or valid_until >= issue_date),
  check (discount_minor <= subtotal_minor)
);

create index quotations_tenant_created_idx on public.quotations (tenant_id, created_at desc);
create index quotations_tenant_issue_idx   on public.quotations (tenant_id, issue_date desc);
create index quotations_tenant_status_idx  on public.quotations (tenant_id, status);
create index quotations_company_idx        on public.quotations (company_id);
create index quotations_contact_idx        on public.quotations (contact_id);
create index quotations_deal_idx           on public.quotations (deal_id);
create index quotations_invoice_idx        on public.quotations (invoice_id);

alter table public.quotations enable row level security;
revoke all on table public.quotations from anon, authenticated;
grant select, insert, update, delete on table public.quotations to authenticated;

create policy quotations_select on public.quotations
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy quotations_insert on public.quotations
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy quotations_update on public.quotations
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy quotations_delete on public.quotations
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger quotations_tenant_immutable before update of tenant_id on public.quotations
  for each row execute function private.reject_tenant_change();
create trigger quotations_touch before update on public.quotations
  for each row execute function private.touch_updated_at();

create table public.quotation_lines (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null default private.current_tenant_id()
                     references public.tenants(id) on delete cascade,
  quotation_id     uuid not null references public.quotations(id) on delete cascade,
  position         integer not null default 10,
  description      text not null check (char_length(btrim(description)) between 1 and 300),
  item_code        text,
  quantity_milli   bigint not null default 1000 check (quantity_milli > 0),
  unit_price_minor bigint not null default 0 check (unit_price_minor >= 0),
  line_total_minor bigint not null default 0 check (line_total_minor >= 0),
  created_by       uuid not null default auth.uid() references auth.users(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index quotation_lines_quotation_idx on public.quotation_lines (quotation_id, position asc);
create index quotation_lines_tenant_idx    on public.quotation_lines (tenant_id, created_at desc);

alter table public.quotation_lines enable row level security;
revoke all on table public.quotation_lines from anon, authenticated;
grant select, insert, update, delete on table public.quotation_lines to authenticated;

create policy quotation_lines_select on public.quotation_lines
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy quotation_lines_insert on public.quotation_lines
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy quotation_lines_update on public.quotation_lines
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy quotation_lines_delete on public.quotation_lines
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger quotation_lines_tenant_immutable before update of tenant_id on public.quotation_lines
  for each row execute function private.reject_tenant_change();
create trigger quotation_lines_touch before update on public.quotation_lines
  for each row execute function private.touch_updated_at();

-- Number assignment. Server-owned: whatever the client sends for number, serial_year and
-- serial_no is replaced here.
create or replace function private.assign_quotation_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer;
begin
  v_year := extract(year from new.issue_date)::integer;

  perform pg_advisory_xact_lock(
    hashtextextended('quotation:' || new.tenant_id::text || ':' || v_year::text, 0)
  );

  select coalesce(max(q.serial_no), 0) + 1
    into new.serial_no
  from public.quotations q
  where q.tenant_id = new.tenant_id
    and q.serial_year = v_year;

  new.serial_year := v_year;
  new.number := 'QTN-' || v_year::text || '-' || lpad(new.serial_no::text, 4, '0');
  return new;
end;
$$;

revoke all on function private.assign_quotation_number() from public, anon, authenticated;

create trigger quotations_assign_number before insert on public.quotations
  for each row execute function private.assign_quotation_number();

-- A number is issued once, for the same reason an invoice number is.
create or replace function private.reject_quotation_renumber()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.number is distinct from old.number
     or new.serial_year is distinct from old.serial_year
     or new.serial_no is distinct from old.serial_no then
    raise exception 'quotation_number_is_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger quotations_number_immutable before update of number, serial_year, serial_no
  on public.quotations
  for each row execute function private.reject_quotation_renumber();

-- Line totals are computed here, never trusted from the client.
create or replace function private.quotation_lines_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  select q.tenant_id into v_tenant
  from public.quotations q
  where q.id = new.quotation_id;

  if v_tenant is null then
    raise exception 'quotation_not_found' using errcode = '22023';
  end if;

  -- A line always belongs to its quotation's tenant, whatever the client sent.
  new.tenant_id := v_tenant;
  new.line_total_minor := private.money_line_total(new.unit_price_minor, new.quantity_milli);
  return new;
end;
$$;

revoke all on function private.quotation_lines_before() from public, anon, authenticated;

create trigger quotation_lines_before_write before insert or update on public.quotation_lines
  for each row execute function private.quotation_lines_before();

create or replace function private.recalc_quotation_totals(p_quotation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal bigint;
  v_discount bigint;
  v_rate     integer;
  v_base     bigint;
  v_vat      bigint;
begin
  select coalesce(sum(l.line_total_minor), 0)
    into v_subtotal
  from public.quotation_lines l
  where l.quotation_id = p_quotation_id;

  select q.discount_minor, q.vat_rate_bp
    into v_discount, v_rate
  from public.quotations q
  where q.id = p_quotation_id;

  if v_rate is null then
    return;
  end if;

  if v_discount > v_subtotal then
    v_discount := v_subtotal;
  end if;

  v_base := v_subtotal - v_discount;
  v_vat := private.money_vat(v_base, v_rate);

  update public.quotations
     set subtotal_minor = v_subtotal,
         discount_minor = v_discount,
         vat_minor = v_vat,
         total_minor = v_base + v_vat
   where id = p_quotation_id;
end;
$$;

revoke all on function private.recalc_quotation_totals(uuid) from public, anon, authenticated;

create or replace function private.quotation_lines_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_quotation_totals(old.quotation_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.quotation_id is distinct from old.quotation_id then
    perform private.recalc_quotation_totals(old.quotation_id);
  end if;

  perform private.recalc_quotation_totals(new.quotation_id);
  return null;
end;
$$;

revoke all on function private.quotation_lines_after() from public, anon, authenticated;

create trigger quotation_lines_after_write
  after insert or update or delete on public.quotation_lines
  for each row execute function private.quotation_lines_after();

create or replace function private.quotations_after_update()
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
  from public.quotation_lines l
  where l.quotation_id = new.id;

  v_discount := least(new.discount_minor, v_subtotal);
  v_base := v_subtotal - v_discount;
  v_vat := private.money_vat(v_base, new.vat_rate_bp);

  if new.subtotal_minor <> v_subtotal
     or new.discount_minor <> v_discount
     or new.vat_minor <> v_vat
     or new.total_minor <> v_base + v_vat then
    update public.quotations
       set subtotal_minor = v_subtotal,
           discount_minor = v_discount,
           vat_minor = v_vat,
           total_minor = v_base + v_vat
     where id = new.id;
  end if;

  return null;
end;
$$;

revoke all on function private.quotations_after_update() from public, anon, authenticated;

create trigger quotations_after_update
  after update of discount_minor, vat_rate_bp on public.quotations
  for each row execute function private.quotations_after_update();

-- A converted quotation is a closed record: the invoice it produced is the live document,
-- so the link cannot be repointed, the status cannot leave 'accepted', and the row cannot
-- be deleted out from under the invoice.
create or replace function private.quotations_guard_converted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.invoice_id is not null then
      raise exception 'quotation_is_converted' using errcode = '42501';
    end if;
    return old;
  end if;

  if old.invoice_id is not null
     and (new.invoice_id is distinct from old.invoice_id or new.status <> 'accepted') then
    raise exception 'quotation_is_converted' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function private.quotations_guard_converted() from public, anon, authenticated;

create trigger quotations_guard_converted before update or delete on public.quotations
  for each row execute function private.quotations_guard_converted();

-- Turn an accepted quotation into a draft invoice in one call.
--
-- The invoice is written through the ordinary inserts, so its own triggers assign the
-- number and compute the totals: this function never writes a money column itself. The
-- discount is written after the lines exist, because an invoice refuses a discount larger
-- than a subtotal of zero.
create or replace function public.convert_quotation_to_invoice(p_quotation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant      uuid;
  v_quotation   public.quotations;
  v_invoice_id  uuid;
  v_invoice_date date;
  v_notes       text;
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

  if v_quotation.status <> 'accepted' then
    raise exception 'quotation_not_accepted' using errcode = '22023';
  end if;

  v_invoice_date := (now() at time zone 'Africa/Cairo')::date;

  -- The invoice carries the quotation it came from in its notes, so the paper trail
  -- survives even when the quotation is filed away. The prefix is deliberate: this text
  -- ends up on a customer-facing invoice, so the fix for the doubled prefix below is one
  -- line and belongs in its own migration.
  v_notes := 'QTN ' || v_quotation.number
             || coalesce(E'\n' || v_quotation.notes, '');

  insert into public.invoices (
    tenant_id, issue_date, due_date, company_id, contact_id, deal_id, currency,
    seller_name, seller_tax_number, seller_address,
    buyer_name, buyer_tax_number, buyer_address,
    discount_minor, vat_rate_bp, notes, owner_id
  ) values (
    v_tenant, v_invoice_date, v_invoice_date + 14, v_quotation.company_id,
    v_quotation.contact_id, v_quotation.deal_id, v_quotation.currency,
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
