begin;
select plan(19);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a1@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active', '2026-01-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active', '2026-01-02T00:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active', '2026-01-01T00:00:00Z');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

insert into public.pipeline_stages (id, name) values
  ('90000000-0000-0000-0000-000000000001', 'جديد');

-- Six leads, all twenty days old so the lead's own age is never the reason a case fails.
insert into public.leads (id, name, status, created_at) values
  ('10000000-0000-0000-0000-000000000001', 'ليد عرض سعر', 'contacted', now() - interval '20 days'),
  ('10000000-0000-0000-0000-000000000002', 'ليد متابعة قريبة', 'contacted', now() - interval '20 days'),
  ('10000000-0000-0000-0000-000000000003', 'ليد من غير اهتمام', 'contacted', now() - interval '20 days'),
  ('10000000-0000-0000-0000-000000000004', 'ليد كولباك', 'contacted', now() - interval '20 days'),
  ('10000000-0000-0000-0000-000000000005', 'ليد معاينة', 'contacted', now() - interval '20 days'),
  ('10000000-0000-0000-0000-000000000006', 'ليد بمتابعة قادمة', 'contacted', now() - interval '20 days');

-- Case 1: a quotation went out and nobody spoke to them for four days.
insert into public.deals (id, title, stage_id, lead_id) values
  ('80000000-0000-0000-0000-000000000001', 'صفقة ليد عرض السعر',
   '90000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001');
insert into public.quotations (number, serial_year, serial_no, status, deal_id) values
  ('Q-COLD-1', 2026, 1, 'sent', '80000000-0000-0000-0000-000000000001');
insert into public.activities (kind, subject, lead_id, completed_at, created_at) values
  ('call', 'متابعة العرض', '10000000-0000-0000-0000-000000000001',
   now() - interval '4 days', now() - interval '4 days');

-- Case 2: same shape, but the last contact was yesterday, so it is not cold.
insert into public.deals (id, title, stage_id, lead_id) values
  ('80000000-0000-0000-0000-000000000002', 'صفقة المتابعة القريبة',
   '90000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002');
insert into public.quotations (number, serial_year, serial_no, status, deal_id) values
  ('Q-COLD-2', 2026, 2, 'sent', '80000000-0000-0000-0000-000000000002');
insert into public.activities (kind, subject, lead_id, completed_at, created_at) values
  ('call', 'متابعة', '10000000-0000-0000-0000-000000000002',
   now() - interval '1 day', now() - interval '1 day');

-- Case 3: quiet for four days but nothing ever engaged them.
insert into public.activities (kind, subject, lead_id, completed_at, created_at) values
  ('call', 'أول مكالمة', '10000000-0000-0000-0000-000000000003',
   now() - interval '4 days', now() - interval '4 days');

-- Case 4: the agent promised a callback and then went quiet for five days.
insert into public.activities (kind, subject, lead_id, outcome, completed_at, created_at) values
  ('call', 'وعد بالرد', '10000000-0000-0000-0000-000000000004', 'callback',
   now() - interval '5 days', now() - interval '5 days');

-- Case 5: the client visited the site four days ago. The visit mirrors a meeting activity, so
-- the mirrored one is moved back with it — that is what the record looks like a day later.
insert into public.unit_visits (id, lead_id, scheduled_at, status, completed_at) values
  ('70000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000005',
   now() - interval '4 days', 'done', now() - interval '4 days');
reset role;
update public.activities set created_at = now() - interval '4 days'
 where lead_id = '10000000-0000-0000-0000-000000000005';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- Case 6: engaged, quiet, but a follow-up is booked for tomorrow — somebody has a plan.
insert into public.deals (id, title, stage_id, lead_id) values
  ('80000000-0000-0000-0000-000000000006', 'صفقة المتابعة القادمة',
   '90000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006');
insert into public.quotations (number, serial_year, serial_no, status, deal_id) values
  ('Q-COLD-6', 2026, 6, 'sent', '80000000-0000-0000-0000-000000000006');
insert into public.activities (kind, subject, lead_id, completed_at, created_at) values
  ('call', 'متابعة', '10000000-0000-0000-0000-000000000006',
   now() - interval '4 days', now() - interval '4 days');
update public.leads set next_follow_up_at = now() + interval '1 day'
 where id = '10000000-0000-0000-0000-000000000006';

-- 1. The three engaged-and-quiet leads are on the list, each with the engagement that made it
--    hot, and the two that are not cold stay off it.
select is((select detail from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000001'),
          'quote'::text, 'a lead with a sent quotation and four quiet days is a cold lead');
select is((select detail from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000004'),
          'callback'::text, 'a promised callback that went quiet is a cold lead');
select is((select detail from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000005'),
          'visit'::text, 'a completed visit that went quiet is a cold lead');
select is((select count(*) from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000002'),
          0::bigint, 'a lead contacted yesterday is not cold');
select is((select count(*) from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000003'),
          0::bigint, 'a quiet lead that never engaged is not a hot lead gone cold');
select is((select count(*) from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000006'),
          0::bigint, 'a lead with a follow-up booked for later is not cold');

-- 2. The badge counts it, and the count agrees with the list.
select is((select count(*) from public.attention_items() where kind = 'cold_lead'), 3::bigint,
          'three leads are cold');
select is((select cold_leads from public.attention_counts()), 3::bigint,
          'the badge counts the cold leads');

-- 3. An agent does not get the manager's alert.
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select is((select count(*) from public.attention_items() where kind = 'cold_lead'), 0::bigint,
          'a sales member sees no cold-lead alert');
select throws_ok(
  $$ select public.dismiss_cold_lead('10000000-0000-0000-0000-000000000001', 'contacted') $$,
  '42501', null, 'a sales member cannot dismiss the manager alert');

-- 4. The owner dismisses it with a reason, and it never comes back for that lead.
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok(
  $$ select public.dismiss_cold_lead('10000000-0000-0000-0000-000000000001', 'contacted', 'اتكلمت معاه النهاردة') $$,
  'the owner dismisses the alert with a reason');
select is((select count(*) from public.attention_items()
            where kind = 'cold_lead' and ref_id = '10000000-0000-0000-0000-000000000001'),
          0::bigint, 'a dismissed lead leaves the list');
select is((select reason from public.lead_cold_dismissals
            where lead_id = '10000000-0000-0000-0000-000000000001'),
          'contacted'::text, 'the dismissal records the reason');
select is((select note from public.lead_cold_dismissals
            where lead_id = '10000000-0000-0000-0000-000000000001'),
          'اتكلمت معاه النهاردة'::text, 'and the note that went with it');
select lives_ok(
  $$ select public.dismiss_cold_lead('10000000-0000-0000-0000-000000000001', 'contacted') $$,
  'dismissing the same lead twice does not fail');
select is((select count(*) from public.lead_cold_dismissals
            where lead_id = '10000000-0000-0000-0000-000000000001'),
          1::bigint, 'and it stays one record');
select is((select count(*) from public.attention_items() where kind = 'cold_lead'), 2::bigint,
          'the other two cold leads are untouched by that dismissal');

-- 5. "Other" needs a note, and another tenant sees none of this.
select throws_ok(
  $$ select public.dismiss_cold_lead('10000000-0000-0000-0000-000000000004', 'other') $$,
  '23514', null, 'an "other" dismissal without a note is refused');

set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is((select count(*) from public.attention_items() where kind = 'cold_lead'), 0::bigint,
          'another tenant sees none of the first tenant cold leads');

select * from finish();
rollback;
