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

insert into public.companies (id, tenant_id, name, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مؤسسة أ', '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مؤسسة ب', '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.companies $$, '42501', null, 'anon cannot read companies');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select name from public.companies order by name $$, array['مؤسسة أ'], 'tenant A owner reads only tenant A companies');
select is_empty($$ select 1 from public.companies where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' $$, 'tenant A owner cannot read tenant B company by id');
select throws_ok($$ insert into public.companies (tenant_id, name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$, '42501', null, 'tenant A owner cannot insert company into tenant B');
select is_empty($$ update public.companies set name = 'changed' where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$, 'tenant A owner cannot update tenant B company');
select is_empty($$ delete from public.companies where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$, 'tenant A owner cannot delete tenant B company');

reset role;
update public.memberships set status = 'removed' where user_id = '11111111-1111-1111-1111-111111111111' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.companies $$, 'removed member reads nothing from companies');

select * from finish();
rollback;
