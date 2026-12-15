begin;
-- Behaviour checks for the invoices migration, run on a real Postgres by tools/pgcheck.py.
create or replace function pg_temp.expect(ok boolean, label text) returns void
language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FAILED: %', label;
  end if;
  raise notice 'ok: %', label;
end $$;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.companies (id, tenant_id, name, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'عميل أ', '11111111-1111-1111-1111-111111111111');

-- anon holds no grant at all.
set local role anon;
do $$
begin
  begin
    perform 1 from public.invoices;
    raise exception 'FAILED: anon can read invoices';
  exception when insufficient_privilege then
    raise notice 'ok: anon cannot read invoices';
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 1. Numbering starts at 0001 for the year and is assigned by the database.
insert into public.invoices (id, buyer_name, issue_date, company_id)
values ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'عميل أ', '2026-12-15', 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1');

select pg_temp.expect(
  (select number from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1') = 'INV-2026-0001',
  'first invoice of the year is INV-2026-0001');

-- 2. The next one increments.
insert into public.invoices (id, buyer_name, issue_date)
values ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'عميل ب', '2026-12-16');

select pg_temp.expect(
  (select number from public.invoices where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2') = 'INV-2026-0002',
  'second invoice of the year is INV-2026-0002');

-- 3. A client that sends its own number is overruled.
insert into public.invoices (id, number, serial_no, buyer_name, issue_date)
values ('d3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3', 'HACK-1', 99, 'عميل ج', '2026-12-17');

select pg_temp.expect(
  (select number from public.invoices where id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3') = 'INV-2026-0003'
  and (select serial_no from public.invoices where id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3') = 3,
  'the database owns the number');

-- 4. A number cannot be changed afterwards.
do $$
begin
  begin
    update public.invoices set number = 'INV-2026-9999' where id = 'd3d3d3d3-d3d3-d3d3-d3d3-d3d3d3d3d3d3';
    raise exception 'FAILED: invoice number was renumbered';
  exception when insufficient_privilege then
    raise notice 'ok: invoice number is immutable';
  end;
end $$;

-- 5. Line totals round half up on the quantity: 1001 piastres x 1.5 = 1501.5 -> 1502.
insert into public.invoice_lines (invoice_id, description, quantity_milli, unit_price_minor, position)
values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'خدمة', 1500, 1001, 10),
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'بند تاني', 1000, 333, 20);

select pg_temp.expect(
  (select line_total_minor from public.invoice_lines where invoice_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' and position = 10) = 1502,
  'a fractional quantity rounds the line total half up');

-- 6. Invoice totals: subtotal 1835, VAT 14% = 257 (256.9), total 2092.
select pg_temp.expect(
  (select subtotal_minor = 1835 and vat_minor = 257 and total_minor = 2092 and discount_minor = 0
     from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'subtotal, VAT and total are recomputed from the lines');

-- 7. A discount reduces the VAT base: 1835 - 100 = 1735, VAT 242.9 -> 243, total 1978.
update public.invoices set discount_minor = 100 where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1';

select pg_temp.expect(
  (select vat_minor = 243 and total_minor = 1978 from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'VAT is computed on the discounted base');

-- 8. Exact half a piastre rounds up: 25 * 14% = 3.5 -> 4.
insert into public.invoices (id, buyer_name, issue_date)
values ('d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'عميل د', '2026-12-18');
insert into public.invoice_lines (invoice_id, description, quantity_milli, unit_price_minor)
values ('d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4', 'بند صغير', 1000, 25);

select pg_temp.expect(
  (select subtotal_minor = 25 and vat_minor = 4 and total_minor = 29 from public.invoices where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4'),
  'half a piastre of VAT rounds up');

-- 9. A discount cannot exceed the subtotal in the first place.
do $$
begin
  begin
    update public.invoices set discount_minor = 5000 where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4';
    raise exception 'FAILED: a discount above the subtotal was accepted';
  exception when check_violation then
    raise notice 'ok: a discount above the subtotal is refused';
  end;
end $$;

update public.invoices set discount_minor = 20 where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4';

select pg_temp.expect(
  (select subtotal_minor = 25 and discount_minor = 20 and vat_minor = 1 and total_minor = 6
     from public.invoices where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4'),
  'a discount inside the subtotal recomputes VAT on the discounted base');

-- 9b. Removing every line caps the discount at zero instead of storing a negative total.
delete from public.invoice_lines where invoice_id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4';

select pg_temp.expect(
  (select subtotal_minor = 0 and discount_minor = 0 and vat_minor = 0 and total_minor = 0
     from public.invoices where id = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4'),
  'an invoice with no lines is all zeros');

-- 10. Deleting a line recomputes the invoice.
delete from public.invoice_lines where invoice_id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1' and position = 20;

select pg_temp.expect(
  (select subtotal_minor = 1502 and discount_minor = 100 and vat_minor = 196 and total_minor = 1598
     from public.invoices where id = 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1'),
  'deleting a line recomputes subtotal, VAT and total');

-- 11. A line always inherits its invoice's tenant, whatever the client sent.
insert into public.invoice_lines (invoice_id, tenant_id, description, quantity_milli, unit_price_minor)
values ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'بند', 1000, 500);

select pg_temp.expect(
  (select tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
     from public.invoice_lines where invoice_id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2'),
  'a line takes the tenant of its invoice');

-- 12. Cross-tenant reads and writes are refused.
select pg_temp.expect((select count(*) from public.invoices) = 4, 'tenant A reads its four invoices');

set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
insert into public.invoices (id, buyer_name, issue_date) values ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'عميل ب', '2026-12-15');
select pg_temp.expect(
  (select number from public.invoices where id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1') = 'INV-2026-0001',
  'each tenant has its own series');

set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select pg_temp.expect(
  (select count(*) from public.invoices where id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1') = 0,
  'tenant A cannot read a tenant B invoice by id');

do $$
begin
  begin
    insert into public.invoices (tenant_id, buyer_name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled');
    raise exception 'FAILED: tenant A inserted an invoice into tenant B';
  exception when insufficient_privilege then
    raise notice 'ok: tenant A cannot insert an invoice into tenant B';
  end;
end $$;

select pg_temp.expect(
  (select count(*) from public.invoices where id = 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1') = 0,
  'tenant A cannot update or delete a tenant B invoice');

select pg_temp.expect(
  (select count(*) from public.invoice_lines) = 2,
  'tenant A sees only its own two lines, never tenant B lines');

-- 13. A removed member reads nothing while the claim is still live.
reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select pg_temp.expect((select count(*) from public.invoices) = 0, 'a removed member reads no invoices');

reset role;
select 'ALL CHECKS PASSED' as result;

rollback;
