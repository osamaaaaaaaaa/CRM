# 00. Architecture and tenancy

Read this before the first migration. Everything below is a decision, not a suggestion. If something here is wrong for the product, change this file first, then the code.

## 1. Stack

| Layer | Choice |
| --- | --- |
| UI | React 18 + Vite + TypeScript (strict), Tailwind, react-hook-form + zod |
| Routing | React Router |
| Server state | TanStack Query (no Redux, no client cache of business data) |
| Database | Postgres on Supabase |
| Auth | Supabase Auth (email + password to start) |
| Authorization | Postgres row level security, not client checks |
| Files | Supabase Storage, private buckets, one bucket prefix per tenant |
| Local dev | Supabase CLI (`npx supabase start`), Docker or compatible runtime |
| Tests | Vitest + Testing Library (units), Playwright (flows), pgTAP (RLS) |
| CI | GitHub Actions running `npm run verify` on every push |

If the project is plain JavaScript instead of TypeScript: you lose generated database types, so every query result becomes `any` and the RLS model above becomes unverifiable at build time. TypeScript is the recommendation because the type file generated from the schema is the only cheap way to catch a query that reads a column the tenant policy does not protect.

## 2. Repository layout

The layout is in `AGENTS.md`. Two rules that matter more than the rest:

- `features/<domain>/api.ts` is the only place that talks to Supabase. Components never call `.from()` directly. When the tenancy rule changes, it changes in one layer.
- `src/types/database.ts` is generated: `npx supabase gen types typescript --schema public > src/types/database.ts`. Never hand-edit it, never commit a version you did not generate from a migrated database.

## 3. Tenancy

### 3.1 The three objects

- **tenant**: one customer company. Every row of customer data belongs to exactly one.
- **membership**: a user's place in a tenant, with a role. This is the authority: it decides whether the user may touch that tenant's data.
- **claim**: `app_metadata.tenant_id` and `app_metadata.tenant_role` in the user's JWT. This is the selector: it tells the database which tenant the current session is looking at, so a policy does not have to guess.

### 3.2 Why both, and which one wins

A policy that trusts the claim alone is fast but stale: a member removed at 10:00 keeps reading until their token refreshes, up to an hour later. A policy that reads `memberships` on every row is correct but repeats work.

The pattern here uses both: the claim picks the tenant, and the memberships table confirms the caller is still an active member of it. `private.active_tenant_id()` does both in one call, wrapped in `(select ...)` so Postgres evaluates it once per statement instead of once per row.

Consequence: removing a member takes effect on their next query, not on their next sign-in. That is the behaviour a CRM holding customer phone numbers should have.

### 3.3 Schema SQL (migration `..._tenancy.sql`)

```sql
-- Helper schema. Never exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.member_role as enum ('owner', 'admin', 'sales', 'support', 'viewer');

create table public.tenants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 2 and 120),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  status     text not null default 'active' check (status in ('active', 'suspended', 'canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.member_role not null default 'viewer',
  status     text not null default 'invited' check (status in ('invited', 'active', 'removed')),
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- One active tenant per user in v1. See decision D2.
create unique index memberships_one_active_per_user
  on public.memberships (user_id) where status = 'active';

create index memberships_tenant_idx on public.memberships (tenant_id, status);
```

`gen_random_uuid()` is in `pg_catalog` on Postgres 15 and later, so it resolves even with an empty `search_path`.

### 3.4 Grants and policies on the tenancy tables

```sql
alter table public.tenants enable row level security;
alter table public.memberships enable row level security;

revoke all on table public.tenants, public.memberships from anon, authenticated;

grant select, update on table public.tenants to authenticated;
grant select, delete on table public.memberships to authenticated;

create policy tenants_select on public.tenants
  for select to authenticated
  using (id = (select private.active_tenant_id()));

create policy tenants_update on public.tenants
  for update to authenticated
  using (id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin'))
  with check (id = (select private.active_tenant_id()));

create policy memberships_select on public.memberships
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_tenant_role()) in ('owner', 'admin')
         and role <> 'owner'
         and user_id <> (select auth.uid()));
```

