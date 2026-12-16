-- Inventory (الأصناف), stock movements (حركة المخزون) and purchase orders (أوامر الشراء).
--
-- Money is integer piastres in every *_minor column (bigint), never numeric and never a
-- float. Quantity is integer thousandths (quantity_milli): 1.5 units is 1500, the same
-- convention invoice_lines already uses, so a fractional quantity never becomes a float.
-- line_total = round_half_up(unit_price_minor * quantity_milli / 1000), where
-- round_half_up(a, b) is (a + b / 2) / b in bigint integer division.
--
-- Stock is a ledger, never a number somebody can edit:
--
--   * public.stock_movements is append-only. Each row is one signed quantity in or out,
--     with the document it came from. Update and delete are refused by a trigger, and
--     authenticated holds insert and select only.
--   * Quantity on hand is derived: public.stock_items_with_stock sums the ledger. There is
--     no quantity column on stock_items, so no cached figure can drift away from the
--     movements that produced it.
--   * Every movement that comes from a document carries a movement_key that is unique per
--     tenant: 'po:<line id>' for a purchase receipt, 'inv:<line id>:issue:<n>' and
--     'inv:<line id>:return:<n>' for an invoice. A receive that runs twice, or a second
--     issue of the same invoice line, cannot write a second movement: the unique index
--     refuses the insert instead of silently doubling the stock.
--   * The direction is part of the kind, not of the caller's arithmetic: a purchase
--     receipt is always positive, an invoice issue always negative, an invoice return
--     always positive. A check constraint holds that.
--   * A manual adjustment is the only row a human writes by hand, and it needs a reason.
--
-- Purchase order numbers are assigned by the database, one series per tenant per Cairo
-- year: PO-2026-0001, PO-2026-0002, ... A per-tenant advisory lock serialises concurrent
-- inserts and two unique constraints make a duplicate impossible.

-- 1. الأصناف ----------------------------------------------------------------

create table public.stock_items (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null default private.current_tenant_id()
                        references public.tenants(id) on delete cascade,
  code                text not null check (char_length(btrim(code)) between 1 and 40),
  name                text not null check (char_length(btrim(name)) between 1 and 200),
  unit                text not null check (char_length(btrim(unit)) between 1 and 20),
  category            text check (category is null or char_length(btrim(category)) <= 80),
  cost_price_minor    bigint not null default 0 check (cost_price_minor >= 0),
  sale_price_minor    bigint not null default 0 check (sale_price_minor >= 0),
  reorder_level_milli bigint not null default 0 check (reorder_level_milli >= 0),
  is_active           boolean not null default true,
  notes               text,
  created_by          uuid not null default auth.uid() references auth.users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (tenant_id, code),
  unique (id, tenant_id)
);

create index stock_items_tenant_idx   on public.stock_items (tenant_id, name);
create index stock_items_category_idx on public.stock_items (tenant_id, category);

alter table public.stock_items enable row level security;
revoke all on table public.stock_items from anon, authenticated;
grant select, insert, update, delete on table public.stock_items to authenticated;

create policy stock_items_select on public.stock_items
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy stock_items_insert on public.stock_items
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy stock_items_update on public.stock_items
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy stock_items_delete on public.stock_items
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger stock_items_tenant_immutable before update of tenant_id on public.stock_items
  for each row execute function private.reject_tenant_change();
create trigger stock_items_touch before update on public.stock_items
  for each row execute function private.touch_updated_at();

-- The code is the SKU a customer quotes on the phone, so 'sk-01' and 'SK-01' are one item.
create or replace function private.stock_items_normalize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.code := upper(btrim(new.code));
  new.name := btrim(new.name);
  new.unit := btrim(new.unit);
  new.category := nullif(btrim(coalesce(new.category, '')), '');
  return new;
end;
$$;

revoke all on function private.stock_items_normalize() from public, anon, authenticated;

create trigger stock_items_normalize before insert or update on public.stock_items
  for each row execute function private.stock_items_normalize();

-- 2. أوامر الشراء -----------------------------------------------------------

