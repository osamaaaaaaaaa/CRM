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

insert into public.pipeline_stages (id, tenant_id, name, position, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مرحلة أ', 10, '11111111-1111-1111-1111-111111111111'),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مرحلة ب', 10, '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.pipeline_stages $$, '42501', null, 'anon cannot read pipeline_stages');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select name from public.pipeline_stages order by name $$, array['مرحلة أ'], 'tenant A owner reads only tenant A stages');
select is_empty($$ select 1 from public.pipeline_stages where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' $$, 'tenant A owner cannot read tenant B stage by id');
select throws_ok($$ insert into public.pipeline_stages (tenant_id, name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$, '42501', null, 'tenant A owner cannot insert stage into tenant B');
select is_empty($$ update public.pipeline_stages set name = 'changed' where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' returning 1 $$, 'tenant A owner cannot update tenant B stage');
select is_empty($$ delete from public.pipeline_stages where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' returning 1 $$, 'tenant A owner cannot delete tenant B stage');

reset role;
update public.memberships set status = 'removed' where user_id = '11111111-1111-1111-1111-111111111111' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.pipeline_stages $$, 'removed member reads nothing from pipeline_stages');

select * from finish();
rollback;
