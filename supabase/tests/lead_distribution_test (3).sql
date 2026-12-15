begin;
select plan(16);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a1@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'sales-a2@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'viewer-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

-- created_at fixes the rotation order: owner A, then sales A1, then sales A2.
insert into public.memberships (tenant_id, user_id, role, status, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active', '2026-01-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active', '2026-01-02T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '55555555-5555-5555-5555-555555555555', 'sales', 'active', '2026-01-03T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'viewer', 'active', '2026-01-04T00:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active', '2026-01-01T00:00:00Z');

-- 1. With the switch off (no settings row at all) a new lead stays unowned.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

insert into public.leads (id, name) values ('10000000-0000-0000-0000-000000000001', 'ليد بدون توزيع');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000001'),
          null::uuid, 'distribution off leaves a new lead unowned');

-- 2. A viewer cannot switch it on.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';
select throws_ok($$ insert into public.lead_distribution (enabled) values (true) $$,
                 '42501', null, 'a viewer cannot switch distribution on');

-- 3. A sales member cannot switch it on either: the rotation is a manager decision.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select throws_ok($$ insert into public.lead_distribution (enabled) values (true) $$,
                 '42501', null, 'a sales member cannot switch distribution on');

-- 4. The owner can.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok($$ insert into public.lead_distribution (enabled) values (true) $$,
                'an owner can switch distribution on');

-- 5. The rotation hands the first lead to the first eligible member.
insert into public.leads (id, name) values ('10000000-0000-0000-0000-000000000002', 'ليد أول');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000002'),
          '11111111-1111-1111-1111-111111111111'::uuid,
          'the first lead goes to the first member in the rotation');

-- 6. Then to the second, then the third.
insert into public.leads (id, name) values ('10000000-0000-0000-0000-000000000003', 'ليد ثاني');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000003'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'the second lead goes to the second member');

insert into public.leads (id, name) values ('10000000-0000-0000-0000-000000000004', 'ليد ثالث');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000004'),
          '55555555-5555-5555-5555-555555555555'::uuid,
          'the third lead goes to the third member');

-- 7. The viewer is never in the rotation, so the fourth lead wraps to the first member.
insert into public.leads (id, name) values ('10000000-0000-0000-0000-000000000005', 'ليد رابع');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000005'),
          '11111111-1111-1111-1111-111111111111'::uuid,
          'the rotation wraps to the first member');

-- 8. The counter and the cursor agree with what happened.
select is((select assigned_count from public.lead_distribution), 4,
          'the rotation counted the four leads it handed out');

-- 9. A lead that arrives with an owner keeps it.
insert into public.leads (id, name, owner_id)
  values ('10000000-0000-0000-0000-000000000006', 'ليد بمسؤول',
          '33333333-3333-3333-3333-333333333333');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000006'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'a lead that already has an owner keeps it');

-- 10. The rotation order is the same list the settings screen shows.
select results_eq($$ select email from public.list_distribution_members() order by rotation_position $$,
                  array['owner-a@example.com', 'sales-a1@example.com', 'sales-a2@example.com'],
                  'the rotation list leaves the viewer out');

-- 11. The manual re-roll moves the lead to the next member and reports who.
select is(public.assign_lead_owner('10000000-0000-0000-0000-000000000002'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'a manual re-roll hands the lead to the next member');

select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000002'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'the lead row carries the new owner');

-- 12. A viewer cannot re-roll.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';
select throws_ok($$ select public.assign_lead_owner('10000000-0000-0000-0000-000000000002') $$,
                 '42501', null, 'a viewer cannot re-roll a lead');

-- 13. A lead in another tenant is not reachable.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select throws_ok($$ select public.assign_lead_owner('20000000-0000-0000-0000-000000000001') $$,
                 'P0002', null, 'a lead in another tenant cannot be re-rolled');

-- 14. Tenant B's rotation is its own: its lead goes to its own owner, not tenant A's.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
insert into public.lead_distribution (enabled) values (true);
insert into public.leads (id, name) values ('20000000-0000-0000-0000-000000000001', 'ليد ب');
select is((select owner_id from public.leads where id = '20000000-0000-0000-0000-000000000001'),
          '22222222-2222-2222-2222-222222222222'::uuid,
          'tenant B distributes to tenant B members');

reset role;
select * from finish();
rollback;