create table public.purchase_orders (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null default private.current_tenant_id()
                        references public.tenants(id) on delete cascade,
  number              text not null,
  serial_year         integer not null check (serial_year between 2000 and 2100),
  serial_no           integer not null check (serial_no >= 1),
  status              text not null default 'draft'
                        check (status in ('draft', 'approved', 'received', 'cancelled')),
  order_date          date not null default (now() at time zone 'Africa/Cairo')::date,
  expected_date       date,
  supplier_company_id uuid references public.companies(id) on delete set null,
  supplier_name       text not null default '' check (char_length(supplier_name) <= 200),
  notes               text,
  subtotal_minor      bigint not null default 0 check (subtotal_minor >= 0),
  status_changed_at   timestamptz not null default now(),
  received_at         timestamptz,
  received_by         uuid references auth.users(id),
  created_by          uuid not null default auth.uid() references auth.users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (tenant_id, serial_year, serial_no),
  unique (tenant_id, number),
  unique (id, tenant_id),
  check (supplier_company_id is not null or char_length(btrim(supplier_name)) > 0),
  check (expected_date is null or expected_date >= order_date),
  check ((status = 'received') = (received_at is not null))
);

create index purchase_orders_tenant_created_idx on public.purchase_orders (tenant_id, created_at desc);
create index purchase_orders_tenant_status_idx  on public.purchase_orders (tenant_id, status);
create index purchase_orders_supplier_idx       on public.purchase_orders (supplier_company_id);

alter table public.purchase_orders enable row level security;
revoke all on table public.purchase_orders from anon, authenticated;
grant select, insert, update, delete on table public.purchase_orders to authenticated;

create policy purchase_orders_select on public.purchase_orders
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy purchase_orders_insert on public.purchase_orders
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy purchase_orders_update on public.purchase_orders
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy purchase_orders_delete on public.purchase_orders
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger purchase_orders_tenant_immutable before update of tenant_id on public.purchase_orders
  for each row execute function private.reject_tenant_change();
create trigger purchase_orders_touch before update on public.purchase_orders
  for each row execute function private.touch_updated_at();

create or replace function private.assign_purchase_order_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer;
begin
  v_year := extract(year from new.order_date)::integer;

  -- Serialise numbering per tenant and year so two tabs cannot take the same serial.
  perform pg_advisory_xact_lock(
    hashtextextended('purchase_order:' || new.tenant_id::text || ':' || v_year::text, 0)
  );

  select coalesce(max(po.serial_no), 0) + 1
    into new.serial_no
  from public.purchase_orders po
  where po.tenant_id = new.tenant_id
    and po.serial_year = v_year;

  new.serial_year := v_year;
  new.number := 'PO-' || v_year::text || '-' || lpad(new.serial_no::text, 4, '0');
  return new;
end;
$$;

revoke all on function private.assign_purchase_order_number() from public, anon, authenticated;

create trigger purchase_orders_assign_number before insert on public.purchase_orders
  for each row execute function private.assign_purchase_order_number();

create or replace function private.reject_purchase_order_renumber()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.number is distinct from old.number
     or new.serial_year is distinct from old.serial_year
     or new.serial_no is distinct from old.serial_no then
    raise exception 'purchase_order_number_is_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger purchase_orders_number_immutable
  before update of number, serial_year, serial_no on public.purchase_orders
  for each row execute function private.reject_purchase_order_renumber();

-- The status is a one-way machine: draft -> approved -> received, and either of the first
-- two can be cancelled. A received or cancelled order is closed and cannot be edited.
create or replace function private.purchase_order_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('received', 'cancelled') then
    raise exception 'purchase_order_is_closed' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if not ((old.status = 'draft' and new.status in ('approved', 'cancelled'))
            or (old.status = 'approved' and new.status in ('received', 'cancelled'))) then
      raise exception 'purchase_order_status_transition' using errcode = '42501';
    end if;

    new.status_changed_at := now();

    if new.status = 'received' then
      new.received_at := now();
      new.received_by := auth.uid();
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.purchase_order_guard() from public, anon, authenticated;

create trigger purchase_orders_guard before update on public.purchase_orders
  for each row execute function private.purchase_order_guard();

-- A received order is the paper behind stock that is already in the ledger. Deleting it
-- would leave the movements without their document, so it stays.
create or replace function private.reject_received_purchase_order_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'received' then
    raise exception 'purchase_order_received_is_immutable' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger purchase_orders_received_immutable before delete on public.purchase_orders
  for each row execute function private.reject_received_purchase_order_delete();