No insert grant and no insert policy on either table: tenants are created and members are added only through the two RPCs in 3.8, so there is exactly one place that can widen access.

The delete policy refuses to remove an owner and refuses to remove yourself. That keeps every tenant with at least one owner and stops an admin locking themselves out.

### 3.5 Where the claim is set

The claim is set by a Custom Access Token hook, which runs inside Supabase Auth before a token is issued. It reads the user's active membership and copies it into `app_metadata`. `app_metadata` is the right place: the user cannot edit it from the client, unlike `user_metadata`.

```sql
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb;
  m      record;
begin
  claims := coalesce(event -> 'claims', '{}'::jsonb);
  claims := jsonb_set(claims, '{app_metadata}', coalesce(claims -> 'app_metadata', '{}'::jsonb));

  select ms.tenant_id, ms.role
    into m
  from public.memberships ms
  where ms.user_id = (event ->> 'user_id')::uuid
    and ms.status = 'active'
  limit 1;

  if m.tenant_id is null then
    claims := jsonb_set(claims, '{app_metadata}',
                        (claims -> 'app_metadata') - 'tenant_id' - 'tenant_role');
  else
    claims := jsonb_set(claims, '{app_metadata, tenant_id}',   to_jsonb(m.tenant_id));
    claims := jsonb_set(claims, '{app_metadata, tenant_role}', to_jsonb(m.role::text));
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;

-- The hook runs as supabase_auth_admin, which has no rights on public by default.
grant usage on schema public to supabase_auth_admin;
grant select on table public.memberships to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;

revoke execute on function public.custom_access_token_hook from authenticated, anon, public;

-- supabase_auth_admin reads memberships through RLS too, so it needs a policy.
create policy memberships_auth_admin_read on public.memberships
  for select to supabase_auth_admin
  using (true);
```

The hook is intentionally **not** `security definer`. The Supabase auth-hooks documentation recommends against it, and the explicit grants above do the same job with less reach.

Enable it in `supabase/config.toml`:

```toml
[auth.hook.custom_access_token]
enabled = true
uri = "pg-functions://postgres/public/custom_access_token_hook"
```

On the hosted project: Authentication -> Hooks -> Custom Access Token -> pick `public.custom_access_token_hook`. Nothing works in production until that dropdown is set.

The claim is issued at token creation and at each refresh. A user who was just invited, or just removed, keeps the old claim until their token refreshes. The client therefore calls `supabase.auth.refreshSession()` on app start and after an invite is accepted.

### 3.6 Helper functions

```sql
-- The claim, as a uuid. Selector only: it says which tenant, not whether the caller may use it.
create or replace function private.current_tenant_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::uuid
$$;

create or replace function private.current_tenant_role()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'tenant_role', '')
$$;

-- The authority: the tenant the caller is currently allowed to act in, or null.
create or replace function private.active_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.tenant_id
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.tenant_id = private.current_tenant_id()
    and m.status = 'active'
$$;

revoke execute on function private.current_tenant_id()   from public, anon;
revoke execute on function private.current_tenant_role() from public, anon;
revoke execute on function private.active_tenant_id()    from public, anon;
grant  execute on function private.current_tenant_id()   to authenticated;
grant  execute on function private.current_tenant_role() to authenticated;
grant  execute on function private.active_tenant_id()    to authenticated;
```

`active_tenant_id()` is `security definer` and lives in `private`, so it is not callable through the Data API and its read of `memberships` does not re-enter the memberships policies. That is what stops the recursive-policy failure (`42P17`). A `security definer` function must always pin `search_path = ''` and schema-qualify every name inside it.

### 3.7 The policy pattern

Every tenant table gets these four policies, this exact shape. Sample table:

