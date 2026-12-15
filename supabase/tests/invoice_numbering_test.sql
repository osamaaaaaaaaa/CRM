-- Numbering, line totals, VAT and immutability. The money rules live in the triggers,
-- so they are tested where they are enforced, not only in the TypeScript helpers.
begin;
select plan(13);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.invoices (id, tenant_id, buyer_name, issue_date, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-15', '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '2026-12-16', '11111111-1111-1111-1111-111111111111'),
  ('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'عميل ب', '2026-12-15', '22222222-2222-2222-2222-222222222222');

-- 1-3. One series per tenant per year, assigned by the database.
select is((select number from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          'INV-2026-0001', 'the first invoice of the year is INV-2026-0001');
select is((select number from public.invoices where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2'),
          'INV-2026-0002', 'the next invoice in the same tenant increments');
select is((select number from public.invoices where id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3'),
          'INV-2026-0001', 'another tenant starts its own series at 0001');

-- 4. A number sent by the client is replaced.
insert into public.invoices (id, tenant_id, number, serial_no, buyer_name, issue_date, created_by)
values ('d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HACK-1', 99, 'عميل أ', '2026-12-17', '11111111-1111-1111-1111-111111111111');
select is((select number from public.invoices where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4'),
          'INV-2026-0003', 'a client-supplied number is replaced by the database');

-- 5. A line total rounds half up: 1001 piastres x 1.5 = 1501.5 -> 1502.
insert into public.invoice_lines (invoice_id, description, quantity_milli, unit_price_minor, position, created_by)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'خدمة', 1500, 1001, 10, '11111111-1111-1111-1111-111111111111');

select is((select line_total_minor from public.invoice_lines
            where invoice_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' and position = 10),
          1502::bigint, 'a fractional quantity rounds the line total half up');

-- 6-8. Subtotal 1835, VAT 14% = 257 (256.9), total 2092.
insert into public.invoice_lines (invoice_id, description, quantity_milli, unit_price_minor, position, created_by)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'بند تاني', 1000, 333, 20, '11111111-1111-1111-1111-111111111111');

select is((select subtotal_minor from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          1835::bigint, 'the subtotal is the sum of the line totals');
select is((select vat_minor from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          257::bigint, 'VAT is 14% of the subtotal, rounded half up');
select is((select total_minor from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          2092::bigint, 'the total is the subtotal plus VAT');

-- 9-10. A discount reduces the VAT base: 1835 - 100 = 1735, VAT 242.9 -> 243, total 1978.
update public.invoices set discount_minor = 100 where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select is((select vat_minor from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          243::bigint, 'VAT is computed on the discounted base');
select is((select total_minor from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
          1978::bigint, 'the total subtracts the discount before adding VAT');

-- 11. Exactly half a piastre rounds up: 25 * 14% = 3.5 -> 4.
insert into public.invoice_lines (invoice_id, description, quantity_milli, unit_price_minor, created_by)
values ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'بند صغير', 1000, 25, '11111111-1111-1111-1111-111111111111');

select is((select vat_minor from public.invoices where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2'),
          4::bigint, 'half a piastre of VAT rounds up');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 12. The number cannot be changed once it exists.
select throws_ok($$ update public.invoices set number = 'INV-2026-9999'
                    where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' $$,
                 '42501', null, 'an invoice number cannot be changed after issue');

-- 13. A discount larger than the subtotal is refused.
select throws_ok($$ update public.invoices set discount_minor = 999999
                    where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2' $$,
                 '23514', null, 'a discount above the subtotal is refused');

reset role;
select * from finish();
rollback;