create table public.purchase_order_lines (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null default private.current_tenant_id()
                      references public.tenants(id) on delete cascade,
  purchase_order_id uuid not null,
  position          integer not null default 10,
  stock_item_id     uuid not null,
  description       text not null default '' check (char_length(description) <= 300),
  quantity_milli    bigint not null check (quantity_milli > 0),
  unit_cost_minor   bigint not null check (unit_cost_minor >= 0),
  line_total_minor  bigint not null default 0 check (line_total_minor >= 0),
  created_by        uuid not null default auth.uid() references auth.users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, tenant_id),
  foreign key (purchase_order_id, tenant_id)
    references public.purchase_orders (id, tenant_id) on delete cascade,
  foreign key (stock_item_id, tenant_id)
    references public.stock_items (id, tenant_id)
);

create index purchase_order_lines_order_idx on public.purchase_order_lines (purchase_order_id, position);
create index purchase_order_lines_item_idx  on public.purchase_order_lines (stock_item_id);

alter table public.purchase_order_lines enable row level security;
revoke all on table public.purchase_order_lines from anon, authenticated;
grant select, insert, update, delete on table public.purchase_order_lines to authenticated;

create policy purchase_order_lines_select on public.purchase_order_lines
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy purchase_order_lines_insert on public.purchase_order_lines
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy purchase_order_lines_update on public.purchase_order_lines
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy purchase_order_lines_delete on public.purchase_order_lines
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger purchase_order_lines_tenant_immutable
  before update of tenant_id on public.purchase_order_lines
  for each row execute function private.reject_tenant_change();
create trigger purchase_order_lines_touch before update on public.purchase_order_lines
  for each row execute function private.touch_updated_at();

-- Lines belong to their order's tenant, their total is computed here, and they stop
-- moving the moment the order leaves draft: what was approved is what gets received.
create or replace function private.purchase_order_lines_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid;
  v_tenant uuid;
  v_status text;
begin
  if tg_op = 'DELETE' then
    v_order := old.purchase_order_id;
  else
    v_order := new.purchase_order_id;
  end if;

  select po.tenant_id, po.status into v_tenant, v_status
  from public.purchase_orders po
  where po.id = v_order;

  if v_tenant is null then
    raise exception 'purchase_order_not_found' using errcode = '23503';
  end if;

  if v_status <> 'draft' then
    raise exception 'purchase_order_lines_locked' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  new.tenant_id := v_tenant;
  new.line_total_minor := (new.unit_cost_minor * new.quantity_milli + 500) / 1000;
  return new;
end;
$$;

revoke all on function private.purchase_order_lines_before() from public, anon, authenticated;

create trigger purchase_order_lines_before_write
  before insert or update or delete on public.purchase_order_lines
  for each row execute function private.purchase_order_lines_before();

