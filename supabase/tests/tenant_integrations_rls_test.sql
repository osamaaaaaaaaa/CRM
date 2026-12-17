begin;
select plan(17);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'platform@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.platform_admins (user_id) values ('44444444-4444-4444-4444-444444444444');

-- Two connected integrations, one per tenant, written the way the edge function writes
-- them: as the service role, with the tenant named explicitly.
insert into public.tenant_integrations
  (id, tenant_id, provider, status, config, secret_hints, last_ok_at) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'whatsapp', 'connected', '{"phone_number_id":"111"}'::jsonb, '{"token":"…a1b2"}'::jsonb, now()),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'paymob', 'connected', '{"integration_id":"222"}'::jsonb, '{"api_key":"…c3d4"}'::jsonb, now());

insert into public.tenant_integration_secrets (integration_id, tenant_id, secrets) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '{"token":"EAAG-secret-a"}'::jsonb),
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   '{"api_key":"paymob-secret-b"}'::jsonb);

insert into public.integration_events (tenant_id, integration_id, kind, status, message) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
   'test', 'ok', 'connected'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
   'test', 'ok', 'connected');

insert into public.whatsapp_messages
  (tenant_id, integration_id, direction, status, wamid, phone, body) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
   'outbound', 'sent', 'wamid-a', '+201000000001', 'عرض السعر'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
   'inbound', 'received', 'wamid-b', '+201000000002', 'تمام');

insert into public.invoices (id, tenant_id, number, serial_year, serial_no, created_by) values
  ('a1a1a1a1-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'INV-A-1', 2026, 1, '11111111-1111-1111-1111-111111111111'),
  ('b1b1b1b1-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'INV-B-1', 2026, 1, '22222222-2222-2222-2222-222222222222');

insert into public.payment_requests
  (tenant_id, integration_id, invoice_id, provider, amount_minor, reference) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
   'a1a1a1a1-0000-0000-0000-000000000001', 'paymob', 250000, 'PAY-A-0001'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
   'b1b1b1b1-0000-0000-0000-000000000001', 'paymob', 900000, 'PAY-B-0001');

insert into public.eta_documents (tenant_id, integration_id, invoice_id, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
   'a1a1a1a1-0000-0000-0000-000000000001', 'submitted'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1',
   'b1b1b1b1-0000-0000-0000-000000000001', 'submitted');

-- 1-2. anon holds no grant on either table, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.tenant_integrations $$, '42501', null,
                 'anon cannot read tenant_integrations');
select throws_ok($$ select 1 from public.tenant_integration_secrets $$, '42501', null,
                 'anon cannot read the secrets table');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 3-4. The owner reads exactly their own integration state, and nothing from tenant B.
select results_eq($$ select provider from public.tenant_integrations $$, array['whatsapp'],
                  'the owner reads their own integration row');
select is_empty($$ select 1 from public.tenant_integrations
                    where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1' $$,
                'the owner cannot read another tenant integration');

-- 5-7. No client writes: the function is the only writer.
select throws_ok($$ insert into public.tenant_integrations (tenant_id, provider)
                     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eta') $$,
                 '42501', null, 'authenticated cannot insert an integration');
select throws_ok($$ update public.tenant_integrations set status = 'connected' $$,
                 '42501', null, 'authenticated cannot update an integration');
select throws_ok($$ delete from public.tenant_integrations $$,
                 '42501', null, 'authenticated cannot delete an integration');

-- 8. The keys are invisible to the browser even for its own tenant.
select throws_ok($$ select 1 from public.tenant_integration_secrets $$, '42501', null,
                 'authenticated cannot read the secrets table, not even its own');

-- 9-10. The attempt log is the owner's and the admin's.
select results_eq($$ select message from public.integration_events $$, array['connected'],
                  'the owner reads the events of their own tenant');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select is_empty($$ select 1 from public.integration_events $$,
                'a sales member cannot read the integration log');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 11-14. The records the features produce are tenant-scoped the same way.
select results_eq($$ select phone from public.whatsapp_messages $$, array['+201000000001'],
                  'the owner reads their own WhatsApp messages');
select is_empty($$ select 1 from public.whatsapp_messages where wamid = 'wamid-b' $$,
                'the owner cannot read another tenant WhatsApp message');
select results_eq($$ select reference from public.payment_requests $$, array['PAY-A-0001'],
                  'the owner reads their own payment requests');
select is_empty($$ select 1 from public.eta_documents
                    where invoice_id = 'b1b1b1b1-0000-0000-0000-000000000001' $$,
                'the owner cannot read another tenant e-invoice');

-- 15. The console above the tenants is for the platform admin only.
select throws_ok($$ select 1 from public.platform_integration_states() $$, '42501', null,
                 'a tenant owner cannot read the platform integration states');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{}}';

-- 16. The platform admin sees the state, and the function returns no config and no key.
select results_eq(
  $$ select provider || ':' || status from public.platform_integration_states()
      order by tenant_id, provider $$,
  array['whatsapp:connected', 'paymob:connected'],
  'the platform admin reads every tenant state');
reset role;

-- 17. The service role reaches the keys, which is how the function reads them.
select lives_ok($$ update public.tenant_integration_secrets set secrets = '{"token":"rotated"}'
                     where integration_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' $$,
                'the service role can rotate a stored key');

select * from finish();
rollback;
