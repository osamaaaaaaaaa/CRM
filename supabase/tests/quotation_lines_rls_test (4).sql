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

insert into public.quotations (id, tenant_id, buyer_name, issue_date, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-15', '11111111-1111-1111-1111-111111111111'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'عميل ب', '2026-12-15', '22222222-2222-2222-2222-222222222222');

insert into public.quotation_lines
  (id, tenant_id, quotation_id, description, quantity_milli, unit_price_minor, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'بند أ', 1000, 5000, '11111111-1111-1111-1111-111111111111'),
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'بند ب', 1000, 7000, '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.quotation_lines $$, '42501', null,
                 'anon cannot read quotation lines');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A lines only.
select results_eq($$ select description from public.quotation_lines order by description $$, array['بند أ'],
                  'tenant A owner reads only tenant A quotation lines');

-- 3. Reading tenant B's line by id returns nothing.
select is_empty($$ select 1 from public.quotation_lines where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' $$,
                'tenant A owner cannot read a tenant B line by id');

-- 4. Writing a line into tenant B's quotation is refused by the policy.
select throws_ok($$ insert into public.quotation_lines (quotation_id, description, unit_price_minor)
                     values ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'smuggled', 100) $$,
                 '42501', null, 'tenant A owner cannot write a line into a tenant B quotation');

-- 5. Updating tenant B's line changes nothing.
select is_empty($$ update public.quotation_lines set description = 'changed'
                    where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' returning 1 $$,
                'tenant A owner cannot update a tenant B line');

-- 6. Deleting tenant B's line deletes nothing.
select is_empty($$ delete from public.quotation_lines
                    where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' returning 1 $$,
                'tenant A owner cannot delete a tenant B line');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 7. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.quotation_lines $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
