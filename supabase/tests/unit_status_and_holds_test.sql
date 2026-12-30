-- Unit status vocabulary, hold ownership, and double-sale prevention.
begin;
select plan(9);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com');
insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a');
insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active');
insert into public.pipeline_stages (id, tenant_id, name, position, is_won, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مفتوحة', 10, false, '11111111-1111-1111-1111-111111111111'),
  ('e9e9e9e9-e9e9-e9e9-e9e9-e9e9e9e9e9e9', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مقفولة', 90, true, '11111111-1111-1111-1111-111111111111');
insert into public.projects (id, tenant_id, name, developer, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'مشروع أ', 'مطور أ', '11111111-1111-1111-1111-111111111111');
insert into public.units (id, tenant_id, project_id, code, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'A-101', '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'A-102', '11111111-1111-1111-1111-111111111111');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select throws_ok(
  $$ select public.create_unit_hold('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 48) $$,
  '22023', null, 'a hold without a customer is refused');

select lives_ok(
  $$ select public.create_unit_hold('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 48,
       null, null, 'عميل أ', '+201000000001') $$,
  'a hold with a named customer succeeds');
select is(
  (select status from public.units where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'reserved', 'holding marks the unit reserved in English');

select throws_ok(
  $$ select public.create_unit_hold('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 48,
       null, null, 'عميل ب', '+201000000002') $$,
  '23505', null, 'a reserved unit cannot be held again');

-- An open deal on the unit, edited, must not release the hold.
insert into public.deals (id, tenant_id, title, stage_id, unit_id, amount_minor, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'صفقة مفتوحة', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1',
   'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 100000, '11111111-1111-1111-1111-111111111111');
update public.deals set title = 'صفقة مفتوحة معدلة'
 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';
select is(
  (select status from public.unit_holds
    where unit_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'active', 'editing an open deal does not release the hold');

-- Winning the deal contracts the unit and converts the unlinked hold.
update public.deals set stage_id = 'e9e9e9e9-e9e9-e9e9-e9e9-e9e9e9e9e9e9'
 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';
select is(
  (select status from public.units where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'contracted', 'winning contracts the unit');
select is(
  (select status from public.unit_holds
    where unit_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'converted', 'winning converts the hold');

-- A second won deal on the same unit is a double sale and is refused.
select throws_ok(
  $$ insert into public.deals (tenant_id, title, stage_id, unit_id, amount_minor, created_by)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'بيع مزدوج',
             'e9e9e9e9-e9e9-e9e9-e9e9-e9e9e9e9e9e9',
             'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 100000,
             '11111111-1111-1111-1111-111111111111') $$,
  '23505', null, 'a second won deal on the same unit is refused');

-- Reopening the won deal frees the unit again.
update public.deals set stage_id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1'
 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';
select is(
  (select status from public.units where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'available', 'reopening a won deal frees the unit');

reset role;
select * from finish();
rollback;
