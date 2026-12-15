begin;
select plan(15);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'sales-a@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'viewer-a@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active', '2026-01-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'sales', 'active', '2026-01-02T00:00:00Z'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'viewer', 'active', '2026-01-03T00:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active', '2026-01-01T00:00:00Z');

insert into public.leads (id, tenant_id, name, created_by) values
  ('1a1a1a1a-1a1a-1a1a-1a1a-1a1a1a1a1a1a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد أ', '11111111-1111-1111-1111-111111111111'),
  ('2b2b2b2b-2b2b-2b2b-2b2b-2b2b2b2b2b2b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ليد ب', '22222222-2222-2222-2222-222222222222');

-- Field definitions, written as the database owner so the setup does not depend on the
-- policies that are themselves under test.
insert into public.custom_fields
  (id, tenant_id, entity, label, field_type, options, is_required, position, created_by)
values
  ('c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'lead', 'عدد الفروع', 'number', '{}', true, 10, '11111111-1111-1111-1111-111111111111'),
  ('c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'lead', 'نوع الحساب', 'select', '{عميل,مورد}', false, 20, '11111111-1111-1111-1111-111111111111'),
  ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'lead', 'حقل ب', 'text', '{}', false, 10, '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant on the definitions.
set local role anon;
select throws_ok($$ select 1 from public.custom_fields $$, '42501', null,
                 'anon cannot read custom field definitions');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list is the tenant's own fields, in position order.
select results_eq($$ select label from public.custom_fields order by position $$,
                  array['عدد الفروع', 'نوع الحساب'],
                  'tenant A owner reads only tenant A field definitions');

-- 3. A definition cannot be smuggled into another tenant.
select throws_ok($$ insert into public.custom_fields (tenant_id, entity, label, field_type)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'lead', 'تسلل', 'text') $$,
                 '42501', null, 'tenant A owner cannot define a field for tenant B');

-- 4. A field the whole workspace sees is an owner/admin decision.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"sales"}}';
select throws_ok($$ insert into public.custom_fields (entity, label, field_type)
                     values ('lead', 'حقل مندوب', 'text') $$,
                 '42501', null, 'a sales member cannot define a custom field');

-- 5. A viewer cannot define one either.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"viewer"}}';
select throws_ok($$ insert into public.custom_fields (entity, label, field_type)
                     values ('lead', 'حقل مشاهدة', 'text') $$,
                 '42501', null, 'a viewer cannot define a custom field');

-- 6. An owner may define one, and it lands in the tenant.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select lives_ok($$ insert into public.custom_fields (entity, label, field_type, position)
                    values ('deal', 'رقم أمر الشراء', 'text', 10) $$,
                'an owner can define a custom field');

select is((select count(*)::int from public.custom_fields
            where entity = 'deal' and label = 'رقم أمر الشراء'), 1,
          'the new definition is readable in the tenant');

-- 7. A required field left empty is refused, and the message names the field.
select throws_ok($$ select public.set_custom_field_values('lead',
                     '1a1a1a1a-1a1a-1a1a-1a1a-1a1a1a1a1a1a', '{}'::jsonb) $$,
                 '23514', null, 'a missing required custom field is refused');

-- 8. A single-choice value outside the field's options is refused.
select throws_ok($$ select public.set_custom_field_values('lead',
                     '1a1a1a1a-1a1a-1a1a-1a1a-1a1a1a1a1a1a',
                     '{"c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1":"3","c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2":"شريك"}'::jsonb) $$,
                 '22023', null, 'a choice outside the field options is refused');

-- 9. A number field refuses text.
select throws_ok($$ select public.set_custom_field_values('lead',
                     '1a1a1a1a-1a1a-1a1a-1a1a-1a1a1a1a1a1a',
                     '{"c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1":"كتير"}'::jsonb) $$,
                 '22023', null, 'a number field refuses a non-numeric value');

-- 10. A valid call writes both values.
select is(public.set_custom_field_values('lead',
            '1a1a1a1a-1a1a-1a1a-1a1a-1a1a1a1a1a1a',
            '{"c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1":"3","c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2":"عميل"}'::jsonb),
          2, 'a valid call writes both values');

select is((select value_number::text from public.custom_field_values
            where field_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1'), '3.0000',
          'the number is stored in the typed column');

-- 11. A value cannot be written onto another tenant's record.
select throws_ok($$ select public.set_custom_field_values('lead',
                     '2b2b2b2b-2b2b-2b2b-2b2b-2b2b2b2b2b2b', '{}'::jsonb) $$,
                 '42501', null, 'a value cannot be written onto another tenant lead');

-- 12. Tenant B cannot read tenant A's values.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.custom_field_values $$,
                'tenant B cannot read tenant A custom field values');

-- 13. Deleting a definition takes its values with it.
reset role;
delete from public.custom_fields where id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2';
select is((select count(*)::int from public.custom_field_values
            where field_id = 'c2c2c2c2-c2c2-c2c2-c2c2-c2c2c2c2c2c2'), 0,
          'deleting a field deletes its values');

reset role;
select * from finish();
rollback;
