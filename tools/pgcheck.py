"""Local Postgres harness: stub the Supabase bits, then run the repo migrations.

Usage: python3 tools/pgcheck.py [extra.sql ...]
"""
import os
import subprocess
import sys

import pgserver

DATA = '/tmp/pgdata-crm'
MIG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'supabase', 'migrations')

STUBS = """
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

grant usage on schema public to anon, authenticated;
create schema if not exists auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_app_meta_data jsonb default '{}'::jsonb
);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

create schema if not exists storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid
);
grant usage on schema auth to anon, authenticated;
grant select on auth.users to authenticated;
grant usage on schema storage to anon, authenticated;

create or replace function storage.foldername(name text) returns text[]
language sql immutable as $$
  select string_to_array(name, '/')
$$;
"""


def main():
    os.makedirs(DATA, exist_ok=True)
    srv = pgserver.get_server(DATA)
    db = srv.get_uri()

    def run(sql, label=None):
        if label:
            print(f'--- {label}')
        out = subprocess.run(
            ['psql', db, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', '-'],
            input=sql, capture_output=True, text=True,
        )
        if out.stdout.strip():
            print(out.stdout)
        if out.returncode != 0:
            print(out.stderr, file=sys.stderr)
            sys.exit(out.returncode)

    # fresh database
    run('drop schema if exists public cascade; create schema public; drop schema if exists private cascade; drop schema if exists auth cascade; drop schema if exists storage cascade;')
    run(STUBS, 'stubs')

    for name in sorted(os.listdir(MIG)):
        if not name.endswith('.sql'):
            continue
        print(f'--- migrate {name}')
        run(open(os.path.join(MIG, name)).read())

    for extra in sys.argv[1:]:
        print(f'--- {extra}')
        run(open(extra).read())

    print('OK')


if __name__ == '__main__':
    main()