create or replace function private.recalc_purchase_order_totals(p_purchase_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal bigint;
begin
  select coalesce(sum(l.line_total_minor), 0)
    into v_subtotal
  from public.purchase_order_lines l
  where l.purchase_order_id = p_purchase_order_id;

  update public.purchase_orders
     set subtotal_minor = v_subtotal
   where id = p_purchase_order_id
     and subtotal_minor <> v_subtotal;
end;
$$;

revoke all on function private.recalc_purchase_order_totals(uuid) from public, anon, authenticated;

create or replace function private.purchase_order_lines_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_purchase_order_totals(old.purchase_order_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.purchase_order_id is distinct from old.purchase_order_id then
    perform private.recalc_purchase_order_totals(old.purchase_order_id);
  end if;

  perform private.recalc_purchase_order_totals(new.purchase_order_id);
  return null;
end;
$$;

revoke all on function private.purchase_order_lines_after() from public, anon, authenticated;

create trigger purchase_order_lines_after_write
  after insert or update or delete on public.purchase_order_lines
  for each row execute function private.purchase_order_lines_after();

-- 3. حركة المخزون -----------------------------------------------------------

-- The invoice line that takes stock out. Optional: a service line has no item.
alter table public.invoice_lines
  add column stock_item_id uuid;

alter table public.invoice_lines
  add constraint invoice_lines_stock_item_same_tenant
  foreign key (stock_item_id, tenant_id)
  references public.stock_items (id, tenant_id);

create index invoice_lines_stock_item_idx on public.invoice_lines (stock_item_id);

create table public.stock_movements (
  id                     uuid primary key default gen_random_uuid(),
  tenant_id              uuid not null default private.current_tenant_id()
                           references public.tenants(id) on delete cascade,
  stock_item_id          uuid not null,
  kind                   text not null
                           check (kind in ('purchase_receipt', 'invoice_issue',
                                           'invoice_return', 'adjustment')),
  quantity_milli         bigint not null check (quantity_milli <> 0),
  unit_cost_minor        bigint check (unit_cost_minor >= 0),
  reason                 text check (reason is null or char_length(reason) <= 300),
  movement_key           text check (movement_key is null
                                     or char_length(movement_key) between 1 and 120),
  purchase_order_id      uuid references public.purchase_orders(id) on delete set null,
  purchase_order_line_id uuid references public.purchase_order_lines(id) on delete set null,
  invoice_id             uuid references public.invoices(id) on delete set null,
  invoice_line_id        uuid references public.invoice_lines(id) on delete set null,
  occurred_at            timestamptz not null default now(),
  created_by             uuid not null default auth.uid() references auth.users(id),
  created_at             timestamptz not null default now(),
  foreign key (stock_item_id, tenant_id)
    references public.stock_items (id, tenant_id),
  -- The direction belongs to the kind, so no caller can flip a receipt into an issue.
  check ((kind = 'purchase_receipt' and quantity_milli > 0)
         or (kind = 'invoice_issue' and quantity_milli < 0)
         or (kind = 'invoice_return' and quantity_milli > 0)
         or (kind = 'adjustment' and quantity_milli <> 0)),
  -- An adjustment is a decision, so it carries its reason. Nothing else does.
  check (kind <> 'adjustment' or char_length(btrim(coalesce(reason, ''))) >= 3)
);

create index stock_movements_item_idx   on public.stock_movements (stock_item_id, occurred_at desc);
create index stock_movements_tenant_idx on public.stock_movements (tenant_id, occurred_at desc);
create index stock_movements_invoice_idx on public.stock_movements (invoice_id);
create index stock_movements_order_idx  on public.stock_movements (purchase_order_id);

-- One movement per document event, per tenant. This is what makes a second receive of the
-- same order line, or a second issue of the same invoice line, impossible rather than
-- merely unlikely.
create unique index stock_movements_key_idx
  on public.stock_movements (tenant_id, movement_key)
  where movement_key is not null;

alter table public.stock_movements enable row level security;
revoke all on table public.stock_movements from anon, authenticated;
grant select, insert on table public.stock_movements to authenticated;

create policy stock_movements_select on public.stock_movements
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy stock_movements_insert on public.stock_movements
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create trigger stock_movements_tenant_immutable before update of tenant_id on public.stock_movements
  for each row execute function private.reject_tenant_change();

-- A movement is a fact about the past. Rewriting one would change the quantity on hand
-- without a movement to explain it, so update is refused outright and delete only when the
-- item itself is gone (the cascade of a deleted tenant).
create or replace function private.reject_stock_movement_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- The one update the database itself makes: a document was deleted and the foreign
    -- key cleared the link on its movements. Every measured fact has to stay identical,
    -- otherwise the row is a rewrite of history and is refused.
    if new.stock_item_id = old.stock_item_id
       and new.tenant_id = old.tenant_id
       and new.kind = old.kind
       and new.quantity_milli = old.quantity_milli
       and new.unit_cost_minor is not distinct from old.unit_cost_minor
       and new.reason is not distinct from old.reason
       and new.movement_key is not distinct from old.movement_key
       and new.occurred_at = old.occurred_at
       and new.created_by = old.created_by
       and (new.purchase_order_id is null or new.purchase_order_id = old.purchase_order_id)
       and (new.purchase_order_line_id is null
            or new.purchase_order_line_id = old.purchase_order_line_id)
       and (new.invoice_id is null or new.invoice_id = old.invoice_id)
       and (new.invoice_line_id is null or new.invoice_line_id = old.invoice_line_id) then
      return new;
    end if;

    raise exception 'stock_movement_is_immutable' using errcode = '42501';
  end if;

  if exists (select 1 from public.stock_items i where i.id = old.stock_item_id) then
    raise exception 'stock_movement_is_immutable' using errcode = '42501';
  end if;

  return old;
end;
$$;

create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function private.reject_stock_movement_change();

-- A movement belongs to its item's tenant, whatever the client sent, and an adjustment
-- without a reason is refused here as well as by the check constraint.
create or replace function private.stock_movements_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  select i.tenant_id into v_tenant
  from public.stock_items i
  where i.id = new.stock_item_id;

  if v_tenant is null then
    raise exception 'stock_item_not_found' using errcode = '23503';
  end if;

  new.tenant_id := v_tenant;

  if new.kind = 'adjustment' and char_length(btrim(coalesce(new.reason, ''))) < 3 then
    raise exception 'stock_adjustment_needs_reason' using errcode = '23514';
  end if;

  -- A document movement names its document. Checked here rather than with a check
  -- constraint, because deleting the document later clears the link and must not be
  -- blocked by the row it leaves behind.
  if new.kind = 'purchase_receipt' and new.purchase_order_id is null then
    raise exception 'stock_receipt_needs_order' using errcode = '23514';
  end if;

  if new.kind in ('invoice_issue', 'invoice_return') and new.invoice_id is null then
    raise exception 'stock_movement_needs_invoice' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.stock_movements_before() from public, anon, authenticated;

create trigger stock_movements_before_write before insert on public.stock_movements
  for each row execute function private.stock_movements_before();

-- Quantity on hand, derived on every read from the ledger. security_invoker keeps the
-- caller's RLS on the two base tables.
create view public.stock_items_with_stock
with (security_invoker = true) as
select
  i.id,
  i.tenant_id,
  i.code,
  i.name,
  i.unit,
  i.category,
  i.cost_price_minor,
  i.sale_price_minor,
  i.reorder_level_milli,
  i.is_active,
  i.notes,
  i.created_at,
  i.updated_at,
  coalesce(s.on_hand_milli, 0) as on_hand_milli,
  coalesce(s.on_hand_milli, 0) <= i.reorder_level_milli as is_low_stock
from public.stock_items i
left join lateral (
  select sum(m.quantity_milli) as on_hand_milli
  from public.stock_movements m
  where m.stock_item_id = i.id
) s on true;

revoke all on public.stock_items_with_stock from anon, authenticated;
grant select on public.stock_items_with_stock to authenticated;

-- 4. Receiving an order puts its stock in -----------------------------------

-- The receipt is a consequence of the status change, not a second thing the client has to
-- remember: whether the order is received through this function or by a plain update, the
-- movements are written once, keyed by the order line.
create or replace function private.receive_purchase_order_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
begin
  if new.status <> 'received' or old.status = 'received' then
    return null;
  end if;

  for v_line in
    select l.id, l.stock_item_id, l.quantity_milli, l.unit_cost_minor
    from public.purchase_order_lines l
    where l.purchase_order_id = new.id
    order by l.position, l.id
  loop
    insert into public.stock_movements (
      tenant_id, stock_item_id, kind, quantity_milli, unit_cost_minor, movement_key,
      purchase_order_id, purchase_order_line_id, created_by
    ) values (
      new.tenant_id, v_line.stock_item_id, 'purchase_receipt', v_line.quantity_milli,
      v_line.unit_cost_minor, 'po:' || v_line.id::text,
      new.id, v_line.id, auth.uid()
    );
  end loop;

  return null;
end;
$$;

revoke all on function private.receive_purchase_order_stock() from public, anon, authenticated;

create trigger purchase_orders_receive_stock
  after update of status on public.purchase_orders
  for each row execute function private.receive_purchase_order_stock();

create or replace function public.receive_purchase_order(p_purchase_order_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.purchase_orders;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Lock the row: two people pressing receive at once take turns, and the second one sees
  -- status = 'received' instead of writing a second receipt.
  select * into v_order
  from public.purchase_orders po
  where po.id = p_purchase_order_id
    and po.tenant_id = private.active_tenant_id()
  for update;

  if v_order.id is null then
    raise exception 'purchase_order_not_found' using errcode = '42501';
  end if;

  if v_order.status = 'received' then
    raise exception 'purchase_order_already_received' using errcode = '42501';
  end if;

  if v_order.status <> 'approved' then
    raise exception 'purchase_order_not_approved' using errcode = '42501';
  end if;

  update public.purchase_orders
     set status = 'received'
   where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.receive_purchase_order(uuid) from public, anon;
grant execute on function public.receive_purchase_order(uuid) to authenticated;

-- 5. An invoice takes the stock out ----------------------------------------

-- Issuing an invoice (draft -> sent or paid) takes every item line out of stock; sending
-- it back to draft puts it back. A line with no item is a service and moves nothing.
create or replace function private.invoice_apply_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
  v_issued integer;
  v_returned integer;
begin
  if new.status = old.status then
    return null;
  end if;

  if old.status = 'draft' and new.status in ('sent', 'paid') then
    for v_line in
      select l.id, l.stock_item_id, l.quantity_milli
      from public.invoice_lines l
      where l.invoice_id = new.id
        and l.stock_item_id is not null
      order by l.position, l.id
    loop
      select count(*) into v_issued
      from public.stock_movements m
      where m.invoice_line_id = v_line.id
        and m.kind = 'invoice_issue';

      insert into public.stock_movements (
        tenant_id, stock_item_id, kind, quantity_milli, movement_key,
        invoice_id, invoice_line_id, created_by
      ) values (
        new.tenant_id, v_line.stock_item_id, 'invoice_issue', -v_line.quantity_milli,
        'inv:' || v_line.id::text || ':issue:' || (v_issued + 1)::text,
        new.id, v_line.id, auth.uid()
      );
    end loop;

    return null;
  end if;

  if old.status in ('sent', 'paid') and new.status = 'draft' then
    for v_line in
      select l.id, l.stock_item_id, l.quantity_milli
      from public.invoice_lines l
      where l.invoice_id = new.id
        and l.stock_item_id is not null
      order by l.position, l.id
    loop
      select count(*) filter (where m.kind = 'invoice_issue'),
             count(*) filter (where m.kind = 'invoice_return')
        into v_issued, v_returned
      from public.stock_movements m
      where m.invoice_line_id = v_line.id;

      if v_issued > v_returned then
        insert into public.stock_movements (
          tenant_id, stock_item_id, kind, quantity_milli, movement_key,
          invoice_id, invoice_line_id, created_by
        ) values (
          new.tenant_id, v_line.stock_item_id, 'invoice_return', v_line.quantity_milli,
          'inv:' || v_line.id::text || ':return:' || (v_returned + 1)::text,
          new.id, v_line.id, auth.uid()
        );
      end if;
    end loop;
  end if;

  return null;
end;
$$;

revoke all on function private.invoice_apply_stock() from public, anon, authenticated;

create trigger invoices_apply_stock after update of status on public.invoices
  for each row execute function private.invoice_apply_stock();

-- Deleting an invoice that has taken stock puts it back first, so the ledger never loses
-- a deduction with no movement to explain it.
create or replace function private.invoice_release_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
  v_issued integer;
  v_returned integer;
begin
  for v_line in
    select l.id, l.stock_item_id, l.quantity_milli
    from public.invoice_lines l
    where l.invoice_id = old.id
      and l.stock_item_id is not null
    order by l.position, l.id
  loop
    select count(*) filter (where m.kind = 'invoice_issue'),
           count(*) filter (where m.kind = 'invoice_return')
      into v_issued, v_returned
    from public.stock_movements m
    where m.invoice_line_id = v_line.id;

    if v_issued > v_returned then
      insert into public.stock_movements (
        tenant_id, stock_item_id, kind, quantity_milli, movement_key,
        invoice_id, invoice_line_id, created_by
      ) values (
        old.tenant_id, v_line.stock_item_id, 'invoice_return', v_line.quantity_milli,
        'inv:' || v_line.id::text || ':return:' || (v_returned + 1)::text,
        old.id, v_line.id, auth.uid()
      );
    end if;
  end loop;

  return old;
end;
$$;

revoke all on function private.invoice_release_stock() from public, anon, authenticated;

create trigger invoices_release_stock before delete on public.invoices
  for each row execute function private.invoice_release_stock();

-- Once an invoice has taken stock, its lines are the record of what left the warehouse and
-- cannot be swapped underneath the movements.
create or replace function private.invoice_lines_lock_issued()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice uuid;
  v_status text;
begin
  if tg_op = 'DELETE' then
    v_invoice := old.invoice_id;
  else
    v_invoice := new.invoice_id;
  end if;

  select i.status into v_status
  from public.invoices i
  where i.id = v_invoice;

  if v_status in ('sent', 'paid') then
    raise exception 'invoice_lines_locked_when_issued' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function private.invoice_lines_lock_issued() from public, anon, authenticated;

create trigger invoice_lines_lock_issued
  before insert or update or delete on public.invoice_lines
  for each row execute function private.invoice_lines_lock_issued();
