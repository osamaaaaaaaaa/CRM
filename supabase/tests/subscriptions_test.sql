-- Plans, trials, limits and activation.
--
-- What this suite proves, in order: the three plans are seeded with the right shape; a new
-- tenant gets a trial on the plan onboarding picked; the trial's clock, not a stored flag,
-- decides when it has expired; an expired or canceled subscription turns writes off at the
-- database while reads keep working; the lead and seat limits stop the row that would cross
-- them and let a re-invite through; a tenant reads its own subscription and no other; only a
-- platform admin lists every tenant and activates a plan; and anon still holds nothing.
begin;
select plan(33);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'owner-c@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'fresh@example.com'),
  ('66666666-6666-6666-6666-666666666666', 'fresh2@example.com'),
  ('77777777-7777-7777-7777-777777777777', 'member2@example.com'),
  ('88888888-8888-8888-8888-888888888888', 'member3@example.com'),
  ('99999999-9999-9999-9999-999999999999', 'platform@example.com');

insert into public.platform_admins (user_id, note) values
  ('99999999-9999-9999-9999-999999999999', 'test platform owner');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'شركة ج', 'tenant-c');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '44444444-4444-4444-4444-444444444444', 'owner', 'active');

-- Tenant c is a controlled paid starter workspace for the limit tests.
update public.subscriptions
set plan_code = 'starter', status = 'active', trial_ends_at = null,
    current_period_start = now(), current_period_end = now() + interval '30 days'
where tenant_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

update public.plans set max_leads = 2 where code = 'starter';

-- 1. The plans themselves.
select is((select count(*)::integer from public.plans), 3, 'three plans are seeded');
select ok(
  not ('units' = any ((select modules from public.plans where code = 'starter'))),
  'the starter plan does not sell the real-estate modules'
);
select ok(
  (select max_users from public.plans where code = 'pro') is null,
  'the pro plan has no seat limit'
);

-- 2. A tenant starts on a trial.
select is(
  (select status from public.subscriptions where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'trialing',
  'a new tenant starts trialing'
);
select ok(
  (select trial_ends_at from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
  between now() + interval '13 days' and now() + interval '15 days',
  'the trial runs for the plan trial length'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select is((select effective_status from public.my_subscription()), 'trialing',
  'the tenant reads its own trial state');
select is((select days_left from public.my_subscription()), 14,
  'the trial reports fourteen days left');
select is((select plan_modules from public.my_subscription()), public.module_catalog(),
  'the growth trial carries the whole module catalog');
select is((select used_users from public.my_subscription()), 2,
  'usage counts the active members of the tenant');

-- 3. Onboarding picks the plan.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}';
select lives_ok(
  $$ select public.create_tenant('شركة جديدة', 'software', 'starter') $$,
  'onboarding creates a tenant on the chosen plan'
);
reset role;
select is(
  (select s.plan_code from public.subscriptions s
    join public.tenants t on t.id = s.tenant_id
   where t.name = 'شركة جديدة'),
  'starter',
  'the chosen plan is stored on the subscription'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}';
select throws_ok(
  $$ select public.create_tenant('شركة غلط', 'other', 'gold') $$,
  '22023', null, 'onboarding refuses a plan outside the catalog'
);

-- 4. The clock decides expiry, and expiry stops writes.
reset role;
update public.subscriptions
set trial_ends_at = now() - interval '1 day'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is((select effective_status from public.my_subscription()), 'expired',
  'a trial past its end reads as expired');
select throws_ok(
  $$ insert into public.leads (name) values ('ليد بعد الانتهاء') $$,
  '53401', null, 'an expired subscription refuses a new lead'
);

reset role;
update public.subscriptions
set status = 'active', trial_ends_at = null,
    current_period_start = now(), current_period_end = now() + interval '30 days'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok(
  $$ insert into public.leads (name) values ('ليد بعد التفعيل') $$,
  'a paid period lets the same tenant write again'
);

-- 5. The lead limit stops the row that would cross it.
reset role;
insert into public.leads (tenant_id, name, created_by) values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'ليد ١', '44444444-4444-4444-4444-444444444444'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'ليد ٢', '44444444-4444-4444-4444-444444444444');

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"cccccccc-cccc-cccc-cccc-cccccccccccc","tenant_role":"owner"}}';
select throws_ok(
  $$ insert into public.leads (name) values ('ليد ٣') $$,
  '53400', null, 'the lead limit refuses the row past the plan'
);

-- 6. The seat limit, and a re-invite that is not a new seat.
select lives_ok(
  $$ select public.invite_member('member2@example.com', 'sales') $$,
  'a seat inside the plan is allowed'
);
select throws_ok(
  $$ select public.invite_member('member3@example.com', 'sales') $$,
  '53400', null, 'the seat limit refuses the member past the plan'
);
select lives_ok(
  $$ select public.invite_member('member2@example.com', 'sales') $$,
  're-inviting an existing member is not a new seat'
);

-- 7. One tenant reads its own subscription, and no other.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is((select count(*)::integer from public.subscriptions), 1,
  'a tenant owner sees exactly its own subscription');

-- 8. Only a platform admin lists every tenant.
select throws_ok(
  $$ select * from public.platform_list_tenants() $$,
  '42501', null, 'a tenant owner cannot list every tenant'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select ok(
  (select count(*) from public.platform_list_tenants()) >= 4,
  'the platform owner lists every tenant'
);
select ok(
  (select count(*)::integer from public.subscriptions) >= 4,
  'the platform owner reads every subscription'
);

-- 9. A request is one pending row, and activation closes it.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select lives_ok(
  $$ select public.request_subscription_change('growth', 'month', 'تحويل بنكي') $$,
  'a tenant owner asks for a plan'
);
select lives_ok(
  $$ select public.request_subscription_change('pro', 'year', 'بعد المراجعة') $$,
  'asking again replaces the pending request'
);
reset role;
select is(
  (select count(*)::integer from public.subscription_requests
    where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and status = 'pending'),
  1,
  'only one request stays pending per tenant'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select throws_ok(
  $$ select public.request_subscription_change('growth', 'month', null) $$,
  '42501', null, 'a sales member cannot ask for a plan'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select lives_ok(
  $$ select public.platform_activate_subscription('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'growth', 'month', 1, 'bank_transfer', 'TRX-1', 'first payment') $$,
  'the platform owner activates a plan'
);
select is(
  (select amount_minor from public.subscriptions
    where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  150000::bigint,
  'activation records the price of one month'
);
select is(
  (select status from public.subscription_requests
    where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    order by requested_at desc limit 1),
  'approved',
  'activation approves the pending request'
);

-- 10. Canceled means read-only.
reset role;
update public.subscriptions
set status = 'canceled', canceled_at = now()
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select throws_ok(
  $$ insert into public.contacts (name) values ('جهة بعد الإلغاء') $$,
  '53401', null, 'a canceled subscription refuses a new contact'
);

-- 11. Anon still holds nothing, and bootstrap cannot run twice.
reset role;
set local role anon;
select throws_ok(
  $$ select 1 from public.plans $$,
  '42501', null, 'anon cannot read plans'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select throws_ok(
  $$ select public.bootstrap_platform_admin() $$,
  '42501', null, 'bootstrap is closed to signed-in users after first setup');

reset role;
select * from finish();
rollback;
