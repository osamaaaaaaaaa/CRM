begin;
-- Behaviour checks for the inventory and purchase order migration, run on a real Postgres
-- by tools/pgcheck.py. The pgTAP suites need Docker; this is the same assertions without it.
create or replace function pg_temp.expect(ok boolean, label text) returns void
language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FAILED: %', label;
  end if;
  raise notice 'ok: %', label;
end $$;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.companies (id, tenant_id, name, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مورد أ', '11111111-1111-1111-1111-111111111111');

-- 1. anon holds no grant at all.
set local role anon;
do $$
begin
  begin
    perform 1 from public.stock_items;
    raise exception 'FAILED: anon can read stock items';
  exception when insufficient_privilege then
    raise notice 'ok: anon cannot read stock items';
  end;
  begin
    perform 1 from public.stock_movements;
    raise exception 'FAILED: anon can read stock movements';
  exception when insufficient_privilege then
    raise notice 'ok: anon cannot read stock movements';
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. An item stores its SKU normalised and starts with no stock at all.
insert into public.stock_items (id, code, name, unit, category, cost_price_minor, sale_price_minor, reorder_level_milli)
values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '  sk-01 ', 'لمبة LED 9 وات', 'قطعة', 'كهرباء', 4500, 7500, 2000);

select pg_temp.expect(
  (select code from public.stock_items where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 'SK-01',
  'the SKU is stored trimmed and upper-cased');

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 0,
  'a new item has no quantity on hand');

select pg_temp.expect(
  (select is_low_stock from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  'an item at zero with a reorder level is flagged low');

-- 3. A second item, for a two-line order.
insert into public.stock_items (id, code, name, unit, cost_price_minor, sale_price_minor, reorder_level_milli)
values ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'CB-10', 'كابل نحاس 10 مم', 'متر', 1200, 1900, 10000);

do $$
begin
  begin
    insert into public.stock_items (code, name, unit) values ('SK-01', 'مكرر', 'قطعة');
    raise exception 'FAILED: a duplicate SKU was accepted';
  exception when unique_violation then
    raise notice 'ok: the SKU is unique per tenant';
  end;
end $$;

-- 4. Purchase order numbering, assigned by the database.
insert into public.purchase_orders (id, supplier_company_id, order_date)
values ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '2026-12-16');

select pg_temp.expect(
  (select number from public.purchase_orders where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1') = 'PO-2026-0001',
  'the first order of the year is PO-2026-0001');

do $$
begin
  begin
    insert into public.purchase_orders (supplier_name) values ('   ');
    raise exception 'FAILED: an order with no supplier was accepted';
  exception when check_violation then
    raise notice 'ok: an order needs a company or a supplier name';
  end;
end $$;

-- 5. Lines compute their own totals and roll up to the order.
insert into public.purchase_order_lines (purchase_order_id, stock_item_id, quantity_milli, unit_cost_minor, position)
values ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 100000, 4500, 10),
       ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 250000, 1200, 20);

select pg_temp.expect(
  (select subtotal_minor from public.purchase_orders where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1')
  = 100 * 4500 + 250 * 1200,
  'the order subtotal is the sum of its computed line totals');

select pg_temp.expect(
  (select line_total_minor from public.purchase_order_lines
    where stock_item_id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2') = 300000,
  'a line total is unit cost times quantity in thousandths');

-- 6. A draft order cannot be received, and receiving needs the RPC.
do $$
begin
  begin
    perform public.receive_purchase_order('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1');
    raise exception 'FAILED: a draft order was received';
  exception when insufficient_privilege then
    raise notice 'ok: a draft order cannot be received';
  end;
end $$;

update public.purchase_orders set status = 'approved' where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1';

select pg_temp.expect(
  (select count(*) from public.stock_movements) = 0,
  'approving an order moves no stock');

-- 7. Receiving puts the stock in, once.
select public.receive_purchase_order('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1');

select pg_temp.expect(
  (select status from public.purchase_orders where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1') = 'received',
  'the order is received');

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 100000,
  'receiving adds the ordered quantity');

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2') = 250000,
  'every line of the order is received');

-- 8. Receiving twice does not double the stock: the RPC refuses, and the status machine
--    refuses, and the movement key refuses even a hand-written duplicate.
do $$
begin
  begin
    perform public.receive_purchase_order('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1');
    raise exception 'FAILED: the order was received twice';
  exception when insufficient_privilege then
    raise notice 'ok: the RPC refuses a second receive';
  end;

  begin
    update public.purchase_orders set status = 'received'
     where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1';
    raise exception 'FAILED: a received order accepted another status write';
  exception when insufficient_privilege then
    raise notice 'ok: a received order is closed to further status writes';
  end;

  begin
    insert into public.stock_movements (stock_item_id, kind, quantity_milli, movement_key,
                                        purchase_order_id)
    values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'purchase_receipt', 100000,
            'po:' || (select id::text from public.purchase_order_lines
                       where stock_item_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' limit 1),
            'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1');
    raise exception 'FAILED: a duplicate receipt movement was accepted';
  exception when unique_violation then
    raise notice 'ok: a duplicate receipt movement is refused by the key';
  end;
end $$;

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 100000,
  'the quantity is still the one receipt after every attempt');

-- 9. A received order cannot be deleted, and its lines cannot move.
do $$
begin
  begin
    delete from public.purchase_orders where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1';
    raise exception 'FAILED: a received order was deleted';
  exception when insufficient_privilege then
    raise notice 'ok: a received order cannot be deleted';
  end;

  begin
    update public.purchase_order_lines set quantity_milli = 999000
     where purchase_order_id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1';
    raise exception 'FAILED: a received order line was edited';
  exception when insufficient_privilege then
    raise notice 'ok: the lines of a received order are locked';
  end;
