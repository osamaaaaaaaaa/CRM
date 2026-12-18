import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdir, readFile } from 'node:fs/promises';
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
const call = migrations.splice(
  migrations.findIndex((x) => x.includes('call_recording')),
  1
)[0];
migrations.splice(migrations.findIndex((x) => x.includes('and_audit_log')) + 1, 0, call);
for (const name of migrations) {
  try {
    await db.exec(await readFile(`supabase/migrations/${name}`, 'utf8'));
    console.log('OK', name);
  } catch (e) {
    console.log('FAIL', name, e.message, 'code', e.code, 'where', e.where, 'position', e.position);
    process.exit(1);
  }
}
// A strict assertion shim for the local WASM Postgres where pgTAP isn't available.
// On Supabase the same file uses pgTAP, not this shim.
await db.exec(`
  create function plan(int) returns int language sql as $$select set_config('mailtest.plan',$1::text,false)::int$$;
  create function ok(boolean,text) returns text language plpgsql as $$begin
    if $1 is distinct from true then raise exception 'Assertion failed: %',$2; end if;
    perform set_config('mailtest.count', (coalesce(nullif(current_setting('mailtest.count',true),''),'0')::int+1)::text, false);
    return $2;
  end $$;
  create function finish() returns text language plpgsql as $$begin
    if current_setting('mailtest.count') <> current_setting('mailtest.plan') then raise exception 'wrong test number'; end if;
    return current_setting('mailtest.count') || ' policy assertions passed';
  end $$;
  create function throws_ok(text,text,text,text) returns text language plpgsql as $$begin
    begin execute $1; exception when others then return ok(sqlstate = $2,$4 || ' [' || sqlstate || ']'); end;
    return ok(false,$4);
  end $$;
  create function lives_ok(text,text) returns text language plpgsql as $$begin execute $1; return ok(true,$2); end $$;
  create function is_empty(text,text) returns text language plpgsql as $$declare n int; begin
    execute 'select count(*) from (' || $1 || ') tests' into n; return ok(n=0,$2);
  end $$;
  create function results_eq(text,text[],text) returns text language plpgsql as $$declare a text[]; begin
    execute 'select array(select * from ('||$1||') tests)' into a; return ok(a=$2,$3);
  end $$;
`);
try {
  const out = await db.exec(await readFile('supabase/tests/private_email_log_test.sql', 'utf8'));
  for (const row of out.flatMap((r) => r.rows)) console.log(Object.values(row).join(' '));
} catch (e) {
  console.error(e.message, e.where, e.detail);
  process.exitCode = 1;
}
await db.close();
