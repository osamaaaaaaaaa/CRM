-- Numbering, line totals, VAT, the immutability rules and the conversion into an invoice.
-- The money rules live in the triggers, so they are tested where they are enforced.
begin;
select plan(22);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.quotations (id, tenant_id, buyer_name, issue_date, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-15', '11111111-1111-1111-1111-111111111111'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-16', '11111111-1111-1111-1111-111111111111'),
  ('f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'عميل ب', '2026-12-15', '22222222-2222-2222-2222-222222222222');

-- 1-3. One series per tenant per year, assigned by the database.
select is((select number from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          'QTN-2026-0001', 'the first quotation of the year is QTN-2026-0001');
select is((select number from public.quotations where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2'),
          'QTN-2026-0002', 'the next quotation in the same tenant increments');
select is((select number from public.quotations where id = 'f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3'),
          'QTN-2026-0001', 'another tenant starts its own series at 0001');

-- 4. A number sent by the client is replaced.
insert into public.quotations (id, tenant_id, number, serial_no, buyer_name, issue_date, created_by)
values ('f4f4f4f4-f4f4-f4f4-f4f4-f4f4f4f4f4f4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HACK-1', 99, 'عميل أ', '2026-12-17', '11111111-1111-1111-1111-111111111111');
select is((select number from public.quotations where id = 'f4f4f4f4-f4f4-f4f4-f4f4-f4f4f4f4f4f4'),
          'QTN-2026-0003', 'a client-supplied number is replaced by the database');

-- 5. A line total rounds half up: 1001 piastres x 1.5 = 1501.5 -> 1502.
insert into public.quotation_lines
  (quotation_id, description, quantity_milli, unit_price_minor, position, created_by)
values ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'خدمة', 1500, 1001, 10,
        '11111111-1111-1111-1111-111111111111');

select is((select line_total_minor from public.quotation_lines
            where quotation_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' and position = 10),
          1502::bigint, 'a fractional quantity rounds the line total half up');

-- 6-8. Subtotal 1835, VAT 14% = 257 (256.9), total 2092.
insert into public.quotation_lines
  (quotation_id, description, quantity_milli, unit_price_minor, position, created_by)
values ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'بند تاني', 1000, 333, 20,
        '11111111-1111-1111-1111-111111111111');

select is((select subtotal_minor from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          1835::bigint, 'the subtotal is the sum of the line totals');
select is((select vat_minor from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          257::bigint, 'VAT is 14% of the subtotal, rounded half up');
select is((select total_minor from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          2092::bigint, 'the total is the subtotal plus VAT');

-- 9-10. A discount reduces the VAT base: 1835 - 100 = 1735, VAT 242.9 -> 243, total 1978.
update public.quotations set discount_minor = 100 where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';

select is((select vat_minor from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          243::bigint, 'VAT is computed on the discounted base');
select is((select total_minor from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          1978::bigint, 'the total subtracts the discount before adding VAT');

-- 11. Exactly half a piastre rounds up: 25 * 14% = 3.5 -> 4.
insert into public.quotation_lines
  (quotation_id, description, quantity_milli, unit_price_minor, created_by)
values ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'بند صغير', 1000, 25,
        '11111111-1111-1111-1111-111111111111');

select is((select vat_minor from public.quotations where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2'),
          4::bigint, 'half a piastre of VAT rounds up');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 12. The number cannot be changed once it exists.
select throws_ok($$ update public.quotations set number = 'QTN-2026-9999'
                    where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' $$,
                 '42501', null, 'a quotation number cannot be changed after issue');

-- 13. A discount larger than the subtotal is refused.
select throws_ok($$ update public.quotations set discount_minor = 999999
                    where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' $$,
                 '23514', null, 'a discount above the subtotal is refused');

-- 14. A quotation the customer has not accepted cannot become an invoice.
select throws_ok($$ select public.convert_quotation_to_invoice('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2') $$,
                 '22023', 'quotation_not_accepted',
                 'a draft quotation is not converted');

-- 15. Accepting it and converting produces an invoice with the same lines and money.
update public.quotations set status = 'accepted' where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';

select public.convert_quotation_to_invoice('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1');

select is((select count(*) from public.invoices where id = (
             select invoice_id from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1')),
          1::bigint, 'converting creates one invoice and links it to the quotation');

select is((select number from public.invoices where id = (
             select invoice_id from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1')),
          'INV-2026-0001', 'the invoice gets its own number from the invoice series');

select is((select total_minor from public.invoices where id = (
             select invoice_id from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1')),
          1978::bigint, 'the invoice total equals the quotation total');

select is((select count(*) from public.invoice_lines where invoice_id = (
             select invoice_id from public.quotations where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1')),
          2::bigint, 'every quotation line becomes an invoice line');

-- 16. The same quotation cannot produce a second invoice.
select throws_ok($$ select public.convert_quotation_to_invoice('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1') $$,
                 '22023', 'quotation_already_converted',
                 'a converted quotation is not converted twice');

-- 17. A converted quotation cannot be moved back out of accepted or deleted.
select throws_ok($$ update public.quotations set status = 'sent'
                    where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' $$,
                 '42501', null, 'a converted quotation stays accepted');

select throws_ok($$ delete from public.quotations
                    where id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' $$,
                 '42501', null, 'a converted quotation cannot be deleted');

-- 18. A quotation in another tenant is invisible to this member, even by id.
select throws_ok($$ select public.convert_quotation_to_invoice('f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3') $$,
                 '22023', 'quotation_not_found',
                 'a tenant B quotation cannot be converted by tenant A');

select * from finish();
rollback;