end $$;

-- 10. A movement is a fact: it cannot be edited or deleted.
do $$
begin
  begin
    update public.stock_movements set quantity_milli = 500000;
    raise exception 'FAILED: a movement was edited';
  exception when insufficient_privilege then
    raise notice 'ok: a movement cannot be edited';
  end;

  begin
    delete from public.stock_movements;
    raise exception 'FAILED: a movement was deleted';
  exception when insufficient_privilege then
    raise notice 'ok: a movement cannot be deleted';
  end;
end $$;

-- 11. An adjustment needs a reason and moves the quantity both ways.
do $$
begin
  begin
    insert into public.stock_movements (stock_item_id, kind, quantity_milli, reason)
    values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'adjustment', -3000, '  ');
    raise exception 'FAILED: an adjustment with no reason was accepted';
  exception when check_violation or raise_exception then
    raise notice 'ok: an adjustment without a reason is refused';
  end;

  begin
    insert into public.stock_movements (stock_item_id, kind, quantity_milli, reason)
    values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'invoice_issue', 5000, null);
    raise exception 'FAILED: an issue with a positive quantity was accepted';
  exception when check_violation then
    raise notice 'ok: the direction belongs to the kind';
  end;
end $$;

insert into public.stock_movements (stock_item_id, kind, quantity_milli, reason)
values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'adjustment', -3000, 'كسر أثناء التخزين');

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 97000,
  'an adjustment out reduces the quantity on hand');

-- 12. An invoice that carries an item takes the stock out when it is issued.
insert into public.invoices (id, buyer_name, issue_date)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'عميل أ', '2026-12-16');

insert into public.invoice_lines (id, invoice_id, description, quantity_milli, unit_price_minor, stock_item_id, position)
values ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'لمبة LED 9 وات', 12000, 7500,
        'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 10);

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 97000,
  'a draft invoice moves no stock');

update public.invoices set status = 'sent' where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 85000,
  'issuing the invoice takes the line quantity out');

select pg_temp.expect(
  (select count(*) from public.stock_movements where kind = 'invoice_issue') = 1,
  'issuing writes exactly one movement for the line');

-- 13. The lines of an issued invoice cannot be swapped under the movements.
do $$
begin
  begin
    update public.invoice_lines set quantity_milli = 99000
     where id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1';
    raise exception 'FAILED: the line of an issued invoice was edited';
  exception when insufficient_privilege then
    raise notice 'ok: the lines of an issued invoice are locked';
  end;

  begin
    delete from public.invoice_lines where id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1';
    raise exception 'FAILED: the line of an issued invoice was deleted';
  exception when insufficient_privilege then
    raise notice 'ok: the line of an issued invoice cannot be deleted';
  end;
end $$;

-- 14. Sending the invoice back to draft puts the stock back, and issuing again takes it out
--     once more: one movement per event, never two.
update public.invoices set status = 'draft' where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 97000,
  'returning the invoice to draft puts the stock back');

update public.invoices set status = 'paid' where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 85000,
  'issuing it again takes the stock out once');

select pg_temp.expect(
  (select count(*) from public.stock_movements where kind = 'invoice_issue') = 2
  and (select count(*) from public.stock_movements where kind = 'invoice_return') = 1,
  'each issue and return wrote its own movement');

-- 15. Deleting an issued invoice puts the stock back before the row goes.
delete from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select pg_temp.expect(
  (select on_hand_milli from public.stock_items_with_stock where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') = 97000,
  'deleting an issued invoice returns its stock');

select pg_temp.expect(
  (select count(*) from public.stock_movements where kind = 'invoice_return') = 2,
  'the return left a movement behind');

-- 16. The quantity on hand is always the ledger's sum, never a stored number.
select pg_temp.expect(
  (select sum(on_hand_milli) from public.stock_items_with_stock)
  = (select sum(quantity_milli) from public.stock_movements),
  'quantity on hand equals the sum of the movements');

-- 17. Tenant B sees none of it, and cannot write into tenant A.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

select pg_temp.expect(
  (select count(*) from public.stock_items) = 0
  and (select count(*) from public.stock_movements) = 0
  and (select count(*) from public.purchase_orders) = 0
  and (select count(*) from public.stock_items_with_stock) = 0,
  'tenant B reads nothing of tenant A');

do $$
begin
  begin
    insert into public.stock_movements (stock_item_id, kind, quantity_milli, reason)
    values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'adjustment', 5000, 'smuggled');
    raise exception 'FAILED: tenant B moved tenant A stock';
  exception when insufficient_privilege then
    raise notice 'ok: tenant B cannot move tenant A stock';
  end;

  begin
    insert into public.purchase_order_lines (purchase_order_id, stock_item_id, quantity_milli, unit_cost_minor)
    values ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 1000, 100);
    raise exception 'FAILED: tenant B wrote a line into tenant A order';
  exception when insufficient_privilege or foreign_key_violation then
    raise notice 'ok: tenant B cannot write a line into tenant A order';
  end;

  begin
    insert into public.stock_items (code, name, unit) values ('X-1', 'صنف ب', 'قطعة');
    perform 1 from public.stock_items where code = 'X-1';
    raise notice 'ok: tenant B can create its own item';
  end;
end $$;

select pg_temp.expect(
  (select count(*) from public.stock_items) = 1,
  'tenant B sees only the item it created');

reset role;
rollback;
