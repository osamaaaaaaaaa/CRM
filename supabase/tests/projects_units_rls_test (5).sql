begin;
select plan(13);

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
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مرحلة ب', 10, '22222222-2222-2222-2222-222222222222');

insert into public.deals (id, tenant_id, title, stage_id, amount_minor, created_by) values
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'صفقة ب', 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 750000, '22222222-2222-2222-2222-222222222222');

insert into public.projects (id, tenant_id, name, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مشروع أ', '11111111-1111-1111-1111-111111111111'),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مشروع ب', '22222222-2222-2222-2222-222222222222');

insert into public.units (id, tenant_id, project_id, code, price_minor, created_by) values
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-101', 250000000, '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'B-101', 300000000, '22222222-2222-2222-2222-222222222222');

insert into public.unit_photos (tenant_id, unit_id, path, created_by) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/units/a1.png', '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/units/b1.png', '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.projects $$, '42501', null, 'anon cannot read projects');
select throws_ok($$ select 1 from public.units $$, '42501', null, 'anon cannot read units');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select name from public.projects order by name $$, array['مشروع أ'], 'tenant A owner reads only tenant A projects');
select is_empty($$ select 1 from public.projects where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1' $$, 'tenant A owner cannot read tenant B project by id');
select throws_ok($$ insert into public.projects (tenant_id, name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$, '42501', null, 'tenant A owner cannot insert project into tenant B');
select is_empty($$ update public.projects set name = 'changed' where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1' returning 1 $$, 'tenant A owner cannot update tenant B project');

select results_eq($$ select code from public.units order by code $$, array['A-101'], 'tenant A owner reads only tenant A units');
select is_empty($$ select 1 from public.units where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' $$, 'tenant A owner cannot read tenant B unit by id');
select throws_ok($$ insert into public.units (project_id, code) values ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'smuggled') $$, '23503', null, 'tenant A owner cannot put a unit inside tenant B project');
select throws_ok($$ insert into public.units (project_id, code, status) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-999', 'lost') $$, '23514', null, 'an unknown unit status is refused');
select throws_ok($$ update public.units set deal_id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2' $$, '42501', null, 'a unit cannot be linked to another tenant deal');
select throws_ok($$ insert into public.unit_photos (unit_id, path) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'smuggled.png') $$, '23503', null, 'tenant A owner cannot attach a photo to tenant B unit');

reset role;
update public.memberships set status = 'removed' where user_id = '11111111-1111-1111-1111-111111111111' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.units $$, 'removed member reads nothing from units');

select * from finish();
rollback;
