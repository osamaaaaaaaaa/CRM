begin;
select plan(8);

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
  ('91919191-9191-9191-9191-919191919191', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد أ', '11111111-1111-1111-1111-111111111111'),
  ('92929292-9292-9292-9292-929292929292', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ليد ب', '22222222-2222-2222-2222-222222222222');

insert into public.match_criteria (id, tenant_id, lead_id, district, rooms, budget_from_minor, budget_to_minor, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '91919191-9191-9191-9191-919191919191', 'التجمع الخامس', 3, 400000000, 500000000, '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '92929292-9292-9292-9292-929292929292', 'المعادي', 2, null, null, '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.match_criteria $$, '42501', null, 'anon cannot read match_criteria');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select district from public.match_criteria $$, array['التجمع الخامس'], 'tenant A owner reads only tenant A criteria');
select is_empty($$ select 1 from public.match_criteria where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' $$, 'tenant A owner cannot read tenant B criteria by id');
select throws_ok($$ insert into public.match_criteria (tenant_id, lead_id, district) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '92929292-9292-9292-9292-929292929292', 'smuggled') $$, '42501', null, 'tenant A owner cannot insert criteria into tenant B');
select is_empty($$ update public.match_criteria set district = 'changed' where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$, 'tenant A owner cannot update tenant B criteria');
select is_empty($$ delete from public.match_criteria where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$, 'tenant A owner cannot delete tenant B criteria');
select throws_ok($$ insert into public.match_criteria (lead_id, district) values ('91919191-9191-9191-9191-919191919191', 'مكرر') $$, '23505', null, 'a record keeps one criteria row');
select throws_ok($$ insert into public.match_criteria (lead_id, deal_id, district) values ('91919191-9191-9191-9191-919191919191', '91919191-9191-9191-9191-919191919191', 'اتنين') $$, '23514', null, 'criteria hangs on exactly one record');

reset role;
select * from finish();
rollback;
