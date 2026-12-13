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

insert into public.leads (id, tenant_id, name, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد أ', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ليد ب', '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.leads $$, '42501', null,
                 'anon cannot read leads');
reset role;

-- Tenant A owner.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select name from public.leads order by name $$, array['ليد أ'],
                  'tenant A owner reads only tenant A leads');

-- 3. Reading tenant B by id returns nothing.
select is_empty($$ select 1 from public.leads where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' $$,
                'tenant A owner cannot read a tenant B lead by id');

-- 4. Writing into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.leads (tenant_id, name)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$,
                 '42501', null, 'tenant A owner cannot insert a lead into tenant B');

-- 5. Updating tenant B's row changes nothing.
select is_empty($$ update public.leads set name = 'changed'
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot update a tenant B lead');

-- 6. Deleting tenant B's row deletes nothing.
select is_empty($$ delete from public.leads
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot delete a tenant B lead');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 7. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.leads $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
