-- Phase 1 hardening: privilege escalation, subscription gate, report tick, AI gate.
begin;
select plan(12);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'admin-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'sales-a@example.com'),
  ('77777777-7777-7777-7777-777777777777', 'outsider@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'admin', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'sales', 'active');

-- Admin cannot demote the owner through invite_member.
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"admin"}}';
select throws_ok(
  $$ select public.invite_member('owner-a@example.com', 'viewer') $$,
  '42501', null, 'an admin cannot demote the owner through invite_member');

-- Nobody changes their own role through invite_member.
select throws_ok(
  $$ select public.invite_member('admin-a@example.com', 'sales') $$,
  '42501', null, 'a member cannot change their own role through invite_member');

-- Bootstrap is closed to signed-in users.
select throws_ok(
  $$ select public.bootstrap_platform_admin() $$,
  '42501', null, 'a signed-in user cannot call bootstrap_platform_admin');

-- verify_report_tick: correct token passes, wrong/empty fails, clients cannot call it.
reset role;
select is(public.verify_report_tick((select token from private.report_tick where id)), true,
  'verify_report_tick accepts the stored token');
select is(public.verify_report_tick('wrong-token'), false,
  'verify_report_tick rejects a wrong token');
select is(public.verify_report_tick(''), false,
  'verify_report_tick rejects an empty token');

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"admin"}}';
select throws_ok(
  $$ select public.verify_report_tick('anything') $$,
  '42501', null, 'authenticated cannot call verify_report_tick');

-- AI gate: a member with an active subscription passes; an outsider does not.
select is(public.ai_assist_authorize(), 'ok',
  'ai_assist_authorize allows an active member');

set local request.jwt.claims = '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}';
select is(public.ai_assist_authorize(), 'no_membership',
  'ai_assist_authorize refuses an account with no tenant');

-- Subscription gate: cancel the subscription, writes stop for everyone.
reset role;
update public.subscriptions
set status = 'canceled'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select throws_ok(
  $$ insert into public.leads (name) values ('ليد بعد الإلغاء') $$,
  '53401', null, 'a canceled subscription refuses a new lead');

select is(public.ai_assist_authorize(), 'subscription_inactive',
  'ai_assist_authorize refuses a canceled subscription');

-- Stale JWT role: the admin was demoted in the database; the old admin claim
-- must no longer delete members or update the tenant.
reset role;
update public.subscriptions
set status = 'active', current_period_end = now() + interval '30 days'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.memberships set role = 'sales'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  and user_id = '33333333-3333-3333-3333-333333333333';

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"admin"}}';
select is_empty(
  $$ delete from public.memberships
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
       and user_id = '44444444-4444-4444-4444-444444444444'
     returning 1 $$,
  'a demoted admin with a stale JWT cannot delete members');

reset role;
select * from finish();
rollback;
