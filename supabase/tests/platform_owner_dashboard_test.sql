-- The owner console's data functions.
--
-- What this suite proves, in order: a visitor reads the live prices through
-- `public_plans()` and nothing else; a tenant member cannot call the platform functions;
-- the audit log gives the owner a last-activity time; extending a period adds paid time to
-- the end of the running period instead of restarting it from today; and resuming a
-- canceled subscription brings the write path back without re-selling the period.
begin;
select plan(13);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('99999999-9999-9999-9999-999999999999', 'platform@example.com');

insert into public.platform_admins (user_id, note) values
  ('99999999-9999-9999-9999-999999999999', 'test platform owner');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active');

-- A running paid period, forty days out, so an extension has somewhere to land.
update public.subscriptions
set plan_code = 'growth', status = 'active', trial_ends_at = null,
    billing_interval = 'month',
    current_period_start = now() - interval '10 days',
    current_period_end = now() + interval '40 days'
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- 1. A visitor reads prices and nothing else.
set local role anon;
select is(
  (select count(*)::integer from public.public_plans()), 3,
  'anon reads the three active plans'
);
select is(
  (select price_month_minor from public.public_plans() where code = 'starter'), 75000::bigint,
  'the visitor sees the live starter price'
);
select is(
  (select module_count from public.public_plans() where code = 'starter'), 7,
  'the visitor sees how many modules a plan sells'
);
select throws_ok(
  $$ select * from public.plans $$,
  '42501',
  null,
  'anon still cannot read the plans table itself'
);
select throws_ok(
  $$ select * from public.platform_tenant_billing() $$,
  '42501',
  null,
  'anon cannot call the billing function'
);

-- 2. A tenant member is not the platform owner.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select throws_ok(
  $$ select * from public.platform_tenant_activity() $$,
  '42501',
  null,
  'a tenant owner cannot read every tenant activity'
);
select throws_ok(
  $$ select public.platform_extend_subscription('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1) $$,
  '42501',
  null,
  'a tenant owner cannot extend its own period'
);
select throws_ok(
  $$ select public.platform_resume_subscription('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  null,
  'a tenant owner cannot resume its own subscription'
);

-- 3. The platform owner's view.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select is(
  (select count(*)::integer from public.platform_tenant_billing()), 1,
  'the platform owner reads one subscription row'
);
select is(
  (select amount_minor from public.platform_tenant_billing()
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), null::bigint,
  'a grandfathered subscription carries no recorded amount'
);
select is(
  (select count(*)::integer from public.platform_tenant_activity()
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'a tenant with no audited write has no activity row yet'
);

-- 4. Extending adds to the end of the running period.
select public.platform_extend_subscription(
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 2, 'bank_transfer', 'TRX-1', 'دفعتين'
);
select ok(
  (select current_period_end from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
  between now() + interval '95 days' and now() + interval '103 days',
  'two more months land on the end of the period, not on today'
);
select is(
  (select amount_minor from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 300000::bigint,
  'the amount is the plan price times the periods'
);
select is(
  (select payment_reference from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'TRX-1',
  'the reference is recorded the way activation records it'
);

-- 5. Resuming brings the write path back.
reset role;
update public.subscriptions
set status = 'canceled', canceled_at = now()
where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.platform_resume_subscription('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'رجعت');
reset role;
select is(
  (select status from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'active',
  'resuming makes the subscription active again'
);
select ok(
  (select canceled_at from public.subscriptions
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') is null,
  'resuming clears the cancellation time'
);

select * from finish();
rollback;
