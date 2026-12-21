begin;
select plan(29);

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

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 1. A tenant that has never opened the screen still reads as round robin, switched off.
select is((select rule from public.distribution_overview()), 'round_robin'::text,
          'a tenant with no settings row reads as round robin');
select is((select enabled from public.distribution_overview()), false,
          'and it reads as switched off');

-- 2. The owner turns distribution on and chooses by source.
select lives_ok($$ select public.set_distribution_rule_kind('by_source') $$,
                'the owner chooses the by-source rule');
update public.lead_distribution set enabled = true;
select is((select rule from public.distribution_overview()), 'by_source'::text,
          'the chosen rule is what the screen reads back');

-- 3. A mapping is stored trimmed and case-folded, so matching never depends on typing.
select lives_ok(
  $$ select public.set_distribution_rule('source', '  Facebook ', '33333333-3333-3333-3333-333333333333') $$,
  'the owner maps a source to a member');
select is((select match_value from public.lead_distribution_rules), 'facebook'::text,
          'the value is stored trimmed and lower-cased');
select is((select eligible from public.list_distribution_rules()), true,
          'a mapped active sales member reads as eligible');

-- 4. A mapping to somebody who cannot own a lead is refused.
select throws_ok(
  $$ select public.set_distribution_rule('source', 'tiktok', '44444444-4444-4444-4444-444444444444') $$,
  '23514', null, 'a mapping to a viewer is refused');

-- 5. A mapped lead goes to the mapped member, and the lead says why.
insert into public.leads (id, name, source) values
  ('10000000-0000-0000-0000-000000000001', 'ليد فيسبوك', 'Facebook');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000001'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'a lead from a mapped source goes to the mapped member');
select is((select distribution_reason from public.leads where id = '10000000-0000-0000-0000-000000000001'),
          'by_source'::text, 'and the lead records that a source rule sent it there');
select is((select distribution_match from public.leads where id = '10000000-0000-0000-0000-000000000001'),
          'facebook'::text, 'and which value matched');

-- 6. A mapped lead does not spend a turn in the rotation: the next unmatched lead goes to the
--    first member in the rotation order, not the second.
insert into public.leads (id, name, source) values
  ('10000000-0000-0000-0000-000000000002', 'ليد انستجرام', 'Instagram');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000002'),
          '11111111-1111-1111-1111-111111111111'::uuid,
          'an unmapped source falls to the rotation from where it stood');
select is((select distribution_reason from public.leads where id = '10000000-0000-0000-0000-000000000002'),
          'round_robin'::text, 'and the lead records the rotation, not a rule');

insert into public.leads (id, name, source) values
  ('10000000-0000-0000-0000-000000000003', 'ليد تاني', null);
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000003'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'the rotation continues with the next member');

-- 7. A lead that arrives with an owner keeps it, and claims no rule.
insert into public.leads (id, name, source, owner_id) values
  ('10000000-0000-0000-0000-000000000004', 'ليد بإيد', 'Facebook',
   '55555555-5555-5555-5555-555555555555');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000004'),
          '55555555-5555-5555-5555-555555555555'::uuid,
          'a lead that already has an owner is never moved');
select is((select distribution_reason from public.leads where id = '10000000-0000-0000-0000-000000000004'),
          null::text, 'and it carries no distribution reason');

-- 8. The counter counted the three leads the rotation and the rule handed out.
select is((select assigned_count from public.lead_distribution), 3,
          'the counter counts mapped and rotated leads alike');

-- 9. Repeating the same mapping moves it to another member instead of failing.
select lives_ok(
  $$ select public.set_distribution_rule('source', 'facebook', '55555555-5555-5555-5555-555555555555') $$,
  'the same source can be re-pointed at another member');
select is((select user_id from public.lead_distribution_rules where match_value = 'facebook'),
          '55555555-5555-5555-5555-555555555555'::uuid,
          'and the mapping now names the new member');

-- 10. A member who leaves the team is skipped: the mapping reads as dead and the lead falls to
--     the rotation rather than to somebody who can no longer take it.
reset role;
update public.memberships set status = 'removed'
 where user_id = '55555555-5555-5555-5555-555555555555';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is((select eligible from public.list_distribution_rules()), false,
          'a mapping to a removed member reads as not eligible');
insert into public.leads (id, name, source) values
  ('10000000-0000-0000-0000-000000000005', 'ليد تالت', 'Facebook');
select is((select distribution_reason from public.leads where id = '10000000-0000-0000-0000-000000000005'),
          'round_robin'::text,
          'a lead that matches a dead mapping falls to the rotation');

-- 11. The by-area rule reads the lead's city, the same way.
select lives_ok($$ select public.set_distribution_rule_kind('by_area') $$,
                'the owner switches to the by-area rule');
select lives_ok(
  $$ select public.set_distribution_rule('area', 'المعادي', '33333333-3333-3333-3333-333333333333') $$,
  'the owner maps an area');
insert into public.leads (id, name, city) values
  ('10000000-0000-0000-0000-000000000006', 'ليد المعادي', 'المعادي');
select is((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000006'),
          '33333333-3333-3333-3333-333333333333'::uuid,
          'a lead from a mapped area goes to the mapped member');
select is((select distribution_reason from public.leads where id = '10000000-0000-0000-0000-000000000006'),
          'by_area'::text, 'and the reason names the area rule');

-- 12. A sales member cannot change the rule or the mappings.
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select throws_ok($$ select public.set_distribution_rule_kind('round_robin') $$,
                 '42501', null, 'a sales member cannot change the rule');
select throws_ok($$ select public.set_distribution_rule('source', 'x', '33333333-3333-3333-3333-333333333333') $$,
                 '42501', null, 'a sales member cannot write a mapping');

-- 13. Another tenant sees none of it and cannot borrow a member.
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is((select count(*) from public.list_distribution_rules()), 0::bigint,
          'another tenant reads no mappings');
select throws_ok(
  $$ select public.set_distribution_rule('source', 'facebook', '33333333-3333-3333-3333-333333333333') $$,
  '23514', null, 'another tenant cannot map a member who is not on its team');

select * from finish();
rollback;