```sql
create table public.leads (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 160),
  phone        text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email        text,
  source       text,
  status       text not null default 'new'
                 check (status in ('new', 'contacted', 'qualified', 'won', 'lost')),
  owner_id     uuid references auth.users(id),
  amount_minor bigint check (amount_minor is null or amount_minor >= 0),
  currency     char(3) not null default 'EGP',
  created_by   uuid not null default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index leads_tenant_created_idx on public.leads (tenant_id, created_at desc);
create index leads_tenant_status_idx  on public.leads (tenant_id, status);

alter table public.leads enable row level security;
revoke all on table public.leads from anon, authenticated;
grant select, insert, update, delete on table public.leads to authenticated;

create policy leads_select on public.leads
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy leads_insert on public.leads
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid()));

create policy leads_update on public.leads
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()))
  with check (tenant_id = (select private.active_tenant_id()));

create policy leads_delete on public.leads
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id()));
```

Rules that hold for every table you add later:

- `select` and `delete` take `using`. `insert` takes `with check`. `update` takes both: `using` decides which existing rows are reachable, `with check` decides what the row may look like afterwards. `update` also needs a `select` policy or it silently matches nothing.
- Never `for all`. One policy per operation, so a reviewer can see which operation each rule was written for.
- Wrap helper calls in `(select ...)`. Without it the function runs per row; with it, Postgres caches the result per statement.
- Never write `or auth.uid() is null` to make a query work. It opens the whole table to any request without a user.
- `tenant_id` defaults to the claim, but the policy is what enforces it. A client that sends another tenant's id gets a `42501`, not a row.

Guard the two columns a client must never move:

```sql
create or replace function private.reject_tenant_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger leads_tenant_immutable before update of tenant_id on public.leads
  for each row execute function private.reject_tenant_change();
create trigger leads_touch before update on public.leads
  for each row execute function private.touch_updated_at();
```

### 3.8 The two RPCs

Both are `security definer`, so both validate the caller themselves. Nothing else may insert into `tenants` or `memberships`.

```sql
create or replace function public.create_tenant(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (select 1 from public.memberships m
              where m.user_id = v_user and m.status = 'active') then
    raise exception 'already_in_tenant' using errcode = '23505';
  end if;

  insert into public.tenants (name, slug)
  values (btrim(p_name), 't-' || replace(gen_random_uuid()::text, '-', ''))
  returning id into v_tenant;

  insert into public.memberships (tenant_id, user_id, role, status)
  values (v_tenant, v_user, 'owner', 'active');

  return v_tenant;
end;
$$;

create or replace function public.invite_member(p_email text, p_role public.member_role)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
  v_role   public.member_role;
  v_target uuid;
  v_member uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select m.tenant_id, m.role into v_tenant, v_role
  from public.memberships m
  where m.user_id = v_user and m.status = 'active'
  limit 1;

  if v_tenant is null then
    raise exception 'no_tenant' using errcode = '28000';
  end if;

  if v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_role = 'owner' and v_role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select u.id into v_target
  from auth.users u
  where lower(u.email) = lower(btrim(p_email))
  limit 1;

  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  insert into public.memberships (tenant_id, user_id, role, status, invited_by)
  values (v_tenant, v_target, p_role, 'active', v_user)
  on conflict (tenant_id, user_id)
    do update set status = 'active', role = excluded.role
  returning id into v_member;

  return v_member;
end;
$$;

revoke all on function public.create_tenant(text) from public, anon;
revoke all on function public.invite_member(text, public.member_role) from public, anon;
grant execute on function public.create_tenant(text) to authenticated;
grant execute on function public.invite_member(text, public.member_role) to authenticated;
```

`revoke all ... from public` is required: Postgres grants execute to `PUBLIC` by default, which would put both functions on the Data API for anonymous callers.

### 3.9 The invite flow

1. An owner or admin opens `/team`, types an email and picks a role.
2. The client calls `supabase.rpc('invite_member', { p_email, p_role })`.
3. The RPC checks the caller's own active membership and role, finds the target in `auth.users` by email, and inserts the membership with `status = 'active'`.
4. If the email has no account, it raises `user_not_found`. v1 does not send invitation email; the UI says the person needs an account first. Sending real invitations needs a server function with the secret key, and that is a later slice.
5. If the person is already an active member of another tenant, the partial unique index raises `23505`. The UI says so plainly.
6. The invited user signs in, or refreshes their session. Their new token carries the tenant, and the app shows that tenant's data.

