begin;
select plan(37);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'sales-a@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a2@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'owner-b@example.com'),
  ('66666666-6666-6666-6666-666666666666', 'viewer-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '66666666-6666-6666-6666-666666666666', 'viewer', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'owner', 'active');

insert into public.projects (id, tenant_id, name, commission_rate_bp, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'كمبوند أ', 250, '11111111-1111-1111-1111-111111111111'),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'كمبوند ب', 250, '44444444-4444-4444-4444-444444444444');

insert into public.units (id, tenant_id, project_id, code, price_minor, status, created_by) values
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-101', 500000000, 'available', '11111111-1111-1111-1111-111111111111'),
  ('a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-102', 300000000, 'sold', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'B-101', 400000000, 'available', '44444444-4444-4444-4444-444444444444');

insert into public.leads (id, tenant_id, name, phone, email, status, owner_id, created_at, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل مكرر', '+201090647226', 'Foo@Example.com', 'new', '22222222-2222-2222-2222-222222222222', now() - interval '30 days', '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'عميل شركة ب', '+201090647226', 'foo@example.com', 'new', '44444444-4444-4444-4444-444444444444', now() - interval '30 days', '44444444-4444-4444-4444-444444444444');

insert into public.pipeline_stages (id, tenant_id, name, position, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مرحلة', 10, '11111111-1111-1111-1111-111111111111');

insert into public.deals (id, tenant_id, title, stage_id, amount_minor, owner_id, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة أ', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 500000000, '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111');

insert into public.deal_commissions (id, tenant_id, deal_id, project_id, rate_bp, status, due_date, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 250, 'due', (now() at time zone 'Africa/Cairo')::date, '11111111-1111-1111-1111-111111111111');

insert into public.unit_holds (id, tenant_id, unit_id, expires_at, created_by) values
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', now() + interval '1 day', '11111111-1111-1111-1111-111111111111');

set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select results_eq(
  $$ select id from public.lead_duplicates('01090647226', null) $$,
  array['d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'::uuid],
  'the same number written with or without the country code is the same lead'
);
select results_eq(
  $$ select id from public.lead_duplicates(null, 'foo@example.com') $$,
  array['d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'::uuid],
  'email matches regardless of case'
);
select is_empty(
  $$ select 1 from public.lead_duplicates('01090647226', null, 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1') $$,
  'a lead does not match itself'
);
select is_empty(
  $$ select 1 from public.lead_duplicates('01090647226', null) where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2' $$,
  'another tenant''s lead is never a duplicate'
);

select lives_ok(
  $$ insert into public.leads (id, name, phone) values ('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3', 'ليد جديد', '+201555555555') $$,
  'an authenticated member can insert a lead, so the phone index function stays executable'
);
select lives_ok(
  $$ update public.leads set phone = '+201555555556' where id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3' $$,
  'an authenticated member can change a lead phone through the same index'
);

select lives_ok(
  $$ select public.request_approval('discount', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', null, 5000000, null, 'خصم 50 ألف للعميل') $$,
  'an agent asks for a discount'
);
select is(
  (select price_minor from public.units where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2'),
  500000000::bigint,
  'nothing about the unit changes while the request is pending'
);
select is((select count(*)::int from public.approval_rows('pending')), 1, 'the agent sees their own pending request');
select throws_ok(
  $$ select public.decide_approval((select id from public.approval_rows('pending') limit 1), true, null) $$,
  '42501', null,
  'an agent cannot decide their own request'
);
select throws_ok(
  $$ select public.create_project_report_link('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') $$,
  '42501', null,
  'an agent cannot issue a developer link'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';
select throws_ok(
  $$ select public.request_approval('discount', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', null, 1000000, null, 'خصم') $$,
  '42501', null,
  'a viewer cannot ask for a discount'
);
reset role;
set local role anon;
select throws_ok(
  $$ select * from public.lead_duplicates('01090647226', null) $$,
  '42501', null,
  'anon cannot look up leads'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok(
  $$ select public.decide_approval((select id from public.approval_rows('pending') limit 1), true, 'موافق') $$,
  'the owner approves the discount'
);
select is(
  (select price_minor from public.units where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2'),
  495000000::bigint,
  'approval applies the 50,000 EGP discount to the unit'
);
select throws_ok(
  $$ select public.decide_approval((select id from public.approval_rows('approved') limit 1), true, null) $$,
  '23514', null,
  'a decided request cannot be decided twice'
);
select throws_ok(
  $$ update public.approvals set amount_minor = 9000000 where status = 'approved' $$,
  '42501', null,
  'a decided request keeps its amount'
);

select lives_ok(
  $$ select public.request_approval('hold_extension', null, 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', null, now() + interval '5 days', 'العميل محتاج وقت') $$,
  'an agent asks to extend a hold'
);
select lives_ok(
  $$ select public.decide_approval((select id from public.approval_rows('pending') limit 1), true, null) $$,
  'the owner approves the extension'
);
select ok(
  (select expires_at > now() + interval '4 days' from public.unit_holds where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2'),
  'approval moves the hold expiry'
);

select lives_ok(
  $$ select public.request_approval('discount', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', null, 10000000, null, 'خصم تاني') $$,
  'a second discount is requested'
);
select lives_ok(
  $$ select public.decide_approval((select id from public.approval_rows('pending') limit 1), false, 'مرفوض') $$,
  'the owner refuses it'
);
select is(
  (select price_minor from public.units where id = 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2'),
  495000000::bigint,
  'a refused discount changes nothing'
);
select throws_ok(
  $$ select public.request_approval('discount', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', null, 1000000, null, 'خصم') $$,
  '42501', null,
  'a request cannot point at another tenant''s unit'
);

select set_config('test.token', public.create_project_report_link('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 30, 14, 'تقرير النخيل'), false);

select is((select units_sold from public.project_report(current_setting('test.token'))), 1::bigint, 'the link reports the one unit sold in the period');
select is((select total_value_minor from public.project_report(current_setting('test.token'))), 300000000::bigint, 'the link reports the value of that unit');
select is((select commission_due_minor from public.project_report(current_setting('test.token'))), 12500000::bigint, 'the link reports the commission due on the project');
select is_empty($$ select 1 from public.project_report('not-a-real-token-at-all') $$, 'an unknown token returns nothing');

reset role;
set local role anon;
select is(
  (select project_name from public.project_report(current_setting('test.token'))),
  'كمبوند أ',
  'the developer opens the report with the token alone, no session'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok(
  $$ insert into public.units (id, tenant_id, project_id, code, price_minor, created_by) values ('a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'A-103', 200000000, '11111111-1111-1111-1111-111111111111') $$,
  'a fresh unit for the alert fixtures'
);
select lives_ok(
  $$ insert into public.unit_holds (tenant_id, unit_id, expires_at, created_by) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4', now() + interval '1 hour', '11111111-1111-1111-1111-111111111111') $$,
  'a hold about to expire'
);
select lives_ok(
  $$ select public.request_approval('discount', 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4', null, 1000000, null, 'مراجعة') $$,
  'a pending request for the manager queue'
);
select results_eq(
  $$ select kind from public.attention_items() order by kind $$,
  array['approval', 'commission', 'hold', 'lead'],
  'the owner''s alert list holds every kind'
);
select lives_ok(
  $$ select public.revoke_project_report_link((select id from public.project_report_links limit 1)) $$,
  'the owner revokes the link'
);
select is_empty(
  $$ select 1 from public.project_report(current_setting('test.token')) $$,
  'a revoked link returns nothing'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select is_empty(
  $$ select 1 from public.attention_items() where kind = 'lead' $$,
  'an agent is not alerted about another agent''s quiet lead'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is_empty(
  $$ select 1 from public.attention_items() where kind in ('hold', 'commission', 'approval') $$,
  'another tenant sees none of these alerts'
);

select * from finish();
rollback;
