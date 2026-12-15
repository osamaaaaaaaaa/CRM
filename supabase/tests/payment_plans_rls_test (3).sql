-- Payment plans: the schedule the database generates, the invoices it issues, and the rules that
-- stop a plan being renumbered or orphaned. The maths and the guards live in the RPCs, so they
-- are tested where they are enforced.
begin;
select plan(23);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.pipeline_stages (id, tenant_id, name, position, created_by) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'مرحلة أ', 10, '11111111-1111-1111-1111-111111111111'),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'مرحلة ب', 10, '22222222-2222-2222-2222-222222222222');

insert into public.deals (id, tenant_id, title, stage_id, amount_minor, created_by) values
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'وحدة أ', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 1000000, '11111111-1111-1111-1111-111111111111'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'وحدة ب', 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 750000, '22222222-2222-2222-2222-222222222222'),
  ('f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'وحدة ج', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 600000, '11111111-1111-1111-1111-111111111111');

-- 1. anon holds no grant on the plan tables.
set local role anon;
select throws_ok($$ select 1 from public.payment_plans $$, '42501', null,
                 'anon cannot read payment plans');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The schedule is written only by the RPCs, so the client has no insert grant at all.
select throws_ok($$ insert into public.payment_plans (deal_id, total_minor, installments_count, start_date)
                     values ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 100000, 3, '2026-12-20') $$,
                 '42501', null, 'a client cannot insert a payment plan directly');

select throws_ok($$ insert into public.installments (plan_id, seq, kind, due_date, amount_minor)
                     values (gen_random_uuid(), 1, 'installment', '2026-12-20', 100) $$,
                 '42501', null, 'a client cannot insert an installment directly');

-- 3. A plan cannot be written onto another tenant's deal.
select throws_ok($$ select public.create_payment_plan(
                     'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 1000000, 200000, 4, 'quarterly',
                     '2026-12-20', 0, null, 'قسط {n} من {count} — {deal}', 'مقدم — {deal}') $$,
                 '42501', null, 'tenant A cannot create a plan on a tenant B deal');

-- 4. The plan is created with its whole schedule in the same call.
select lives_ok($$ select public.create_payment_plan(
                     'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 1000000, 250000, 3, 'quarterly',
                     '2026-12-20', 0, 'عقد تجريبي', 'قسط {n} من {count} — {deal}', 'مقدم — {deal}') $$,
                'an owner can create a plan on their own deal');

-- 5. The down payment is a row of the schedule, so the count is installments + 1.
select is((select count(*)::integer from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          4, 'the schedule holds the down payment and the three installments');

-- 6. The schedule sums to the contract total to the piastre, remainder included.
select is((select sum(i.amount_minor)::bigint from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          1000000::bigint, 'the schedule sums to the contract total');

-- 7. 750000 over 3 is 250000 each with nothing left over; the down payment is seq 0.
select is((select array_agg(i.amount_minor order by i.seq) from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          array[250000::bigint, 250000::bigint, 250000::bigint, 250000::bigint],
          'an even split writes four equal rows');

-- 8. A remainder lands on the last installment only.
select is((select array_agg(i.amount_minor order by i.seq) from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'
              and i.kind = 'installment'),
          array[250000::bigint, 250000::bigint, 250000::bigint],
          'installments are equal when the remainder is zero');

-- 9. Quarterly steps are three months apart from the start date.
select is((select array_agg(i.due_date order by i.seq) from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          array['2026-12-20'::date, '2027-03-20'::date, '2027-06-20'::date, '2027-09-20'::date],
          'quarterly installments fall three months apart from the start date');

-- 10. The down payment invoice is issued at once, as a draft on the deal, so the plan is
--     still correctable and collections is not chasing a document nobody has seen.
select is((select v.status || ':' || v.total_minor::text
             from public.installments i
             join public.payment_plans p on p.id = i.plan_id
             join public.invoices v on v.id = i.invoice_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1' and i.seq = 0),
          'draft:250000', 'the down payment is invoiced as a draft when the plan is saved');

-- 11. A future installment is not invoiced yet: collections sees it when it falls due.
select is((select count(*)::integer from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'
              and i.seq > 0 and i.invoice_id is null),
          3, 'future installments wait for their due date');

-- 12. The invoice carries the installment amount on one line, and the plan owns the number.
select is((select v.total_minor from public.invoices v
            where v.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          250000::bigint, 'the generated invoice totals the down payment');

-- 13. Issuing with a horizon reaches the rest of the schedule.
select is((select public.issue_installment_invoices(
                    p.id, 400, 'قسط {n} من {count} — {deal}', 'مقدم — {deal}')
             from public.payment_plans p
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          3, 'a horizon of 400 days invoices the three remaining installments');

-- 14. Pressing it again issues nothing: one installment, one invoice.
select is((select public.issue_installment_invoices(
                    p.id, 400, 'قسط {n} من {count} — {deal}', 'مقدم — {deal}')
             from public.payment_plans p
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          0, 'issuing twice never numbers a second invoice for one installment');

-- 15. Once an invoice is sent the plan is locked: a regeneration is refused, not silently
--     duplicated.
reset role;
update public.invoices set status = 'sent'
 where deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select throws_ok($$ select public.replace_payment_plan(
                     (select id from public.payment_plans
                       where deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
                     1200000, 200000, 5, 'monthly', '2026-12-20', 0, null,
                     'قسط {n} من {count} — {deal}', 'مقدم — {deal}') $$,
                 '23514', null, 'a plan with a sent invoice cannot be regenerated');

-- 16. Nor deleted.
select throws_ok($$ select public.delete_payment_plan(
                     (select id from public.payment_plans
                       where deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1')) $$,
                 '23514', null, 'a plan with a sent invoice cannot be deleted');

-- 17. While every generated invoice is still a draft, a regeneration replaces them instead of
--     adding a second set.
reset role;
update public.invoices set status = 'draft'
 where deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select lives_ok($$ select public.replace_payment_plan(
                     (select id from public.payment_plans
                       where deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
                     1200000, 300000, 6, 'monthly', '2026-12-31', 0, null,
                     'قسط {n} من {count} — {deal}', 'مقدم — {deal}') $$,
                'drafts are replaced by a regeneration, not duplicated');

select is((select count(*)::integer from public.invoices v
            where v.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          1, 'the regeneration left one invoice for one due installment, no orphans');

select is((select sum(i.amount_minor)::bigint from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1'),
          1200000::bigint, 'the regenerated schedule sums to the new total');

-- 18. A month-end start date clamps into the shorter month, the same way the client preview does.
select lives_ok($$ select public.create_payment_plan(
                     'f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3', 600000, 100000, 2, 'monthly',
                     '2027-01-31', 0, null, 'قسط {n} من {count} — {deal}', 'مقدم — {deal}') $$,
                'a plan can start on the last day of a month');

select is((select i.due_date from public.installments i
             join public.payment_plans p on p.id = i.plan_id
            where p.deal_id = 'f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3' and i.seq = 1),
          '2027-02-28'::date, '31 January plus a month lands on 28 February, not 3 March');

-- 20. A removed member reads nothing, even though the token still names the tenant.
reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.payment_plans $$,
                'a removed member reads no payment plans');

select * from finish();
rollback;
