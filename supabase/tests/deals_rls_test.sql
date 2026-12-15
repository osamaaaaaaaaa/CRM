begin;
select plan(7);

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
  ('f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'صفقة أ', 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 500000, '11111111-1111-1111-1111-111111111111'),
  ('f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'صفقة ب', 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 750000, '22222222-2222-2222-2222-222222222222');

set local role anon;
select throws_ok($$ select 1 from public.deals $$, '42501', null, 'anon cannot read deals');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

select results_eq($$ select title from public.deals order by title $$, array['صفقة أ'], 'tenant A owner reads only tenant A deals');
select is_empty($$ select 1 from public.deals where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' $$, 'tenant A owner cannot read tenant B deal by id');
select throws_ok($$ insert into public.deals (tenant_id, title, stage_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled', 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2') $$, '42501', null, 'tenant A owner cannot insert deal into tenant B');
select is_empty($$ update public.deals set title = 'changed' where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' returning 1 $$, 'tenant A owner cannot update tenant B deal');
select is_empty($$ delete from public.deals where id = 'f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2' returning 1 $$, 'tenant A owner cannot delete tenant B deal');

reset role;
update public.memberships set status = 'removed' where user_id = '11111111-1111-1111-1111-111111111111' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';
select is_empty($$ select 1 from public.deals $$, 'removed member reads nothing from deals');

select * from finish();
rollback;
