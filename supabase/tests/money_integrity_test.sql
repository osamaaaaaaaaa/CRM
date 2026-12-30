-- Money integrity: overpayment, void with payments, locked amounts,
-- and collections that count partial payments at balance.
begin;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com');
insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a');
insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

insert into public.invoices (id, tenant_id, buyer_name, issue_date, due_date, vat_rate_bp, created_by)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'عميل أ', '2026-12-01', '2026-12-10', 0, '11111111-1111-1111-1111-111111111111');
insert into public.invoice_lines (tenant_id, invoice_id, description, quantity_milli, unit_price_minor, created_by)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1',
        'عمولة', 1000, 100000, '11111111-1111-1111-1111-111111111111');
update public.invoices set status = 'sent'
 where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

insert into public.invoice_payments (invoice_id, amount_minor, recorded_by)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 40000,
        '11111111-1111-1111-1111-111111111111');

select is((select status from public.invoices
            where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'partially_paid', 'a partial payment marks the invoice partially paid');

select is((public.collections_totals('2026-12-20') ->> 'outstandingMinor')::bigint,
  60000::bigint, 'collections outstanding is the balance, not the total');
select is((public.collections_totals('2026-12-20') ->> 'collectedMinor')::bigint,
  40000::bigint, 'collections collected includes partial receipts');
select is((select outstanding_minor from public.collections_customers('2026-12-20')),
  60000::bigint, 'customer debt row shows the balance after partial payment');

select throws_ok(
  $$ insert into public.invoice_payments (invoice_id, amount_minor, recorded_by)
     values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 60001,
             '11111111-1111-1111-1111-111111111111') $$,
  '22023', null, 'a payment past the invoice total is refused');

select throws_ok(
  $$ select public.void_invoice('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'غلط في الفاتورة') $$,
  '22023', null, 'voiding an invoice with payments is refused');
select throws_ok(
  $$ update public.invoices set status = 'void', void_reason = 'غلط في الفاتورة'
      where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' $$,
  '22023', null, 'direct void update with payments is refused too');

select throws_ok(
  $$ update public.invoices set discount_minor = 10000
      where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' $$,
  '22023', null, 'amounts are locked once a payment exists');

insert into public.invoice_payments (invoice_id, amount_minor, recorded_by)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 60000,
        '11111111-1111-1111-1111-111111111111');
select is((select status from public.invoices
            where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'paid', 'paying the balance marks the invoice paid');
select is((public.collections_totals('2026-12-20') ->> 'outstandingMinor')::bigint,
  0::bigint, 'nothing is outstanding after full payment');

reset role;
select * from finish();
rollback;
