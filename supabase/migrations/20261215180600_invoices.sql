-- Invoices and invoice lines.
--
-- Money is integer piastres in every *_minor column, never numeric and never a float.
-- Quantity is integer thousandths (quantity_milli): 1.5 units is 1500, so a fractional
-- quantity never becomes a float on the way to a total.
--
-- Rounding rule, written down once and applied by the triggers below:
--   line_total = round_half_up(unit_price_minor * quantity_milli / 1000)
--   subtotal   = sum(line_total) of the invoice's lines
--   vat        = round_half_up((subtotal - discount) * vat_rate_bp / 10000)
--   total      = subtotal - discount + vat
-- round_half_up(a, b) is (a + b / 2) / b in bigint integer division (b is even), so the
-- result is exact to the piastre and independent of any floating point representation.
-- VAT is computed once per invoice on the discounted base, not per line, which is what
-- the Egyptian VAT invoice shows.
--
-- The invoice number is assigned by the database, never by the client: one series per
-- tenant per calendar year (Cairo wall clock), INV-2026-0001, INV-2026-0002, ...
-- A per-tenant advisory lock serialises concurrent inserts, and two unique constraints
-- (tenant + year + serial, and tenant + number) make a duplicate impossible.

create table public.invoices (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null default private.current_tenant_id()
                       references public.tenants(id) on delete cascade,
  number             text not null,
  serial_year        integer not null check (serial_year between 2000 and 2100),
  serial_no          integer not null check (serial_no >= 1),
  status             text not null default 'draft'
                       check (status in ('draft', 'sent', 'paid')),
  issue_date         date not null default (now() at time zone 'Africa/Cairo')::date,
  due_date           date,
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
  paid_at            timestamptz,
  notes              text,
  eta_uuid           text,
  eta_status         text not null default 'not_sent'
                       check (eta_status in ('not_sent', 'sent', 'accepted', 'rejected')),
  eta_submitted_at   timestamptz,
  owner_id           uuid references auth.users(id),
  created_by         uuid not null default auth.uid() references auth.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (tenant_id, serial_year, serial_no),
  unique (tenant_id, number),
  check (due_date is null or due_date >= issue_date),
  check (discount_minor <= subtotal_minor)
);

create index invoices_tenant_created_idx on public.invoices (tenant_id, created_at desc);
create index invoices_tenant_issue_idx   on public.invoices (tenant_id, issue_date desc);
create index invoices_tenant_status_idx  on public.invoices (tenant_id, status);
create index invoices_company_idx        on public.invoices (company_id);
create index invoices_contact_idx        on public.invoices (contact_id);
create index invoices_deal_idx           on public.invoices (deal_id);

alter table public.invoices enable row level security;
revoke all on table public.invoices from anon, authenticated;
grant select, insert, update, delete on table public.invoices to authenticated;

create policy invoices_select on public.invoices
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy invoices_insert on public.invoices
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy invoices_update on public.invoices
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy invoices_delete on public.invoices
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger invoices_tenant_immutable before update of tenant_id on public.invoices
  for each row execute function private.reject_tenant_change();
create trigger invoices_touch before update on public.invoices
  for each row execute function private.touch_updated_at();

create table public.invoice_lines (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null default private.current_tenant_id()
                     references public.tenants(id) on delete cascade,
  invoice_id       uuid not null references public.invoices(id) on delete cascade,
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

create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id, position asc);
create index invoice_lines_tenant_idx  on public.invoice_lines (tenant_id, created_at desc);

alter table public.invoice_lines enable row level security;
revoke all on table public.invoice_lines from anon, authenticated;
grant select, insert, update, delete on table public.invoice_lines to authenticated;

create policy invoice_lines_select on public.invoice_lines
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy invoice_lines_insert on public.invoice_lines
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy invoice_lines_update on public.invoice_lines
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy invoice_lines_delete on public.invoice_lines
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger invoice_lines_tenant_immutable before update of tenant_id on public.invoice_lines
  for each row execute function private.reject_tenant_change();
create trigger invoice_lines_touch before update on public.invoice_lines
  for each row execute function private.touch_updated_at();