### 3.10 The negative test that must exist

`supabase/tests/leads_rls_test.sql`, run by `supabase test db`. Seven assertions. This file is part of the slice, not a follow-up.

```sql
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

insert into public.leads (id, tenant_id, name, created_by) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ليد أ', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ليد ب', '22222222-2222-2222-2222-222222222222');

-- 1. anon holds no grant at all, so the request stops before any policy runs.
set local role anon;
select throws_ok($$ select 1 from public.leads $$, '42501', null,
                 'anon cannot read leads');
reset role;

-- Tenant A owner.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 2. The list contains tenant A rows only.
select results_eq($$ select name from public.leads order by name $$, array['ليد أ'],
                  'tenant A owner reads only tenant A leads');

-- 3. Reading tenant B by id returns nothing.
select is_empty($$ select 1 from public.leads where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' $$,
                'tenant A owner cannot read a tenant B lead by id');

-- 4. Writing into tenant B is refused by the insert policy.
select throws_ok($$ insert into public.leads (tenant_id, name)
                     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'smuggled') $$,
                 '42501', null, 'tenant A owner cannot insert a lead into tenant B');

-- 5. Updating tenant B's row changes nothing.
select is_empty($$ update public.leads set name = 'changed'
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot update a tenant B lead');

-- 6. Deleting tenant B's row deletes nothing.
select is_empty($$ delete from public.leads
                    where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1 $$,
                'tenant A owner cannot delete a tenant B lead');

reset role;
update public.memberships set status = 'removed'
 where user_id = '11111111-1111-1111-1111-111111111111'
   and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","tenant_role":"owner"}}';

-- 7. A removed member reads nothing even though the token still names the tenant.
select is_empty($$ select 1 from public.leads $$,
                'a removed member reads nothing while the claim is still live');

select * from finish();
rollback;
```

`set local request.jwt.claims` is how the test impersonates a signed-in user: `auth.uid()` and `auth.jwt()` both read it. Copy this file's shape for every table you add, and keep the `plan(n)` count equal to the number of assertions.

### 3.11 What the client does

- On mount, `supabase.auth.getSession()`, then `refreshSession()` if the session is older than the app's freshness window, so a stale claim is replaced.
- `onAuthStateChange` with `TOKEN_REFRESHED` clears the TanStack Query cache: the tenant may have changed under it.
- No session, or a session with no `app_metadata.tenant_id`, routes to `/onboarding` (create tenant) rather than to an empty dashboard.
- A `42501` from any query routes to the no-permission state with the Arabic copy in the slice packet, never a blank screen.

## 4. Data conventions

- **Ids**: `uuid`, `gen_random_uuid()`. Never `serial`, never an id generated in the browser.
- **Timestamps**: `created_at` and `updated_at` are `timestamptz not null default now()`. `updated_at` is set by trigger, never by the client.
- **Money**: `bigint` minor units, name ends `_minor`, plus `currency char(3) default 'EGP'`. No `numeric`, no floats, no money in a `text` column.
- **Enums**: a Postgres enum for a closed set that will not change (roles). `text` + `check` for a set that will grow (lead status), so adding a value does not need a type migration.
- **Deletion**: real deletes in v1. Soft delete arrives with the audit log slice, and it changes every policy, so it is a planned migration, not a column someone adds.
- **Naming**: `snake_case`, plural table names, `<table>_<operation>` for policies, `private.` for helpers.
- **Indexes**: every foreign key, plus `(tenant_id, created_at desc)` on every list screen, because every list query filters by tenant first.
- **Text**: `text`, not `varchar(n)`. Required names get `check (char_length(btrim(x)) > 0)`.
- **Phones**: stored in E.164 (`+201234567890`), formatted at render.

## 5. Error handling

