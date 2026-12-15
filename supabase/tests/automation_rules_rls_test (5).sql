begin;
select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

insert into public.automation_rules (id, tenant_id, name, trigger_type, actions, created_by) values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'متابعة الليد الجديد', 'lead_created', '[{"kind":"create_reminder","dueInDays":1}]'::jsonb,
   '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'قاعدة الشركة التانية', 'invoice_overdue', '[{"kind":"create_reminder","dueInDays":2}]'::jsonb,
   '22222222-2222-2222-2222-222222222222');

insert into public.automation_runs
  (id, tenant_id, rule_id, dedupe_key, record_type, record_id, summary, created_by) values
  ('d1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'lead:e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1',
   'lead', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'أنشأ تذكير بعد يوم',
   '11111111-1111-1111-1111-111111111111'),
  ('d2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'invoice:f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2',
   'invoice', 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'أنشأ تذكير بعد يومين',
   '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.automation_rules $$, '42501', null,
                 'anon cannot read automation rules');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select name from public.automation_rules order by name $$,
                  array['متابعة الليد الجديد'],
                  'tenant A owner reads only tenant A rules');

-- 3. Reading tenant B by id returns nothing.
select is_empty($$ select 1 from public.automation_rules
                    where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' $$,
                'tenant A owner cannot read a tenant B rule by id');

-- 4. Writing into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.automation_rules (tenant_id, name, trigger_type, actions)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled', 'lead_created',
                             '[{"kind":"create_reminder","dueInDays":1}]'::jsonb) $$,
                 '42501', null, 'tenant A owner cannot insert a rule into tenant B');

-- 5. Updating tenant B's row changes nothing.
select is_empty($$ update public.automation_rules set name = 'changed'
                    where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$,
                'tenant A owner cannot update a tenant B rule');

-- 6. Deleting tenant B's row deletes nothing.
select is_empty($$ delete from public.automation_rules
                    where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2' returning 1 $$,
                'tenant A owner cannot delete a tenant B rule');

-- 7. A rule with no action is refused by the table itself, not only by the form.
select throws_ok($$ insert into public.automation_rules (name, trigger_type, actions)
                     values ('بدون إجراء', 'lead_created', '[]'::jsonb) $$,
                 '23514', null, 'a rule must carry at least one action');

-- 8. A deal-stage trigger with no stage is refused.
select throws_ok($$ insert into public.automation_rules (name, trigger_type, actions)
                     values ('مرحلة ناقصة', 'deal_stage',
                             '[{"kind":"create_reminder","dueInDays":1}]'::jsonb) $$,
                 '23514', null, 'a deal stage rule must name its stage');

-- 9. The run log is tenant scoped too.
select results_eq($$ select dedupe_key from public.automation_runs $$,
                  array['lead:e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1'],
                  'tenant A owner reads only tenant A runs');

select is_empty($$ select 1 from public.automation_runs
                    where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2' $$,
                'tenant A owner cannot read a tenant B run by id');

-- 10. A second run for the same rule and the same record event is refused, which is what
--     makes a repeated evaluation a no-op instead of a second reminder.
select throws_ok($$ insert into public.automation_runs (rule_id, dedupe_key, record_type, record_id)
                     values ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1',
                             'lead:e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1',
                             'lead', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1') $$,
                 '23505', null, 'the same rule cannot log the same record event twice');

-- 11. A run into another tenant is refused.
select throws_ok($$ insert into public.automation_runs (tenant_id, rule_id, dedupe_key, record_type, record_id)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
                             'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'lead:smuggled',
                             'lead', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1') $$,
                 '42501', null, 'tenant A owner cannot write a run into tenant B');

-- 12. Tenant B's runs cannot be updated from tenant A.
select is_empty($$ update public.automation_runs set summary = 'changed'
                    where id = 'd2d2d2d2-d2d2-d2d2-d2d2-d2d2d2d2d2d2' returning 1 $$,
                'tenant A owner cannot update a tenant B run');

reset role;
update public.memberships set status = 'removed'
  where user_id = '11111111-1111-1111-1111-111111111111'
    and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 13. A removed member reads nothing.
select is_empty($$ select 1 from public.automation_rules $$,
                'removed member reads nothing from automation rules');

select * from finish();
rollback;
