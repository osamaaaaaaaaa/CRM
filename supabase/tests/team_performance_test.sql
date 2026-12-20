begin;
select plan(21);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'idle-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.pipeline_stages
  (id, tenant_id, name, position, is_won, is_lost, probability, created_by)
values
  ('50000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'جاري', 1, false, false, 40, '11111111-1111-1111-1111-111111111111'),
  ('50000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'تعاقد', 2, true, false, 100, '11111111-1111-1111-1111-111111111111'),
  ('50000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'خسارة', 3, false, true, 0, '11111111-1111-1111-1111-111111111111');

-- Three leads moved in December, one only because 22:30Z is already December in Cairo,
-- and one last moved in November.
insert into public.leads (id, tenant_id, name, owner_id, created_by, created_at, updated_at) values
  ('60000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد ١', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-11-01T10:00:00Z', '2026-12-05T10:00:00Z'),
  ('60000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد ٢', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-11-02T10:00:00Z', '2026-12-10T10:00:00Z'),
  ('60000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد ٣', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-11-03T10:00:00Z', '2026-11-30T22:30:00Z'),
  ('60000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد ٤', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-11-04T10:00:00Z', '2026-11-30T21:30:00Z'),
  ('60000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد ٥', '44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', '2026-11-05T10:00:00Z', '2026-11-20T10:00:00Z');

insert into public.deals
  (id, tenant_id, title, stage_id, owner_id, created_by, amount_minor, created_at, updated_at)
values
  ('70000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة مكسوبة', '50000000-0000-0000-0000-000000000002', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 500000000, '2026-12-06T10:00:00Z', '2026-12-15T10:00:00Z'),
  ('70000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة خسرانة', '50000000-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 100000000, '2026-12-07T10:00:00Z', '2026-12-07T10:00:00Z'),
  ('70000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة مفتوحة', '50000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 700000000, '2026-11-20T10:00:00Z', '2026-12-02T10:00:00Z'),
  ('70000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة الراكد', '50000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 200000000, '2026-10-01T10:00:00Z', '2026-10-01T10:00:00Z');

insert into public.activities
  (id, tenant_id, subject, kind, assigned_to, created_by, due_at, completed_at, created_at)
values
  ('80000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'متابعة ١', 'call', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-12-10T10:00:00Z', null, '2026-12-08T10:00:00Z'),
  ('80000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'متابعة ٢', 'call', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-12-18T10:00:00Z', null, '2026-12-11T10:00:00Z'),
  ('80000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'متابعة ٣', 'whatsapp', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-12-20T10:00:00Z', null, '2026-12-12T10:00:00Z'),
  ('80000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'متابعة خلصت', 'call', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-12-05T10:00:00Z', '2026-12-09T10:00:00Z', '2026-12-01T10:00:00Z');

insert into public.sales_targets (tenant_id, user_id, created_by, period_start, target_minor) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-12-01', 1000000000),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '2026-11-01', 800000000);

-- The owner of company A asks for December.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

create temp table perf as
select public.team_performance('2026-12-01'::date, '2026-12-31'::date, '2026-12-19'::date) as payload;

select is(
  jsonb_array_length((select payload from perf) -> 'members'),
  3,
  'one row per active member of the caller''s company, and nobody from the other company'
);

select is(
  (select (value ->> 'leadsOwned')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  4::bigint,
  'leads owned counts every lead on the member, whenever it arrived'
);

select is(
  (select (value ->> 'leadsTouched')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  3::bigint,
  'leads touched counts a lead updated on 22:30Z Nov 30, which is already December in Cairo'
);

select is(
  (select (value ->> 'followupsDue')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  3::bigint,
  'follow-ups due counts the open tasks due inside the month and skips the finished one'
);

select is(
  (select (value ->> 'followupsOverdue')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  2::bigint,
  'overdue counts only what is still open and past its date'
);

select is(
  (select (value ->> 'dealsOpen')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  1::bigint,
  'open deals are the ones in a stage that is neither won nor lost'
);

select is(
  (select (value ->> 'dealsWon')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  1::bigint,
  'deals won counts the won deal opened inside the month'
);

select is(
  (select (value ->> 'dealsLost')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  1::bigint,
  'deals lost counts the lost deal opened inside the month'
);

select is(
  (select (value ->> 'wonMinor')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  500000000::bigint,
  'the won money is the sum of the won deals, in piastres'
);

select is(
  (select (value ->> 'targetMinor')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  1000000000::bigint,
  'the target is the one set for December, not the November one'
);

select is(
  (select (value ->> 'lastActivityAt')::timestamptz from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333'),
  '2026-12-15T10:00:00Z'::timestamptz,
  'the last movement is the latest of their task, lead and deal timestamps'
);

select is(
  (select (value ->> 'leadsOwned')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '44444444-4444-4444-4444-444444444444'),
  1::bigint,
  'a member with one untouched lead still owns it'
);

select is(
  (select (value ->> 'leadsTouched')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '44444444-4444-4444-4444-444444444444'),
  0::bigint,
  'a member who did nothing this month has nothing touched'
);

select is(
  (select (value ->> 'dealsOpen')::bigint from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '44444444-4444-4444-4444-444444444444'),
  1::bigint,
  'their open deal is counted even though it has not moved since October'
);

select is(
  (select (value ->> 'lastActivityAt')::timestamptz from jsonb_array_elements((select payload from perf) -> 'members')
    where value ->> 'userId' = '44444444-4444-4444-4444-444444444444'),
  '2026-11-20T10:00:00Z'::timestamptz,
  'their last movement is the November lead, which is what makes them read as idle'
);

select is(
  jsonb_array_length((select payload from perf) -> 'history'),
  18,
  'six months for each of the three members'
);

select is(
  (select (value ->> 'leadsTouched')::bigint from jsonb_array_elements((select payload from perf) -> 'history')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333' and value ->> 'month' = '2026-12'),
  3::bigint,
  'December history carries the same touched leads as the month'
);

select is(
  (select (value ->> 'dealsWon')::bigint from jsonb_array_elements((select payload from perf) -> 'history')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333' and value ->> 'month' = '2026-12'),
  1::bigint,
  'December history carries the won deal'
);

select is(
  (select (value ->> 'targetMinor')::bigint from jsonb_array_elements((select payload from perf) -> 'history')
    where value ->> 'userId' = '33333333-3333-3333-3333-333333333333' and value ->> 'month' = '2026-11'),
  800000000::bigint,
  'November history carries its own target'
);

-- The other company asks for the same month and sees only itself.
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

create temp table perf_b as
select public.team_performance('2026-12-01'::date, '2026-12-31'::date, '2026-12-19'::date) as payload;

select is(
  jsonb_array_length((select payload from perf_b) -> 'members'),
  1,
  'the other company sees one member: its own'
);

select is(
  (select (value ->> 'userId') from jsonb_array_elements((select payload from perf_b) -> 'members')),
  '22222222-2222-2222-2222-222222222222',
  'and that member is the one who asked'
);

select is(
  (select (value ->> 'leadsOwned')::bigint from jsonb_array_elements((select payload from perf_b) -> 'members')),
  0::bigint,
  'no lead from the first company is counted for the second'
);

select * from finish();
rollback;
