/**
 * The marketing role, proved on a real Postgres in WASM.
 *
 * `supabase test db` needs Docker, and this change is the kind that is easy to get wrong by
 * reading it: a new enum value that cannot be used in the transaction that adds it, a check
 * constraint that has to accept it, and a role that must write one table and no other. So the
 * whole migration set runs here, the new file runs inside an explicit transaction, and every
 * rule is then exercised as a signed-in member of each role.
 *
 * Usage: node tools/check-marketing-role.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdir, readFile } from 'node:fs/promises';

const NEW = '20261221023000_marketing_role.sql';

const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec(`
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create role supabase_auth_admin;
  alter default privileges in schema public grant all on tables to service_role;
  alter default privileges in schema public grant all on sequences to service_role;
  create schema auth;
  grant usage on schema auth to public;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz default now(), updated_at timestamptz default now(), encrypted_password text, email_confirmed_at timestamptz);
  create table auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users,
    identity_data jsonb, provider text, provider_id text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
  create schema storage;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid primary key,bucket_id text,name text);
  create function storage.foldername(text) returns text[] language sql stable as $$ select string_to_array($1,'/') $$;
  grant usage on schema storage to authenticated;
`);

const migrations = (await readdir('supabase/migrations')).filter((n) => n.endsWith('.sql')).sort();
if (!migrations.includes(NEW)) {
  console.error(`Missing migration ${NEW}`);
  process.exit(1);
}
// The call-recording slice was written before the audit trigger it references; the CLI applies
// it after that trigger exists. Same reorder as tools/check-private-mail-policy.mjs.
const callRecording = migrations.splice(
  migrations.findIndex((name) => name.includes('call_recording')),
  1
)[0];
migrations.splice(
  migrations.findIndex((name) => name.includes('and_audit_log')) + 1,
  0,
  callRecording
);
const before = migrations.filter((name) => name !== NEW);

for (const name of before) {
  const sql = await readFile(`supabase/migrations/${name}`, 'utf8');
  // pg_cron is a Supabase-managed extension and is not in the WASM build; the scheduling
  // slice adds a cron job around functions the marketing role does not touch.
  if (sql.includes('pg_cron')) {
    console.log(`SKIP ${name} (needs pg_cron)`);
    continue;
  }
  try {
    await db.exec(sql);
  } catch (error) {
    console.error('FAIL applying', name, error.message, 'code', error.code);
    process.exit(1);
  }
}
console.log(`OK  ${before.length} migrations applied in order`);

// One transaction, exactly as the CLI applies a migration file. If anything in the new file
// needed the enum value itself, Postgres would refuse this with "unsafe use of new value".
try {
  await db.exec(`begin;\n${await readFile(`supabase/migrations/${NEW}`, 'utf8')}\ncommit;`);
} catch (error) {
  console.error('FAIL the new migration is not a single-transaction migration:', error.message);
  process.exit(1);
}
console.log(`OK  ${NEW} applies as one transaction`);

// A second run must be harmless: an operator who re-applies a file by hand should not have to
// repair the database afterwards.
try {
  await db.exec(`begin;\n${await readFile(`supabase/migrations/${NEW}`, 'utf8')}\ncommit;`);
} catch (error) {
  console.error('FAIL the new migration is not idempotent:', error.message);
  process.exit(1);
}
console.log('OK  it can be re-applied without damage');

// ---------------------------------------------------------------------------------------
// Fixtures: two companies. In the first, one member per role plus a marketing desk. In the
// second, marketing members only, which is how "no lead of mine goes to another marketing
// member" gets a real answer.
// ---------------------------------------------------------------------------------------
const T1 = '11111111-1111-1111-1111-111111111111';
const T2 = '22222222-2222-2222-2222-222222222222';
const U = {
  owner: 'aaaaaaaa-0000-0000-0000-000000000001',
  admin: 'aaaaaaaa-0000-0000-0000-000000000002',
  sales: 'aaaaaaaa-0000-0000-0000-000000000003',
  support: 'aaaaaaaa-0000-0000-0000-000000000004',
  viewer: 'aaaaaaaa-0000-0000-0000-000000000005',
  marketing: 'aaaaaaaa-0000-0000-0000-000000000006',
  marketing2: 'bbbbbbbb-0000-0000-0000-000000000001',
  marketing3: 'bbbbbbbb-0000-0000-0000-000000000002',
};

await db.exec(`
  insert into public.tenants (id, name, slug) values
    ('${T1}', 'النخبة للاستثمار العقاري', 'elite'),
    ('${T2}', 'شركة تسويق', 'marketing-only');

  insert into auth.users (id, email) values
    ('${U.owner}', 'owner@rawafed.test'),
    ('${U.admin}', 'admin@rawafed.test'),
    ('${U.sales}', 'sales@rawafed.test'),
    ('${U.support}', 'support@rawafed.test'),
    ('${U.viewer}', 'viewer@rawafed.test'),
    ('${U.marketing}', 'marketing@rawafed.test'),
    ('${U.marketing2}', 'marketing2@rawafed.test'),
    ('${U.marketing3}', 'marketing3@rawafed.test');

  insert into public.memberships (tenant_id, user_id, role, status) values
    ('${T1}', '${U.owner}', 'owner', 'active'),
    ('${T1}', '${U.admin}', 'admin', 'active'),
    ('${T1}', '${U.sales}', 'sales', 'active'),
    ('${T1}', '${U.support}', 'support', 'active'),
    ('${T1}', '${U.viewer}', 'viewer', 'active'),
    ('${T1}', '${U.marketing}', 'marketing', 'active'),
    ('${T2}', '${U.marketing2}', 'marketing', 'active'),
    ('${T2}', '${U.marketing3}', 'marketing', 'active');

  insert into public.lead_distribution (tenant_id, enabled, rule) values
    ('${T1}', true, 'round_robin'),
    ('${T2}', true, 'round_robin');

  insert into public.pipeline_stages (tenant_id, name, position, created_by)
    values ('${T1}', 'جديد', 1, '${U.owner}');
`);
console.log('OK  a marketing membership exists in both companies');

// ---------------------------------------------------------------------------------------
// Act as one member. `set local role` makes the policies apply; the claims make the caller.
// ---------------------------------------------------------------------------------------
const ROLE_OF = {
  owner: 'owner',
  admin: 'admin',
  sales: 'sales',
  support: 'support',
  viewer: 'viewer',
  marketing: 'marketing',
  marketing2: 'marketing',
  marketing3: 'marketing',
};

async function as(userId, tenantId, role, body) {
  await db.exec(`begin;
    set local role authenticated;
    select set_config('request.jwt.claims', '${JSON.stringify({
      sub: userId,
      role: 'authenticated',
      app_metadata: { tenant_id: tenantId, tenant_role: role },
    })}', true);`);
  try {
    return await body();
  } finally {
    await db.exec('rollback;');
  }
}

let failures = 0;
function ok(condition, label) {
  if (condition) {
    console.log('  ok  ', label);
  } else {
    failures += 1;
    console.error('  FAIL', label);
  }
}
async function refused(label, sql) {
  await db.exec('savepoint guard;');
  try {
    await db.exec(sql);
    await db.exec('release savepoint guard;');
    ok(false, `${label} (the write went through)`);
  } catch (error) {
    await db.exec('rollback to savepoint guard;');
    ok(
      ['42501', '23514'].includes(String(error.code)) ||
        /row-level security|permission denied/i.test(error.message),
      `${label} [${error.code}]`
    );
  }
}
async function allowed(label, sql) {
  await db.exec('savepoint guard;');
  try {
    const result = await db.query(sql);
    await db.exec('release savepoint guard;');
    ok(true, label);
    return result;
  } catch (error) {
    await db.exec('rollback to savepoint guard;');
    ok(false, `${label} (${error.message})`);
    return null;
  }
}
async function query(sql) {
  await db.exec('savepoint guard;');
  try {
    const result = await db.query(sql);
    await db.exec('release savepoint guard;');
    return result;
  } catch (error) {
    await db.exec('rollback to savepoint guard;');
    throw error;
  }
}

console.log('\nmarketing: leads only');
await as(U.marketing, T1, ROLE_OF.marketing, async () => {
  const created = await allowed(
    'insert a lead',
    `insert into public.leads (tenant_id, name, phone, source) values ('${T1}', 'عميل من إعلان', '+201000000001', 'facebook') returning id, owner_id`
  );
  const leadId = created?.rows?.[0]?.id;
  ok(Boolean(leadId), 'the lead came back with an id');

  const owner = created?.rows?.[0]?.owner_id ?? null;
  ok(
    owner !== U.marketing && owner !== U.marketing2 && owner !== U.marketing3,
    `the rotation did not hand the lead to a marketing member (owner: ${owner ?? 'none'})`
  );

  await allowed(
    'set the lead source',
    `update public.leads set source = 'website' where id = '${leadId}'`
  );
  await allowed(
    'edit the lead name',
    `update public.leads set name = 'عميل من الموقع' where id = '${leadId}'`
  );

  await refused(
    'move the lead amount',
    `update public.leads set amount_minor = 250000 where id = '${leadId}'`
  );
  await query(`delete from public.leads where id = '${leadId}'`);
  const survived = await query(
    `select count(*)::int as n from public.leads where id = '${leadId}'`
  );
  ok(survived.rows[0].n === 1, 'delete a lead: the row is still there');
  await refused(
    'insert a deal',
    `insert into public.deals (tenant_id, title, stage_id, amount_minor)
      select '${T1}', 'صفقة', id, 100 from public.pipeline_stages where tenant_id = '${T1}' limit 1`
  );
  await refused(
    'insert a contact',
    `insert into public.contacts (tenant_id, name) values ('${T1}', 'جهة اتصال')`
  );
  await refused(
    'insert an activity',
    `insert into public.activities (tenant_id, kind, subject) values ('${T1}', 'call', 'مكالمة')`
  );
  await refused(
    'convert a lead to a contact and a deal',
    `select public.convert_lead_to_contact('${leadId}', true, true, 'صفقة', 100)`
  );
  await refused(
    'set a distribution mapping',
    `select public.set_distribution_rule('source', 'facebook', '${U.sales}')`
  );

  const tenantUpdate = await query(
    `update public.tenants set name = 'اسم تاني' where id = '${T1}' returning id`
  );
  ok(tenantUpdate.rows.length === 0, 'company settings: no row was updated');

  const readDeals = await query('select count(*)::int as n from public.deals');
  ok(readDeals.rows[0].n === 0, 'reading is still open (the tenant has no deals to read)');
});

console.log('\nmarketing: the invite list');
await as(U.owner, T1, ROLE_OF.owner, async () => {
  await allowed(
    'an owner invites a marketing member',
    `insert into public.team_invites (tenant_id, email, role) values ('${T1}', 'new-marketing@rawafed.test', 'marketing') returning id`
  );
  await refused(
    'an owner still cannot invite an owner',
    `insert into public.team_invites (tenant_id, email, role) values ('${T1}', 'new-owner@rawafed.test', 'owner') returning id`
  );
});

console.log('\nmarketing: the rotation with nobody else to receive');
await as(U.marketing2, T2, ROLE_OF.marketing2, async () => {
  const created = await allowed(
    'insert a lead in a marketing-only company',
    `insert into public.leads (tenant_id, name, source) values ('${T2}', 'عميل بدون مسؤول', 'facebook') returning owner_id`
  );
  ok(
    created?.rows?.[0]?.owner_id === null,
    'it stays unowned instead of going to another marketing member'
  );
});

console.log('\nthe other five roles are unchanged');
await as(U.viewer, T1, ROLE_OF.viewer, async () => {
  await refused(
    'a viewer still cannot insert a lead',
    `insert into public.leads (tenant_id, name) values ('${T1}', 'مشاهد')`
  );
});

await as(U.support, T1, ROLE_OF.support, async () => {
  await allowed(
    'support still inserts a lead',
    `insert into public.leads (tenant_id, name) values ('${T1}', 'عميل دعم')`
  );
  await refused(
    'support still cannot change money',
    `update public.leads set amount_minor = 500 where name = 'عميل دعم'`
  );
});

await as(U.sales, T1, ROLE_OF.sales, async () => {
  await allowed(
    'sales still inserts a lead',
    `insert into public.leads (tenant_id, name) values ('${T1}', 'عميل مبيعات')`
  );
  await allowed(
    'sales still writes a deal',
    `insert into public.deals (tenant_id, title, stage_id, amount_minor)
      select '${T1}', 'صفقة مبيعات', id, 1000 from public.pipeline_stages where tenant_id = '${T1}' limit 1`
  );
  await allowed(
    'sales still deletes a lead',
    `delete from public.leads where name = 'عميل مبيعات'`
  );
});

await as(U.admin, T1, ROLE_OF.admin, async () => {
  const updated = await query(
    `update public.tenants set name = 'النخبة للاستثمار العقاري' where id = '${T1}' returning id`
  );
  ok(updated.rows.length === 1, 'an admin still edits the company settings');
});

await as(U.owner, T1, ROLE_OF.owner, async () => {
  await allowed(
    'the owner still writes a commission-bearing deal',
    `insert into public.deals (tenant_id, title, stage_id, amount_minor)
      select '${T1}', 'صفقة المالك', id, 9000 from public.pipeline_stages where tenant_id = '${T1}' limit 1`
  );
});

// ---------------------------------------------------------------------------------------
// The role matrix, read from the database rather than from a comment.
// ---------------------------------------------------------------------------------------
console.log('\nthe role matrix');
await as(U.marketing, T1, ROLE_OF.marketing, async () => {
  const row = await query(`
    select private.can_write_lead() as lead,
           private.can_write_business() as business,
           private.can_write_money() as money
  `);
  const answer = row.rows[0];
  ok(answer.lead === true, 'marketing may write a lead');
  ok(answer.business === false, 'marketing may not write a business record');
  ok(answer.money === false, 'marketing may not write money');
});

await as(U.sales, T1, ROLE_OF.sales, async () => {
  const row = await query(`
    select private.can_write_lead() as lead,
           private.can_write_business() as business,
           private.can_write_money() as money
  `);
  const answer = row.rows[0];
  ok(answer.lead && answer.business && answer.money, 'sales still answers yes to all three');
});

if (failures > 0) {
  console.error(`\n${failures} assertion(s) failed`);
  process.exit(1);
}
console.log('\nAll marketing-role assertions passed.');
