-- RLS and role rules for public.sales_targets.
--
-- Run by `npm run db:test` (or tools/pgcheck.py here): every assertion is a claim the
-- product makes, so a broken policy fails the suite instead of shipping.
begin;
select plan(11);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'admin-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'admin', 'active');

insert into public.sales_targets (id, tenant_id, user_id, period_start, target_minor, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111', '2026-12-01', 5000000,
   '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   '22222222-2222-2222-2222-222222222222', '2026-12-01', 9000000,
   '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.sales_targets $$, '42501', null,
                 'anon cannot read sales targets');
reset role;

-- Tenant A owner.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select target_minor from public.sales_targets order by target_minor $$,
                  array[5000000::bigint],
                  'tenant A owner reads only tenant A targets');

-- 3. Reading tenant B by id returns nothing.
select is_empty($$ select 1 from public.sales_targets
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' $$,
                'tenant A owner cannot read a tenant B target by id');

-- 4. Writing into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.sales_targets (tenant_id, user_id, period_start, target_minor)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
                             '22222222-2222-2222-2222-222222222222', '2026-12-01', 100) $$,
                 '42501', null, 'tenant A owner cannot insert a target into tenant B');

-- 5. Updating tenant B's row changes nothing.
select is_empty($$ update public.sales_targets set target_minor = 1
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot update a tenant B target');

-- 6. Deleting tenant B's row deletes nothing.
select is_empty($$ delete from public.sales_targets
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot delete a tenant B target');

-- A salesperson, in the same tenant.
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

-- 7. A salesperson cannot set a target, even for themselves.
select throws_ok($$ insert into public.sales_targets (user_id, period_start, target_minor)
                     values ('33333333-3333-3333-3333-333333333333', '2026-12-01', 100) $$,
                 '42501', null, 'a sales member cannot set a sales target');

-- An admin, in the same tenant.
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"admin"}}';

-- 8. An admin sets a target through the column defaults (tenant and created_by from the JWT).
select lives_ok($$ insert into public.sales_targets (user_id, period_start, target_minor)
                    values ('33333333-3333-3333-3333-333333333333', '2026-12-01', 2500000) $$,
                'an admin sets a sales target');

-- 10. A target has to be dated the first day of its month.
select throws_ok($$ insert into public.sales_targets (user_id, period_start, target_minor)
                     values ('33333333-3333-3333-3333-333333333333', '2026-12-15', 100) $$,
                 '23514', null, 'a target must be dated the first day of its month');

-- The salesperson again: reading is the whole point of the table.
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

-- 9. A salesperson reads the tenant's targets, including their own.
select results_eq($$ select target_minor from public.sales_targets order by target_minor $$,
                  array[2500000::bigint, 5000000::bigint],
                  'a sales member reads the tenant targets');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 11. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.sales_targets $$,
                'a removed member reads no sales targets while the claim is still live');

select * from finish();
rollback;