- One map in `src/lib/errors.ts` from Postgres code or RPC message to an Arabic string. Components never see a raw database message.
- `42501` -> not permitted. `23505` -> already exists. `28000` -> sign in again. `P0002` / `user_not_found` -> no account with that email. `42P17` -> a policy recursion bug: log it loudly, never show it to a user.
- TanStack Query: `retry: 1`, then surface the mapped message. One error boundary per route.
- Server-side code raises with `errcode` set, as the RPCs above do, so the client can map on the code instead of parsing English text.

## 6. Decisions that must not drift

| # | Decision | Why |
| --- | --- | --- |
| D1 | Policies call `private.active_tenant_id()`; the claim is a selector, the memberships table is the authority. | Removal takes effect on the next query, not the next token refresh. |
| D2 | One active tenant per user in v1, enforced by a partial unique index. | Removes tenant switching from the auth model. Supporting several tenants later means dropping that index and letting the claim be set from a chosen membership; the policies do not change. |
| D3 | RLS is enabled in the same migration that creates the table, with its grants and its test. | A table added without RLS is invisible in review and open in production. |
| D4 | The secret key is server-side only. | One leaked bundle exposes every tenant at once. |
| D5 | Money is integer minor units. | Floats lose piastres and break totals. |
| D6 | `src/types/database.ts` is generated. | It is the only cheap check that queries match the schema. |
| D7 | Schema changes only through migrations, never the dashboard. | A dashboard change desyncs `db push` and loses the history. |
| D8 | Arabic strings only in `src/i18n/ar.ts`. | One file to review for copy, one place to fix a wording. |
| D9 | Invites require an existing account in v1. | Real email invitations need the secret key and a server function: a later slice, not a shortcut here. |
| D10 | `tenant_id` is immutable on every table, enforced by trigger. | Moving a row between tenants is how data leaks get created. |
| D11 | A test is never weakened to get a green suite. | The RLS tests are the only proof the isolation works. |

## 7. Sources

Supabase documentation, read 13 December 2026:

- Row Level Security (grants and policies, policy-per-operation, `(select ...)` wrapping, `security definer` rules, recursive policies, pgTAP tests under `supabase/tests/`): https://supabase.com/docs/guides/database/postgres/row-level-security, page marked "Updated Dec 7, 2026"
- Custom Access Token hook (hook contract, `app_metadata`, grants to `supabase_auth_admin`, advice against `security definer` for the hook): https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook, "Updated Sep 3, 2026"
- Auth Hooks overview (`[auth.hook.custom_access_token]` in `supabase/config.toml`, `pg-functions://postgres/public/...` URI, `grant usage on schema public`): https://supabase.com/docs/guides/auth/auth-hooks
- Custom Claims and RBAC (hook shape with `jsonb_set`, `authorize()` pattern, grants and revokes): https://supabase.com/docs/guides/auth/custom-claims-and-role-based-access-control-rbac, "Updated Nov 26, 2026"
- JWT claims reference (`app_metadata` vs `user_metadata`, required claims): https://supabase.com/docs/guides/auth/jwt-fields, "Updated Jul 14, 2025"
- Supabase CLI (`npm install supabase --save-dev`, `supabase init`, `supabase start`, local ports and keys, Node 20 minimum, container runtime): https://supabase.com/docs/guides/local-development/cli/getting-started, "Updated Dec 3, 2026"
- Deploy database migrations (`supabase migration new`, `supabase db reset`, `supabase/seed.sql`, `supabase db diff`, `supabase db push --remote`, never change the remote directly): https://supabase.com/docs/guides/deployment/database-migrations, "Updated Nov 2, 2026"
- Generating TypeScript types (`npx supabase gen types typescript` for local development): https://supabase.com/docs/guides/api/rest/generating-types, "Updated Nov 18, 2026"

Not verified, and worth a look before the first deploy: the exact `supabase test` subcommand behaviour in the CLI version you install (`supabase test new`, `supabase test db` are the commands the RLS guide uses), and whether your hosted project already grants `anon`/`authenticated` on new tables by default. The guide notes this differs between projects, so run the `revoke` anyway.
