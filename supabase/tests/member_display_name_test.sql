-- A member's display name: who may set it, who may read it, and what the fallback is.
--
-- The name is what the follow-up log prints on a note, so the two things worth proving
-- are that it reaches `list_team_members()` for every member of the tenant, and that a
-- viewer or another tenant cannot write it. `memberships` keeps no update grant, so the
-- RPC is the only door and the tests go through it.

begin;
select plan(12);

-- The sales member signs up with a name on their account, which is the second thing the
-- app prints when the membership carries none.
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com', '{}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com', '{}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com',
   '{"full_name":"  سامي عبد الله  "}'::jsonb),
  ('44444444-4444-4444-4444-444444444444', 'viewer-a@example.com', '{}'::jsonb);

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (id, tenant_id, user_id, role, status) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111', 'owner',  'active'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '33333333-3333-3333-3333-333333333333', 'sales',  'active'),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '44444444-4444-4444-4444-444444444444', 'viewer', 'active'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   '22222222-2222-2222-2222-222222222222', 'owner',  'active');

-- 1. Nothing is set yet, so every member falls back to the email. The list itself
--    carries the column, which is what the screen reads.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq(
  $$ select display_name from public.list_team_members() where user_id = '33333333-3333-3333-3333-333333333333' $$,
  $$ values (null::text) $$,
  'a member with no name set reads as null, so the app falls back to the email');

-- 1b. The name on the member's own account rides along, trimmed, so the app has a name
--     to print before anybody sets a display name.
select results_eq(
  $$ select full_name from public.list_team_members() where user_id = '33333333-3333-3333-3333-333333333333' $$,
  $$ values ('سامي عبد الله'::text) $$,
  'the account full name reaches list_team_members');

-- 2. The owner names a sales member.
select lives_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000002', '  أحمد سامي  ') $$,
  'the owner sets a member display name');

-- 3. Trimmed, and read back through the list every member uses.
select results_eq(
  $$ select display_name from public.list_team_members() where user_id = '33333333-3333-3333-3333-333333333333' $$,
  $$ values ('أحمد سامي'::text) $$,
  'the name is stored trimmed and reaches list_team_members');

-- 4. The member renames themselves.
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select lives_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000002', 'أحمد') $$,
  'a member may rename themselves');

-- 5. A sales member cannot rename a colleague.
select throws_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000003', 'مش من حقه') $$,
  '42501', null,
  'a sales member cannot rename somebody else');

-- 6. A viewer cannot rename anybody, not even themselves.
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select throws_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000003', 'مش من حقه') $$,
  '42501', null,
  'a viewer cannot set a display name');

-- 7. A name longer than the column allows is refused with the length code, not silently
--    truncated.
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select throws_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000002', repeat('ا', 61)) $$,
  '22001', null,
  'a name over 60 characters is refused');

-- 8. Another tenant's membership id is not found, so the owner cannot rename a stranger
--    even while guessing the id.
select throws_ok(
  $$ select public.set_member_display_name('b0000000-0000-0000-0000-000000000001', 'اسم من برّه') $$,
  'P0002', null,
  'a membership in another tenant is not found');

-- 9. An empty string clears the name back to the fallback.
select lives_ok(
  $$ select public.set_member_display_name('a0000000-0000-0000-0000-000000000002', '   ') $$,
  'an empty name clears the display name');

select results_eq(
  $$ select display_name from public.list_team_members() where user_id = '33333333-3333-3333-3333-333333333333' $$,
  $$ values (null::text) $$,
  'a cleared name reads as null again');

-- 10. There is no direct write path: `memberships` has no update grant for a signed-in
--     browser, so the statement stops before any policy runs.
select throws_ok(
  $$ update public.memberships set display_name = 'من غير الدالة' where id = 'a0000000-0000-0000-0000-000000000002' $$,
  '42501', null,
  'authenticated cannot write display_name directly');

reset role;

-- 11. A removed member reads no team list at all, so a stale token cannot harvest names.
update public.memberships set status = 'removed'
 where id = 'a0000000-0000-0000-0000-000000000003';

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select throws_ok($$ select * from public.list_team_members() $$, '42501', null,
                 'a removed member reads no team list');

select * from finish();
rollback;
