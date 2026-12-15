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

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.quotations $$, '42501', null,
                 'anon cannot read quotations');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select buyer_name from public.quotations order by buyer_name $$, array['عميل أ'],
                  'tenant A owner reads only tenant A quotations');

-- 3. Reading tenant B by id returns nothing.
select is_empty($$ select 1 from public.quotations where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' $$,
                'tenant A owner cannot read a tenant B quotation by id');

-- 4. Writing into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.quotations (tenant_id, buyer_name)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$,
                 '42501', null, 'tenant A owner cannot insert a quotation into tenant B');

-- 5. Updating tenant B's row changes nothing.
select is_empty($$ update public.quotations set buyer_name = 'changed'
                    where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' returning 1 $$,
                'tenant A owner cannot update a tenant B quotation');

-- 6. Deleting tenant B's row deletes nothing.
select is_empty($$ delete from public.quotations
                    where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' returning 1 $$,
                'tenant A owner cannot delete a tenant B quotation');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 7. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.quotations $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
