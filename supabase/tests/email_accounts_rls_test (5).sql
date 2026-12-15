begin;
select plan(8);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-a@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-b@example.com');

insert into public.tenants (id, name, slug) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'شركة أ', 'tenant-a'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'شركة ب', 'tenant-b');

insert into public.memberships (tenant_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner', 'active'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'owner', 'active');

-- Two connected mailboxes, one per tenant, written the way the edge function
-- writes them: as the service role, with the tenant named explicitly.
insert into public.email_accounts (id, tenant_id, user_id, address, scopes) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111', 'sales@tenant-a.example',
   array['https://www.googleapis.com/auth/gmail.readonly']),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   '22222222-2222-2222-2222-222222222222', 'sales@tenant-b.example',
   array['https://www.googleapis.com/auth/gmail.readonly']);

insert into public.email_credentials (account_id, refresh_token) values
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'refresh-token-a'),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2', 'refresh-token-b');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.email_accounts $$, '42501', null,
                 'anon cannot read email_accounts');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The owner reads exactly their own mailbox.
select results_eq($$ select address from public.email_accounts $$, array['sales@tenant-a.example'],
                  'the owner reads their own mailbox row');

-- 3. Another tenant's mailbox is invisible, even by id.
select is_empty($$ select 1 from public.email_accounts
                    where id = 'e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2' $$,
                'the owner cannot read another tenant mailbox');

-- 4. A client cannot insert a mailbox row: the token write belongs to the function.
select throws_ok($$ insert into public.email_accounts (tenant_id, user_id, address)
                     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                             '11111111-1111-1111-1111-111111111111', 'evil@example.com') $$,
                 '42501', null, 'authenticated cannot insert an email account');

-- 5. Nor repoint the address on the row it can read: there is no update grant,
--    so the statement stops at the privilege check before any policy runs.
select throws_ok($$ update public.email_accounts set address = 'evil@example.com' $$, '42501', null,
                 'authenticated cannot update an email account');

-- 6. Nor delete it.
select throws_ok($$ delete from public.email_accounts $$, '42501', null,
                 'authenticated cannot delete an email account');

-- 7. The token table is not readable by a signed-in browser at all: no grant, so
--    the statement fails before row level security is even consulted.
select throws_ok($$ select refresh_token from public.email_credentials $$, '42501', null,
                 'authenticated cannot read email_credentials');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 8. A removed member reads no mailbox even though the token still names the tenant.
select is_empty($$ select 1 from public.email_accounts $$,
                'a removed member reads no mailbox while the claim is still live');

select * from finish();
rollback;