-- Number assignment. Server-owned: whatever the client sends for number, serial_year
-- and serial_no is replaced here.
create or replace function private.assign_invoice_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer;
begin
  v_year := extract(year from new.issue_date)::integer;

  -- Serialise numbering per tenant and year so two tabs cannot take the same serial.
  perform pg_advisory_xact_lock(
    hashtextextended('invoice:' || new.tenant_id::text || ':' || v_year::text, 0)
  );

  select coalesce(max(i.serial_no), 0) + 1
    into new.serial_no
  from public.invoices i
  where i.tenant_id = new.tenant_id
    and i.serial_year = v_year;

  new.serial_year := v_year;
  new.number := 'INV-' || v_year::text || '-' || lpad(new.serial_no::text, 4, '0');
  return new;
end;
$$;

revoke all on function private.assign_invoice_number() from public, anon, authenticated;

create trigger invoices_assign_number before insert on public.invoices
  for each row execute function private.assign_invoice_number();

-- A number is issued once. Renumbering after the customer has the paper is how two
-- invoices end up with the same number, so the columns are immutable.
create or replace function private.reject_invoice_renumber()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.number is distinct from old.number
     or new.serial_year is distinct from old.serial_year
     or new.serial_no is distinct from old.serial_no then
    raise exception 'invoice_number_is_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger invoices_number_immutable before update of number, serial_year, serial_no
  on public.invoices
  for each row execute function private.reject_invoice_renumber();

-- Line totals are computed here, never trusted from the client.
create or replace function private.invoice_lines_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_tenant uuid;
begin
  select i.tenant_id into v_invoice_tenant
  from public.invoices i
  where i.id = new.invoice_id;

  if v_invoice_tenant is null then
    raise exception 'invoice_not_found' using errcode = '23503';
  end if;

  -- A line always belongs to its invoice's tenant, whatever the client sent.
  new.tenant_id := v_invoice_tenant;
  new.line_total_minor := (new.unit_price_minor * new.quantity_milli + 500) / 1000;
  return new;
end;
$$;

revoke all on function private.invoice_lines_before() from public, anon, authenticated;

create trigger invoice_lines_before_write before insert or update on public.invoice_lines
  for each row execute function private.invoice_lines_before();

-- Recompute an invoice's subtotal, VAT and total from its lines.
create or replace function private.recalc_invoice_totals(p_invoice_id uuid)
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
  from public.invoice_lines l
  where l.invoice_id = p_invoice_id;

  select i.discount_minor, i.vat_rate_bp
    into v_discount, v_rate
  from public.invoices i
  where i.id = p_invoice_id;

  if v_rate is null then
    return;
  end if;

  -- Removing lines can leave a discount larger than what is left to discount. Cap it at
  -- the subtotal rather than store a negative total.
  if v_discount > v_subtotal then
    v_discount := v_subtotal;
  end if;

  v_base := v_subtotal - v_discount;
  v_vat := (v_base * v_rate + 5000) / 10000;

  update public.invoices
     set subtotal_minor = v_subtotal,
         discount_minor = v_discount,
         vat_minor = v_vat,
         total_minor = v_base + v_vat
   where id = p_invoice_id;
end;
$$;

revoke all on function private.recalc_invoice_totals(uuid) from public, anon, authenticated;

create or replace function private.invoice_lines_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_invoice_totals(old.invoice_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform private.recalc_invoice_totals(old.invoice_id);
  end if;

  perform private.recalc_invoice_totals(new.invoice_id);
  return null;
end;
$$;

revoke all on function private.invoice_lines_after() from public, anon, authenticated;

create trigger invoice_lines_after_write
  after insert or update or delete on public.invoice_lines
  for each row execute function private.invoice_lines_after();

-- An invoice's discount or rate can change without touching a line; recompute on update.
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
  end if;

  return null;
end;
$$;

revoke all on function private.invoices_after_update() from public, anon, authenticated;

create trigger invoices_after_update
  after update of discount_minor, vat_rate_bp on public.invoices
  for each row execute function private.invoices_after_update();
