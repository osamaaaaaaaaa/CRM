-- Role enforcement in the database, and the append-only audit log.
--
-- One tenant, five members, one role each. Nearly every assertion is a write attempt made
-- through the API as that role: the point of the slice is that the role decides, not the
-- screen, and that a `security definer` RPC is not a way around it.
begin;
select plan(51);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'admin-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'sales-a@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'support-a@example.com'),
  ('66666666-6666-6666-6666-666666666666', 'viewer-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner',   'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'admin',   'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'sales',   'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '55555555-5555-5555-5555-555555555555', 'support', 'active'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '66666666-6666-6666-6666-666666666666', 'viewer',  'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner',   'active');

insert into public.pipeline_stages (id, tenant_id, name, position, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مرحلة أ', 10, '11111111-1111-1111-1111-111111111111');

insert into public.leads (id, tenant_id, name, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد أ', '11111111-1111-1111-1111-111111111111');

insert into public.contacts (id, tenant_id, name, created_by) values
  ('b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'جهة أ', '11111111-1111-1111-1111-111111111111');

insert into public.deals (id, tenant_id, title, stage_id, amount_minor, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة أ', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 500000, '11111111-1111-1111-1111-111111111111');

insert into public.invoices (id, tenant_id, buyer_name, issue_date, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-15', '11111111-1111-1111-1111-111111111111');

insert into public.projects (id, tenant_id, name, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مشروع أ', '11111111-1111-1111-1111-111111111111');

insert into public.units (id, tenant_id, project_id, code, price_minor, created_by) values
  ('d7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'U-1', 1200000, '11111111-1111-1111-1111-111111111111');

insert into public.unit_photos (id, tenant_id, unit_id, path, created_by) values
  ('a9a9a9a9-a9a9-a9a9-a9a9-a9a9a9a9a9a9', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7', 'u1/a.jpg', '11111111-1111-1111-1111-111111111111');

-- The seed above was written by the migration role, so it has no actor. The log the tests
-- below read starts empty: it records people, not fixtures.
alter table public.activity_log disable trigger activity_log_append_only;
delete from public.activity_log;
alter table public.activity_log enable trigger activity_log_append_only;

-- ---------------------------------------------------------------------------------------
-- viewer: read only, on every table, through the API and through the RPCs
-- ---------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select throws_ok(
  $$ insert into public.leads (name) values ('ليد مشاهد') $$,
  '42501', null, 'a viewer cannot insert a lead');

select throws_ok(
  $$ insert into public.invoices (buyer_name) values ('عميل مشاهد') $$,
  '42501', null, 'a viewer cannot insert an invoice');

select is_empty(
  $$ update public.leads set name = 'changed' where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1 $$,
  'a viewer cannot update a lead');

select is_empty(
  $$ delete from public.leads where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1 $$,
  'a viewer cannot delete a lead');

select is_empty(
  $$ update public.units set price_minor = 1 where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7' returning 1 $$,
  'a viewer cannot change a unit');

select is_empty(
  $$ delete from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' returning 1 $$,
  'a viewer cannot delete an invoice');

-- A policy does not follow the caller into a security definer function, so the RPCs are the
-- reason the guard trigger exists. Both of these write as their owner, not as the viewer.
select throws_ok(
  $$ select public.convert_lead_to_contact('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', true, false, null, 0) $$,
  '42501', null, 'a viewer cannot write through the lead conversion RPC');

select throws_ok(
  $$ select public.create_payment_plan('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 300000, 0, 3, 'monthly', '2026-12-20', 1400, null, null, null) $$,
  '42501', null, 'a viewer cannot write a payment plan through the RPC');

select is(
  (select count(*) from public.leads), 1::bigint,
  'a viewer still reads the tenant records');

select is(
  (select count(*) from public.activity_log), 0::bigint,
  'a viewer sees nothing in the activity log');

select throws_ok(
  $$ insert into public.activity_log (tenant_id, table_name, record_id, action)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'leads', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'insert') $$,
  '42501', null, 'no client role can write a log row by hand');

reset role;

-- The policy on its own, with the guard trigger taken out of the way for one statement.
alter table public.leads disable trigger leads_role_guard;
set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';

select throws_ok(
  $$ insert into public.leads (name) values ('بدون حارس') $$,
  '42501', null, 'the insert policy alone refuses a viewer');

reset role;
alter table public.leads enable trigger leads_role_guard;

-- ---------------------------------------------------------------------------------------
-- support: writes the business record, never the money
-- ---------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"support"}}';

select lives_ok(
  $$ insert into public.contacts (name) values ('جهة الدعم') $$,
  'support can add a contact');

with u as (
  update public.contacts set name = 'جهة الدعم ٢'
   where id = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1' returning 1
)
select is((select count(*) from u), 1::bigint, 'support can update a contact');

with u as (
  update public.units set status = 'reserved'
   where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7' returning 1
)
select is((select count(*) from u), 1::bigint, 'support can change a unit status');

select throws_ok(
  $$ update public.units set price_minor = 100 where id = 'd7d7d7d7-d7d7-d7d7-d7d7-d7d7d7d7d7d7' $$,
  '42501', null, 'support cannot change a unit price');

select throws_ok(
  $$ update public.leads set amount_minor = 500000 where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' $$,
  '42501', null, 'support cannot put an amount on a lead');

select throws_ok(
  $$ insert into public.leads (name, amount_minor) values ('ليد بمبلغ', 1000) $$,
  '42501', null, 'support cannot create a lead that carries an amount');

select throws_ok(
  $$ insert into public.invoices (buyer_name) values ('عميل الدعم') $$,
  '42501', null, 'support cannot insert an invoice');

select is_empty(
  $$ update public.invoices set buyer_name = 'changed'
     where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' returning 1 $$,
  'support cannot update an invoice');

select is_empty(
  $$ update public.deals set amount_minor = 1 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' returning 1 $$,
  'support cannot update a deal');

select throws_ok(
  $$ select public.create_payment_plan('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 300000, 0, 3, 'monthly', '2026-12-20', 1400, null, null, null) $$,
  '42501', null, 'support cannot write a payment plan through the RPC');

reset role;

-- ---------------------------------------------------------------------------------------
-- sales: writes both, and is the role the audit assertions below run as
-- ---------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';

select lives_ok(
  $$ insert into public.leads (name, amount_minor) values ('ليد المبيعات', 250000) $$,
  'sales can add a lead with an amount');

with u as (
  update public.invoices set buyer_name = 'عميل أ المعدل'
   where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' returning 1
)
select is((select count(*) from u), 1::bigint, 'sales can update an invoice');

with u as (
  update public.deals set amount_minor = 600000
   where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' returning 1
)
select is((select count(*) from u), 1::bigint, 'sales can update a deal amount');

select lives_ok(
  $$ insert into public.projects (name) values ('مشروع المبيعات') $$,
  'sales can add a project');

with d as (
  delete from public.contacts where name = 'جهة الدعم' returning 1
)
select is((select count(*) from d), 1::bigint, 'sales can delete a contact');

reset role;

-- ---------------------------------------------------------------------------------------
-- admin: the same pen as the owner
-- ---------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"admin"}}';

with u as (
  update public.leads set priority = 'high'
   where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1
)
select is((select count(*) from u), 1::bigint, 'an admin can update a lead');

select is(
  (select count(*) from public.activity_log), 9::bigint,
  'an admin reads the activity log');

reset role;

-- ---------------------------------------------------------------------------------------
-- the log itself
-- ---------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select is(
  (select action from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  'update', 'the invoice update was logged');

select is(
  (select actor_email from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  'sales-a@example.com', 'the log names who did it');

select is(
  (select actor_role from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  'sales', 'the log records the role the write was made with');

select is(
  (select before_values ->> 'buyer_name' from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  'عميل أ', 'the log keeps the value before the change');

select is(
  (select after_values ->> 'buyer_name' from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  'عميل أ المعدل', 'the log keeps the value after the change');

select is(
  (select changed_fields from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  array['buyer_name'], 'the log lists the fields that changed, and only those');

select is(
  (select before_values ? 'total_minor' from public.activity_log
    where table_name = 'invoices' and record_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'
    order by id limit 1),
  false, 'a field that did not change is not stored');

select is(
  (select action from public.activity_log where table_name = 'leads' order by id limit 1),
  'insert', 'an insert is logged');

select is(
  (select after_values ->> 'name' from public.activity_log where table_name = 'leads' order by id limit 1),
  'ليد المبيعات', 'an insert keeps the row it wrote');

select is(
  (select before_values from public.activity_log where table_name = 'leads' order by id limit 1),
  null::jsonb, 'an insert has nothing before it');

select is(
  (select action from public.activity_log
    where table_name = 'contacts' and action = 'delete' order by id limit 1),
  'delete', 'a delete is logged');

select is(
  (select before_values ->> 'name' from public.activity_log
    where table_name = 'contacts' and action = 'delete' order by id limit 1),
  'جهة الدعم', 'a delete keeps the row it removed');

select is(
  (select count(*) from public.activity_log where table_name = 'units' and action = 'update'),
  1::bigint, 'the support status change was logged');

select is(
  (select actor_role from public.activity_log where table_name = 'units' order by id limit 1),
  'support', 'the log records a support write as support');

select is(
  (select after_values ->> 'status' from public.activity_log where table_name = 'units' order by id limit 1),
  'reserved', 'the log keeps the new unit status');

-- A write that changes nothing is not an event. unit_photos carries no updated_at, so an
-- identical update really changes no field at all.
with u as (
  update public.unit_photos set path = 'u1/a.jpg'
   where id = 'a9a9a9a9-a9a9-a9a9-a9a9-a9a9a9a9a9a9' returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner can still write');

select is(
  (select count(*) from public.activity_log where table_name = 'unit_photos'),
  0::bigint, 'a write that changed nothing wrote no log row');

select is(
  (select count(*) from public.activity_log_actors()), 3::bigint,
  'the person filter lists every member who wrote');

reset role;

-- Append-only: not even a role that owns the table can rewrite history.
select throws_ok(
  $$ update public.activity_log set actor_email = 'someone@else.com'
     where id = (select min(id) from public.activity_log) $$,
  '42501', null, 'the log cannot be updated');

select throws_ok(
  $$ delete from public.activity_log where id = (select min(id) from public.activity_log) $$,
  '42501', null, 'the log cannot be deleted');

-- Tenant B's owner sees none of it.
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';

select is(
  (select count(*) from public.activity_log), 0::bigint,
  'another tenant reads none of the log');

select is(
  (select count(*) from public.activity_log_actors()), 0::bigint,
  'another tenant reads no actors');

reset role;

select * from finish();
rollback;
