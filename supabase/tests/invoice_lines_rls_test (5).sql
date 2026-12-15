begin;
select plan(7);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.invoices (id, tenant_id, buyer_name, issue_date, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-15', '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'عميل ب', '2026-12-15', '22222222-2222-2222-2222-222222222222');

insert into public.invoice_lines (id, tenant_id, invoice_id, description, quantity_milli, unit_price_minor, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'بند أ', 1000, 5000, '11111111-1111-1111-1111-111111111111'),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'بند ب', 1000, 7000, '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.invoice_lines $$, '42501', null,
                 'anon cannot read invoice lines');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A lines only.
select results_eq($$ select description from public.invoice_lines order by description $$, array['بند أ'],
                  'tenant A owner reads only tenant A invoice lines');

-- 3. Reading tenant B's line by id returns nothing.
select is_empty($$ select 1 from public.invoice_lines where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' $$,
                'tenant A owner cannot read a tenant B line by id');

-- 4. Writing a line into tenant B's invoice is refused by the policy.
select throws_ok($$ insert into public.invoice_lines (invoice_id, description, unit_price_minor)
                     values ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'smuggled', 100) $$,
                 '42501', null, 'tenant A owner cannot write a line into a tenant B invoice');

-- 5. Updating tenant B's line changes nothing.
select is_empty($$ update public.invoice_lines set description = 'changed'
                    where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' returning 1 $$,
                'tenant A owner cannot update a tenant B line');

-- 6. Deleting tenant B's line deletes nothing.
select is_empty($$ delete from public.invoice_lines
                    where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' returning 1 $$,
                'tenant A owner cannot delete a tenant B line');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 7. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.invoice_lines $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
