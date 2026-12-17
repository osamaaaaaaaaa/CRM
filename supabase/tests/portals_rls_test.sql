-- Portal connections, the credentials behind them, and the unit listings.
--
-- The point of the slice: a portal key belongs to one tenant, no browser can read it
-- back, only that tenant's owner or admin can set it, and one tenant can never reach
-- another tenant's connection or listings.
begin;
select plan(12);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'sales-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.projects (id, tenant_id, name, created_by) values
  ('90909090-9090-9090-9090-909090909090', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مشروع أ', '11111111-1111-1111-1111-111111111111');

insert into public.units (id, tenant_id, project_id, code, created_by) values
  ('81818181-8181-8181-8181-818181818181', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '90909090-9090-9090-9090-909090909090', 'A-101', '11111111-1111-1111-1111-111111111111');

-- The owner of tenant A connects a portal through the RPC, as the browser would.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok(
  $$ select public.connect_portal('property_finder', 'pf-key-1', 'pf-secret-1', 'agency@example.com') $$,
  'the tenant owner connects a portal'
);
select results_eq(
  $$ select state from public.portal_connections where portal = 'property_finder' $$,
  array['connected'],
  'the connection row flips to connected'
);
select throws_ok(
  $$ select 1 from public.portal_credentials $$,
  '42501',
  null,
  'even the owner cannot read the stored key from the browser'
);
reset role;

-- The key is there for the server side.
select results_eq(
  $$ select api_key from public.portal_credentials where portal = 'property_finder' $$,
  array['pf-key-1'],
  'the server side can read the key that was stored'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select results_eq(
  $$ select portal from public.portal_connections $$,
  array['property_finder'],
  'a sales member sees the connection state'
);
select throws_ok(
  $$ select public.connect_portal('olx', 'x', null, null) $$,
  '42501',
  null,
  'a sales member cannot set a key'
);
select throws_ok(
  $$ select public.disconnect_portal('property_finder') $$,
  '42501',
  null,
  'a sales member cannot disconnect a portal'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is_empty(
  $$ select 1 from public.portal_connections $$,
  'tenant B reads none of tenant A connections'
);
select throws_ok(
  $$ insert into public.unit_listings (tenant_id, unit_id, portal) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '81818181-8181-8181-8181-818181818181', 'olx') $$,
  '42501',
  null,
  'tenant B cannot write a listing on tenant A unit'
);
reset role;

-- Disconnecting drops the secret in the same breath as the state.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok(
  $$ select public.disconnect_portal('property_finder') $$,
  'the owner disconnects the portal'
);
select results_eq(
  $$ select state from public.portal_connections where portal = 'property_finder' $$,
  array['not_connected'],
  'the connection row goes back to not connected'
);
reset role;

select is_empty(
  $$ select 1 from public.portal_credentials where portal = 'property_finder' $$,
  'disconnecting left no key behind'
);

-- A listing is ordinary tenant data: the owner writes it, RLS keeps it in the tenant.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok(
  $$ insert into public.unit_listings (unit_id, portal, state) values ('81818181-8181-8181-8181-818181818181', 'olx', 'pending') $$,
  'the owner queues a listing for a portal that is not connected'
);
reset role;

select * from finish();
rollback;
