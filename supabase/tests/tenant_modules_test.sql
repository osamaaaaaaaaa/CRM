-- The business type decides which modules a tenant has, and a hand toggle survives it.
--
-- What this suite proves, in the order it proves it:
--   the preset is applied on insert, the real-estate group never leaks into a non-real-estate
--   tenant, changing the type re-applies the new preset, a manual toggle is not re-derived by
--   an unrelated update, an unknown module key or business type is refused by the column
--   checks, one tenant cannot change another's type, a sales member cannot change their own,
--   and onboarding writes the preset through create_tenant.

begin;
select plan(26);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'fresh@example.com');

insert into public.tenants (id, name, slug, business_type) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة عقارات', 'tenant-a', 'real_estate'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة برمجيات', 'tenant-b', 'software');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

-- The catalog itself: one closed list, no duplicates.
select is(cardinality(public.module_catalog()), 15, 'the catalog holds fifteen modules');
select is(
  (select count(distinct m)::integer from unnest(public.module_catalog()) as m),
  15,
  'the catalog holds no duplicate key'
);

-- 1. The preset on insert.
select is(
  (select cardinality(enabled_modules) from public.tenants where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  15,
  'a real-estate tenant is created with the whole catalog'
);
select is(
  (select enabled_modules from public.tenants where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  public.modules_for_business_type('software'),
  'a software tenant is created with the sales preset'
);
select ok(
  not exists (select 1 from public.tenants
               where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
                 and 'units' = any (enabled_modules)),
  'a software tenant has no وحدات module'
);
select ok(
  not exists (select 1 from public.tenants
               where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
                 and 'reservations' = any (enabled_modules)),
  'a software tenant has no حجوزات module'
);
select ok(
  not exists (select 1 from public.tenants
               where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
                 and 'projects' = any (enabled_modules)),
  'a software tenant has no مشاريع module'
);
select ok(
  exists (select 1 from public.tenants
           where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
             and 'leads' = any (enabled_modules)),
  'a software tenant keeps الليدز'
);

-- 2. Changing the type re-applies the new preset.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok(
  $$ update public.tenants set business_type = 'education' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'the owner can change the business type'
);
select is(
  (select cardinality(enabled_modules) from public.tenants where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  10,
  'changing to تعليم وتدريب drops the real-estate group'
);
select ok(
  not exists (select 1 from public.tenants
               where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
                 and 'units' = any (enabled_modules)),
  'after the change وحدات is gone for that tenant'
);

-- A type change that carries a module list stores that list, so the settings screen's
-- preview is what lands.
select lives_ok(
  $$ update public.tenants
       set business_type = 'services', enabled_modules = array['reports', 'deals']
     where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'a type change can carry its own module list'
);
select is(
  (select enabled_modules from public.tenants where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  array['reports', 'deals']::text[],
  'the module list sent with the type change is stored as sent'
);

-- 3. A manual toggle wins, and an unrelated update does not re-derive it.
select lives_ok(
  $$ update public.tenants set enabled_modules = array['reports', 'deals', 'units']
       where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'the owner can toggle a module by hand, including one the preset left out'
);
select is(
  (select enabled_modules from public.tenants where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  array['reports', 'deals', 'units']::text[],
  'the hand-picked list is stored as written'
);
select lives_ok(
  $$ update public.tenants set name = 'شركة عقارات مصر' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'an unrelated update is accepted'
);
select is(
  (select enabled_modules from public.tenants where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  array['reports', 'deals', 'units']::text[],
  'an unrelated update leaves the hand-picked list alone'
);

-- 4. The closed sets refuse a typo instead of storing a module that can never appear.
select throws_ok(
  $$ update public.tenants set enabled_modules = array['reports', 'billing']
       where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514', null, 'an unknown module key is refused'
);
select throws_ok(
  $$ update public.tenants set business_type = 'retail'
       where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514', null, 'an unknown business type is refused'
);

-- 5. Tenancy: another tenant's type is not writable, and a sales member cannot change their own.
select is_empty(
  $$ update public.tenants set business_type = 'services'
       where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' returning 1 $$,
  'tenant A owner cannot change tenant B business type'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select is_empty(
  $$ update public.tenants set business_type = 'software'
       where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' returning 1 $$,
  'a sales member cannot change the business type'
);

-- 6. Onboarding writes the preset through create_tenant.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select lives_ok(
  $$ select public.create_tenant('شركة جديدة', 'trading') $$,
  'onboarding creates a tenant with a business type'
);
reset role;
select is(
  (select cardinality(enabled_modules) from public.tenants where name = 'شركة جديدة'),
  10,
  'the tenant created at onboarding starts on its preset'
);
select ok(
  not exists (select 1 from public.tenants
               where name = 'شركة جديدة'
                 and 'projects' = any (enabled_modules)),
  'the tenant created at onboarding has no real-estate group'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select throws_ok(
  $$ select public.create_tenant('شركة تانية', 'retail') $$,
  '22023', null, 'onboarding refuses a business type outside the list'
);

-- 7. Anon sees nothing, as before.
reset role;
set local role anon;
select throws_ok(
  $$ select 1 from public.tenants $$,
  '42501', null, 'anon cannot read tenants'
);

reset role;
select * from finish();
rollback;
