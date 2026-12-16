begin;
select plan(12);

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
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مورد أ', '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مورد ب', '22222222-2222-2222-2222-222222222222');

insert into public.stock_items (id, tenant_id, code, name, unit, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SK-01', 'صنف أ', 'قطعة', '11111111-1111-1111-1111-111111111111'),
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'SK-02', 'صنف ب', 'قطعة', '22222222-2222-2222-2222-222222222222');

insert into public.stock_movements (id, tenant_id, stock_item_id, kind, quantity_milli, reason, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'adjustment', 5000, 'جرد افتتاحي', '11111111-1111-1111-1111-111111111111'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'adjustment', 7000, 'جرد افتتاحي', '22222222-2222-2222-2222-222222222222');

insert into public.purchase_orders (id, tenant_id, number, serial_year, serial_no, supplier_company_id, created_by) values
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'PO-2026-0001', 2026, 1, 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'PO-2026-0001', 2026, 1, 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.stock_items $$, '42501', null,
                 'anon cannot read stock items');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select code from public.stock_items order by code $$, array['SK-01'],
                  'tenant A owner reads only tenant A items');

-- 3. Reading tenant B's item by id returns nothing.
select is_empty($$ select 1 from public.stock_items where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' $$,
                'tenant A owner cannot read a tenant B item by id');

-- 4. Writing an item into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.stock_items (tenant_id, code, name, unit)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'X-1', 'صنف', 'قطعة') $$,
                 '42501', null, 'tenant A owner cannot insert an item into tenant B');

-- 5. Updating tenant B's item changes nothing.
select is_empty($$ update public.stock_items set name = 'changed'
                    where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' returning 1 $$,
                'tenant A owner cannot update a tenant B item');

-- 6. Deleting tenant B's item deletes nothing.
select is_empty($$ delete from public.stock_items
                    where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' returning 1 $$,
                'tenant A owner cannot delete a tenant B item');

-- 7. The ledger is tenant scoped and the derived quantity follows it.
select results_eq($$ select quantity_milli from public.stock_movements $$, array[5000::bigint],
                  'tenant A owner reads only tenant A movements');

select results_eq($$ select on_hand_milli from public.stock_items_with_stock $$,
                  array[5000::bigint], 'quantity on hand is the ledger sum for this tenant');

-- 8. A movement against another tenant's item is refused.
select throws_ok($$ insert into public.stock_movements (stock_item_id, kind, quantity_milli, reason)
                     values ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'adjustment', 1000, 'smuggled') $$,
                 '42501', null, 'tenant A owner cannot move tenant B stock');

-- 9. Purchase orders and their lines are tenant scoped.
select results_eq($$ select number from public.purchase_orders $$, array['PO-2026-0001'],
                  'tenant A owner reads only tenant A orders');

select throws_ok($$ insert into public.purchase_order_lines (purchase_order_id, stock_item_id, quantity_milli, unit_cost_minor)
                     values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 1000, 100) $$,
                 '42501', null, 'tenant A owner cannot write a line into a tenant B order');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 10. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.stock_items $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
