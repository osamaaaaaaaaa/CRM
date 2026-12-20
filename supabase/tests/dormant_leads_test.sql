begin;
select plan(18);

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

insert into public.contacts (id, tenant_id, name, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل محوّل', '11111111-1111-1111-1111-111111111111');

insert into public.leads (id, tenant_id, name, phone, status, owner_id, created_at, converted_contact_id, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد راكد', '+201000000001', 'new', '22222222-2222-2222-2222-222222222222', now() - interval '30 days', null, '11111111-1111-1111-1111-111111111111'),
  ('a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد اتكلم قريب', '+201000000002', 'contacted', '33333333-3333-3333-3333-333333333333', now() - interval '40 days', null, '11111111-1111-1111-1111-111111111111'),
  ('a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد سايب ٢٠ يوم', '+201000000003', 'qualified', '33333333-3333-3333-3333-333333333333', now() - interval '30 days', null, '11111111-1111-1111-1111-111111111111'),
  ('a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a4a4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد محوّل', '+201000000004', 'contacted', '22222222-2222-2222-2222-222222222222', now() - interval '30 days', 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', '11111111-1111-1111-1111-111111111111'),
  ('a5a5a5a5-a5a5-a5a5-a5a5-a5a5a5a5a5a5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة مقفولة', '+201000000005', 'won', '22222222-2222-2222-2222-222222222222', now() - interval '30 days', null, '11111111-1111-1111-1111-111111111111'),
  ('a6a6a6a6-a6a6-a6a6-a6a6-a6a6a6a6a6a6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد جديد', '+201000000006', 'new', '22222222-2222-2222-2222-222222222222', now() - interval '5 days', null, '11111111-1111-1111-1111-111111111111'),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ليد شركة ب', '+201000000007', 'new', '44444444-4444-4444-4444-444444444444', now() - interval '30 days', null, '44444444-4444-4444-4444-444444444444');

insert into public.activities (tenant_id, kind, subject, lead_id, created_by, completed_at, created_at, outcome) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'call', 'مكالمة', 'a2a2a2a2-a2a2-a2a2-a2a2-a2a2a2a2a2a2', '33333333-3333-3333-3333-333333333333', now() - interval '3 days', now() - interval '3 days', 'answered'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'whatsapp', 'واتساب', 'a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3', '33333333-3333-3333-3333-333333333333', now() - interval '20 days', now() - interval '20 days', 'answered');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq(
  $$ select lead_id from public.dormant_leads() $$,
  array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid, 'a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3'::uuid],
  'the quiet list holds the untouched lead and the one left 20 days, oldest first'
);
select ok(
  (select days_quiet >= 29 from public.dormant_leads() where lead_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  'a lead never contacted counts from the day it arrived'
);
select is(
  (select last_outcome from public.dormant_leads() where lead_id = 'a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3'),
  'answered',
  'the list carries the outcome of the last contact'
);
select results_eq(
  $$ select lead_id from public.dormant_leads(25) $$,
  array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid],
  'a longer quiet window leaves only the lead quiet for that long'
);
select results_eq(
  $$ select lead_id from public.dormant_leads(null, '33333333-3333-3333-3333-333333333333') $$,
  array['a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3'::uuid],
  'the owner narrows the team list to one agent'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select results_eq(
  $$ select lead_id from public.dormant_leads() $$,
  array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid],
  'an agent sees only their own quiet leads'
);

select lives_ok(
  $$ select public.log_lead_contact('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'no_answer', 'محاولة تواصل', 'call', 'مردش، هجرّب بعد الضهر') $$,
  'one tap logs the attempt'
);
select is(
  (select outcome from public.activities where lead_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' order by created_at desc limit 1),
  'no_answer',
  'the attempt keeps its outcome'
);
select is(
  (select status from public.leads where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  'contacted',
  'logging an attempt moves a new lead to contacted'
);
select is_empty(
  $$ select 1 from public.dormant_leads() where lead_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' $$,
  'the lead leaves the quiet list once it is contacted'
);
select throws_ok(
  $$ select public.log_lead_contact('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'maybe', 'محاولة') $$,
  '23514', null,
  'an outcome outside the list is refused'
);
select throws_ok(
  $$ select public.log_lead_contact('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'answered', 'محاولة') $$,
  '42501', null,
  'an agent cannot log an attempt on another tenant''s lead'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select results_eq(
  $$ select lead_id from public.dormant_leads() $$,
  array['a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3'::uuid],
  'the second agent sees their own quiet lead, not the first agent''s'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select throws_ok(
  $$ select public.log_lead_contact('a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3', 'answered', 'محاولة') $$,
  '42501', null,
  'a viewer cannot log a contact attempt'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok(
  $$ insert into public.dormant_lead_settings (tenant_id, days) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 4) $$,
  'the owner sets the quiet window'
);
select results_eq(
  $$ select lead_id from public.dormant_leads() $$,
  array['a3a3a3a3-a3a3-a3a3-a3a3-a3a3a3a3a3a3'::uuid, 'a6a6a6a6-a6a6-a6a6-a6a6-a6a6a6a6a6a6'::uuid],
  'a shorter window brings the five-day lead into the list'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

select is(
  (select count(*)::int from public.dormant_leads()),
  1,
  'another tenant sees only its own quiet lead'
);

reset role;
set local role anon;
select throws_ok(
  $$ select * from public.dormant_leads() $$,
  '42501', null,
  'anon cannot read the quiet list'
);

select * from finish();
rollback;
