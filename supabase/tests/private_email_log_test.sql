begin;
select plan(21);

insert into auth.users (id,email) values
  ('11111111-1111-4111-8111-111111111111','mailbox-owner@example.test'),
  ('22222222-2222-4222-8222-222222222222','tenant-admin@example.test'),
  ('33333333-3333-4333-8333-333333333333','other-owner@example.test'),
  ('44444444-4444-4444-8444-444444444444','same-tenant-owner@example.test');
insert into public.tenants (id,name,slug) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Mail A','mail-a'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Mail B','mail-b');
insert into public.memberships (tenant_id,user_id,role,status) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','sales','active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','admin','active'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','33333333-3333-4333-8333-333333333333','owner','active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','owner','active');
insert into public.leads(id,tenant_id,name,email,created_by) values
  ('aaaaaaaa-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Lead A','customer@example.test','11111111-1111-4111-8111-111111111111'),
  ('bbbbbbbb-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Lead B','customer@example.test','33333333-3333-4333-8333-333333333333');
insert into public.mail_connect_attempts (tenant_id,user_id,nonce,verifier,expires_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','test only',now()+interval '5 minutes'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','33333333-3333-4333-8333-333333333333','ffffffff-ffff-4fff-8fff-ffffffffffff','test only',now()+interval '5 minutes');
select lives_ok($$select public.mail_store_connection('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','personal@gmail.example','{}','synthetic-ciphertext',null,null,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$$,
  'connection persists atomically with an unused same-user attempt');
select throws_ok($$select public.mail_store_connection('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','personal@gmail.example','{}','synthetic-ciphertext',null,null,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$$,
  '42501', null, 'used attempt cannot be replayed');
select throws_ok($$select public.mail_store_connection('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','33333333-3333-4333-8333-333333333333','personal@gmail.example','{}','synthetic-ciphertext',null,null,'ffffffff-ffff-4fff-8fff-ffffffffffff')$$,
  '23505', null, 'same mailbox cannot be bound to another company member');
insert into public.mail_record_watches(tenant_id,user_id,account_id,lead_id,address)
  select tenant_id,user_id,id,'aaaaaaaa-1111-4111-8111-111111111111','customer@example.test' from public.email_accounts;
insert into public.mail_record_messages(tenant_id,user_id,account_id,lead_id,address,mailbox,provider_id,sender,recipient,subject,body,message_at)
  select tenant_id,user_id,id,'aaaaaaaa-1111-4111-8111-111111111111','customer@example.test',address,'fixture-message','customer@example.test',address,'Private thread','Private body',now() from public.email_accounts;
select throws_ok($$insert into public.mail_record_messages(tenant_id,user_id,account_id,lead_id,address,mailbox,provider_id,sender,recipient,subject,body,message_at)
  select tenant_id,user_id,id,'bbbbbbbb-1111-4111-8111-111111111111','customer@example.test',address,'second-test','customer@example.test',address,'Cross-tenant','Refused body',now() from public.email_accounts$$,
  '42501',null,'service-side mail writes cannot attach to a record in another company');
insert into public.activities(id,tenant_id,kind,subject,description,created_by) values
  ('aaaaaaaa-aaaa-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','email','Legacy private subject','Legacy private body','11111111-1111-4111-8111-111111111111'),
  ('aaaaaaaa-aaaa-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','note','Ordinary note','Team detail','11111111-1111-4111-8111-111111111111');
insert into public.activity_log(tenant_id,table_name,record_id,action,after_values) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','activities','aaaaaaaa-aaaa-4111-8111-111111111111','insert','{"kind":"email","description":"Legacy private body"}'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','activities','aaaaaaaa-aaaa-4111-8111-111111111111','update','{"description":"Changed private body"}'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','activities','aaaaaaaa-aaaa-4222-8222-222222222222','insert','{"kind":"note","description":"Team detail"}');

set local role anon;
select throws_ok($$select body from public.mail_record_messages$$,'42501',null,'anon cannot access mail');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","tenant_role":"admin"}}';
select is_empty($$select 1 from public.mail_record_messages$$,'a same-company admin cannot see private mail');
select is_empty($$select 1 from public.email_accounts$$,'a same-company admin cannot see the mailbox connection');
select is_empty($$select 1 from public.activities where kind='email'$$,'a same-company admin cannot see legacy email activity');
select results_eq($$select after_values->>'description' from public.activity_log where table_name='activities'$$,array['Team detail'],'audit keeps ordinary notes but does not disclose private legacy mail or partial edits');
select throws_ok($$select * from public.email_credentials$$,'42501',null,'a CRM admin cannot read provider credentials');
select throws_ok($$select * from public.mail_record_watches$$,'42501',null,'a CRM admin cannot read watch state');
select throws_ok($$select public.mail_claim_watches()$$,'42501',null,'a CRM admin cannot initiate background mailbox access');
set local request.jwt.claims = '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$select 1 from public.mail_record_messages$$,'the company owner cannot see a teammate private mail');
set local request.jwt.claims = '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is_empty($$select 1 from public.mail_record_messages$$,'another tenant starts empty even with the same contact email');
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select results_eq($$select body from public.mail_record_messages$$,array['Private body'],'mail owner reads their own private record history');
select throws_ok($$update public.mail_record_messages set body='changed'$$,'42501',null,'the browser cannot alter logged provider messages');
reset role;
select ok((select public.mail_drop_connection(a.tenant_id,a.user_id,a.id,c.token_version) from public.email_accounts a join public.email_credentials c on c.account_id=a.id),'disconnect succeeds for the current credential');
select is_empty($$select 1 from public.email_credentials$$,'disconnect removes access and refresh tokens');
select is_empty($$select 1 from public.mail_claim_watches()$$,'disconnected mail is never scheduled');
set local role authenticated;
select results_eq($$select subject from public.mail_record_messages$$,array['Private thread'],'mail history stays private and readable after disconnect');
reset role;
update public.memberships set status='removed' where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
select is_empty($$select 1 from public.mail_record_messages$$,'a removed member cannot read private mail using stale tenant claims');
select * from finish();
rollback;
