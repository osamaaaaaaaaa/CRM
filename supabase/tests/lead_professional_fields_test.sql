-- Professional lead fields: defaults, checks, and tenant behaviour unchanged.
begin;
select plan(6);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com');
insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a');
insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active');
insert into public.projects (id, tenant_id, name, developer, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'مشروع أ', 'مطور أ', '11111111-1111-1111-1111-111111111111');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

insert into public.leads (name, campaign_name, interested_project_id, purpose,
  purchase_timeline, heat, payment_method, down_payment_minor,
  monthly_installment_minor, preferred_contact, preferred_contact_time,
  residence_country, nationality)
values ('ليد محترف', 'حملة الصيف', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1',
  'investment', 'within_3_months', 'hot', 'installments', 50000000,
  2500000, 'whatsapp', 'evening', 'السعودية', 'مصري');

select is((select heat from public.leads where name = 'ليد محترف'), 'hot',
  'heat is stored');
select is((select campaign_name from public.leads where name = 'ليد محترف'), 'حملة الصيف',
  'campaign is stored');

insert into public.leads (name) values ('ليد بسيط');
select is((select heat from public.leads where name = 'ليد بسيط'), 'warm',
  'heat defaults to warm for a plain lead');
select is((select purpose from public.leads where name = 'ليد بسيط'), null,
  'purpose stays null when not qualified yet');

select throws_ok(
  $$ insert into public.leads (name, heat) values ('ليد غلط', 'burning') $$,
  '23514', null, 'an unknown heat value is refused');
select throws_ok(
  $$ insert into public.leads (name, down_payment_minor) values ('ليد غلط', -1) $$,
  '23514', null, 'a negative down payment is refused');

reset role;
select * from finish();
rollback;
