begin;
select plan(15);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'sales-a@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'viewer-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'viewer', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'owner', 'active');

insert into public.companies (id, tenant_id, name, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة التطوير أ', '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة التطوير ب', '44444444-4444-4444-4444-444444444444');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

insert into public.projects (id, name, developer_company_id, commission_rate_bp, broker_notes, created_by)
values (
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
  'كمبوند أ',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1',
  300,
  'المطور بيستلم الشيكات كل خميس. ممنوع نعد بالقسط الثامن.',
  '11111111-1111-1111-1111-111111111111'
);

select is(
  (select commission_rate_bp from public.projects where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  300,
  'the project carries its own broker rate'
);

select throws_ok(
  $$ update public.projects set developer_company_id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' $$,
  '42501', null,
  'a project cannot name another tenant''s developer company'
);

insert into public.project_unit_types (project_id, name, unit_type, bedrooms, area_from_sqm, area_to_sqm, price_from_minor, price_per_sqm_minor)
values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'غرفتين', 'residential', 2, 110, 130, 340000000, 2800000);

select is(
  (select count(*)::int from public.project_unit_types),
  1,
  'the price list row is readable in its own tenant'
);

select throws_ok(
  $$ insert into public.project_unit_types (project_id, name) values ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'smuggled') $$,
  '23503', null,
  'a price list row cannot point at another tenant''s project'
);

insert into public.project_payment_plans (project_id, name, down_payment_bp, years, installments_per_year)
values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '10% مقدم و7 سنوات', 1000, 7, 4);

select is(
  (select down_payment_bp from public.project_payment_plans where project_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  1000,
  'a payment plan keeps its down payment in basis points'
);

select throws_ok(
  $$ insert into public.project_payment_plans (project_id, name, down_payment_bp) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'مستحيل', 12000) $$,
  '23514', null,
  'a down payment above 100% is refused'
);

select throws_ok(
  $$ insert into public.project_materials (project_id, title, url) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'بروشور', 'javascript:alert(1)') $$,
  '23514', null,
  'material must be a real link'
);

insert into public.project_materials (project_id, title, kind, url)
values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'بروشور المشروع', 'brochure', 'https://example.com/brochure.pdf');

select is(
  (select count(*)::int from public.project_materials),
  1,
  'the material list is readable in its own tenant'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select is(
  (select count(*)::int from public.project_unit_types),
  1,
  'a viewer reads the price list'
);
select throws_ok(
  $$ insert into public.project_unit_types (project_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'مسموح') $$,
  '42501', null,
  'a viewer cannot change the price list'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select lives_ok(
  $$ insert into public.project_unit_types (project_id, name, unit_type, price_from_minor) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ثلاث غرف', 'residential', 480000000) $$,
  'an agent adds a price list row'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

select is(
  (select count(*)::int from public.project_unit_types),
  0,
  'another tenant reads no price list'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok(
  $$ delete from public.projects where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' $$,
  'the owner deletes the project'
);
select is(
  (select count(*)::int from public.project_unit_types) + (select count(*)::int from public.project_payment_plans) + (select count(*)::int from public.project_materials),
  0,
  'deleting a project takes its price list, plans and material with it'
);

reset role;
set local role anon;
select throws_ok(
  $$ select 1 from public.project_unit_types $$,
  '42501', null,
  'anon cannot read the project library'
);

select * from finish();
rollback;
