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

insert into public.activities (id, tenant_id, kind, subject, created_by) values
  ('91919191-9191-9191-9191-919191919191', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'call', 'مكالمة أ', '11111111-1111-1111-1111-111111111111'),
  ('92929292-9292-9292-9292-929292929292', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'call', 'مكالمة ب', '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.activities $$, '42501', null, 'anon cannot read activities');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select subject from public.activities order by subject $$, array['مكالمة أ'], 'tenant A owner reads only tenant A activities');
select is_empty($$ select 1 from public.activities where id = '92929292-9292-9292-9292-929292929292' $$, 'tenant A owner cannot read tenant B activity by id');
select throws_ok($$ insert into public.activities (tenant_id, kind, subject) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'call', 'smuggled') $$, '42501', null, 'tenant A owner cannot insert activity into tenant B');
select is_empty($$ update public.activities set subject = 'changed' where id = '92929292-9292-9292-9292-929292929292' returning 1 $$, 'tenant A owner cannot update tenant B activity');
select is_empty($$ delete from public.activities where id = '92929292-9292-9292-9292-929292929292' returning 1 $$, 'tenant A owner cannot delete tenant B activity');

reset role;
update public.memberships set status = 'removed' where user_id = '11111111-1111-1111-1111-111111111111' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.activities $$, 'removed member reads nothing from activities');

select * from finish();
rollback;
