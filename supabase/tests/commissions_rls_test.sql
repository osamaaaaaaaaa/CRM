begin;
select plan(26);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'sales-a@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a2@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'owner-b@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'sales-other@example.com'),
  ('66666666-6666-6666-6666-666666666666', 'viewer-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '55555555-5555-5555-5555-555555555555', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '66666666-6666-6666-6666-666666666666', 'viewer', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'owner', 'active');

insert into public.pipeline_stages (id, tenant_id, name, position, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مرحلة أ', 10, '11111111-1111-1111-1111-111111111111'),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مرحلة ب', 10, '44444444-4444-4444-4444-444444444444');

insert into public.projects (id, tenant_id, name, commission_rate_bp, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مشروع أ', 250, '11111111-1111-1111-1111-111111111111'),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مشروع ب', 300, '44444444-4444-4444-4444-444444444444');

insert into public.deals (id, tenant_id, title, stage_id, amount_minor, owner_id, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة أ', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 500000000, '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة ب', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 300000000, '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111'),
  ('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'صفقة ج', 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 900000000, '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444'),
  ('d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة د', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 100000000, '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111');

insert into public.units (id, tenant_id, project_id, code, price_minor, deal_id, created_by) values
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-101', 500000000, 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', '11111111-1111-1111-1111-111111111111');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- The commission defaults its project from the deal's unit and its rate from the project.
insert into public.deal_commissions (id, deal_id) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1');

select is((select expected_minor from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'), 12500000::bigint, '2.5% of a 5,000,000 EGP deal is 125,000 EGP, in piastres');
select is((select base_minor from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'), 500000000::bigint, 'the commission keeps the deal value it was computed on');
select is((select project_id from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'), 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid, 'the project falls back to the project of the deal unit');
select is((select rate_bp from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'), 250, 'the rate defaults from the project');

insert into public.commission_shares (commission_id, agent_id, share_bp, position) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '22222222-2222-2222-2222-222222222222', 6000, 10),
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '33333333-3333-3333-3333-333333333333', 4000, 20);

select is(
  (select sum(amount_minor)::bigint from public.commission_shares where commission_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'),
  (select expected_minor from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'),
  'the two shares add up to the commission exactly'
);

select results_eq(
  $$ select amount_minor from public.commission_shares where commission_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1' order by position $$,
  array[7500000::bigint, 5000000::bigint],
  '60/40 splits 125,000 EGP into 75,000 and 50,000'
);

select is((select count(*)::int from public.deal_commissions), 1, 'the owner reads the tenant commission');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select is((select count(*)::int from public.deal_commissions), 1, 'an agent reads the commission they hold a share in');
select results_eq(
  $$ select agent_id from public.commission_shares order by agent_id $$,
  array['22222222-2222-2222-2222-222222222222'::uuid],
  'an agent reads only their own share, not the other agent''s'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select is((select count(*)::int from public.deal_commissions), 0, 'an agent with no share reads no commission');
select is_empty(
  $$ update public.deal_commissions set status = 'paid' where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1' returning 1 $$,
  'an agent with no share cannot change a commission'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

select is((select count(*)::int from public.deal_commissions), 0, 'another tenant reads no commission');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select is(
  (select status from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'),
  'expected',
  'a new commission starts expected'
);

update public.deal_commissions set status = 'due' where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1';
select ok(
  (select due_date is not null from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'),
  'marking it due stamps a due date'
);
select throws_ok(
  $$ update public.deal_commissions set status = 'expected' where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1' $$,
  '23514', null,
  'a commission cannot move backwards'
);

select throws_ok(
  $$ insert into public.commission_shares (commission_id, agent_id, share_bp) values ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '55555555-5555-5555-5555-555555555555', 5000) $$,
  '23514', null,
  'shares cannot promise more than the whole commission'
);

select throws_ok(
  $$ insert into public.commission_shares (commission_id, agent_id, share_bp) values ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', '44444444-4444-4444-4444-444444444444', 1) $$,
  '42501', null,
  'a share cannot go to a member of another tenant'
);

-- A deal that changes value carries its commission and split with it.
update public.deals set amount_minor = 600000000 where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select is(
  (select expected_minor from public.deal_commissions where id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'),
  15000000::bigint,
  'a bigger deal recomputes the commission: 2.5% of 6,000,000 EGP is 150,000 EGP'
);
select results_eq(
  $$ select amount_minor from public.commission_shares where commission_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1' order by position $$,
  array[9000000::bigint, 6000000::bigint],
  'the split follows the new commission: 90,000 and 60,000 EGP'
);

-- A rate set on the deal overrides the project's.
insert into public.deal_commissions (id, deal_id, rate_bp) values
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 300);
select is(
  (select expected_minor from public.deal_commissions where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2'),
  9000000::bigint,
  'a 3% override on a 3,000,000 EGP deal is 90,000 EGP'
);

reset role;
set local role anon;
select throws_ok(
  $$ select 1 from public.deal_commissions $$,
  '42501', null,
  'anon cannot read commissions'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';
select throws_ok(
  $$ insert into public.deal_commissions (deal_id, rate_bp) values ('d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 200) $$,
  '42501', null,
  'a viewer cannot create a commission'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select results_eq(
  $$ select deal_id from public.commission_rows() $$,
  array['d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'::uuid],
  'the commission screen shows an agent only their own deal'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select is(
  (select due_minor from public.commission_totals()),
  15000000::bigint,
  'the due bucket holds the commission the developer confirmed'
);
select is(
  (select expected_minor from public.commission_totals()),
  9000000::bigint,
  'the expected bucket holds the commission nobody has confirmed yet'
);
select is(
  (select expected_minor from public.commission_by_project() where project_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  0::bigint,
  'the project summary counts only what is still expected, and that project is already due'
);

select * from finish();
rollback;
