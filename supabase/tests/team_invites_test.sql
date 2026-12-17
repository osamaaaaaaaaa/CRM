-- An invitation is a link the owner sends himself, and the token is the whole secret.
--
-- What this suite proves, in the order it proves it:
--   an owner writes an invitation for his own company, a sales member cannot, one tenant cannot
--   read another tenant's invitations, a signed-in person whose address does not match the
--   invitation is refused, the matching person becomes an active member with the invited role,
--   the same token cannot be used twice, and a revoked or expired invitation is refused.

begin;
select plan(11);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'newcomer@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'stranger@example.com');

insert into public.tenants (id, name, slug, business_type) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a', 'trading'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b', 'trading');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

-- 1. the owner of a company writes an invitation
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';

select lives_ok(
  $$ insert into public.team_invites (email, full_name, role)
     values ('newcomer@example.com', 'وافد جديد', 'sales') $$,
  'an owner invites an address that has no account'
);

-- 2. a sales member cannot
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
select throws_ok(
  $$ insert into public.team_invites (email, full_name, role)
     values ('someone@example.com', 'حد', 'sales') $$,
  '42501',
  null,
  'a sales member cannot invite'
);

-- 3. the owner of another company sees nothing
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222"}';
select is(
  (select count(*)::int from public.team_invites),
  0,
  'another company reads no invitations'
);

-- 4. the owner sees his own
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
select is(
  (select count(*)::int from public.team_invites where status = 'pending'),
  1,
  'the owner reads his own pending invitation'
);

-- 5. a stranger with the token is refused
set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555"}';
select throws_ok(
  $$ select public.accept_team_invite((select token from public.team_invites limit 1)) $$,
  '42501',
  null,
  'a signed-in stranger cannot use the link'
);

-- 6. the invited person joins with the invited role
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select lives_ok(
  $$ select public.accept_team_invite((select token from public.team_invites where email = 'newcomer@example.com')) $$,
  'the invited person accepts'
);

reset role;
select is(
  (select role::text from public.memberships
    where user_id = '44444444-4444-4444-4444-444444444444'
      and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'sales',
  'the membership carries the invited role'
);
select is(
  (select status from public.memberships
    where user_id = '44444444-4444-4444-4444-444444444444'
      and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'active',
  'and it is active'
);

-- 7. the same token cannot be used twice
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
select throws_ok(
  $$ select public.accept_team_invite((select token from public.team_invites where email = 'newcomer@example.com')) $$,
  '42501',
  null,
  'the same link cannot be used twice'
);

-- 8. a revoked invitation is refused
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
insert into public.team_invites (id, email, role, status)
values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'stranger@example.com', 'viewer', 'revoked');

set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555"}';
select throws_ok(
  $$ select public.accept_team_invite('cccccccc-cccc-cccc-cccc-cccccccccccc') $$,
  '42501',
  null,
  'a revoked invitation is refused'
);

-- 9. an expired one is refused
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
insert into public.team_invites (id, email, role, expires_at)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'stranger@example.com', 'viewer', now() - interval '1 day');

set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555"}';
select throws_ok(
  $$ select public.accept_team_invite('dddddddd-dddd-dddd-dddd-dddddddddddd') $$,
  '42501',
  null,
  'an expired invitation is refused'
);

-- 10. the join screen shows the company and a masked address, never the whole one
select is(
  (select email_hint from public.team_invite_preview('cccccccc-cccc-cccc-cccc-cccccccccccc')),
  's***@example.com',
  'the preview masks the address'
);

select * from finish();
rollback;
