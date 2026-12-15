-- A small pgTAP stand-in, so the suites in supabase/tests/ can actually run here.
--
-- `supabase test db` needs Docker, which this environment does not have, and a suite that
-- only exists as text is not verified. This file implements the handful of assertions the
-- suites use (plan, is, ok, throws_ok, results_eq, is_empty, lives_ok, finish) on plain
-- Postgres, so tools/pgcheck.py can run them for real:
--
--   python3 tools/pgcheck.py tools/checks/pgtap_shim.sql supabase/tests/quotations_rls_test.sql
--
-- finish() raises when an assertion failed or the plan count does not match, which is what
-- makes a failing suite fail the run.
--
-- The assertion functions themselves run as the calling role on purpose: a suite that
-- says `set local role anon` must hit RLS exactly as the API would. Only the bookkeeping
-- (record_tap, plan, finish) is `security definer`, because the results table belongs to
-- the harness, not to the role under test. It is a test harness, not a pgTAP replacement:
-- the real `supabase test db` remains the gate on a machine with Docker.

create table if not exists public.tap_results (
  id    serial primary key,
  ok    boolean not null,
  label text not null
);

create or replace function public.record_tap(p_ok boolean, p_label text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tap_results (ok, label) values (coalesce(p_ok, false), p_label);
  if coalesce(p_ok, false) is not true then
    raise notice 'not ok: %', p_label;
  end if;
end;
$$;

create or replace function public.plan(p_count integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tap_results;
  perform set_config('pgcheck.tap_plan', p_count::text, true);
  return '1..' || p_count;
end;
$$;

create or replace function public.is(p_have anyelement, p_want anyelement, p_label text)
returns void
language plpgsql
as $$
declare
  v_ok boolean;
begin
  v_ok := p_have is not distinct from p_want;
  perform public.record_tap(v_ok, p_label);
  if not v_ok then
    raise notice '  have %, want %', p_have, p_want;
  end if;
end;
$$;

create or replace function public.ok(p_ok boolean, p_label text)
returns void
language plpgsql
as $$
begin
  perform public.record_tap(coalesce(p_ok, false), p_label);
end;
$$;

create or replace function public.throws_ok(p_sql text, p_errcode text, p_errmsg text, p_label text)
returns void
language plpgsql
as $$
declare
  v_state text;
  v_msg   text;
  v_ok    boolean;
begin
  begin
    execute p_sql;
    v_state := null;
    v_msg := null;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
  end;

  v_ok := v_state is not null
          and (p_errcode is null or v_state = p_errcode)
          and (p_errmsg is null or v_msg = p_errmsg);

  perform public.record_tap(v_ok, p_label);
  if not v_ok then
    raise notice '  sqlstate %, message %', coalesce(v_state, 'none'), coalesce(v_msg, 'none');
  end if;
end;
$$;

create or replace function public.lives_ok(p_sql text, p_label text)
returns void
language plpgsql
as $$
declare
  v_state text;
begin
  begin
    execute p_sql;
    v_state := null;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;
  perform public.record_tap(v_state is null, p_label);
end;
$$;

create or replace function public.results_eq(p_sql text, p_expected anyarray, p_label text)
returns void
language plpgsql
as $$
declare
  v_got  text[];
  v_want text[];
begin
  -- The derived table is given a column name so a one-column query aggregates to a flat
  -- array of values instead of an array of row types.
  execute format(
    'select coalesce(array_agg(t.v::text), ''{}''::text[]) from (%s) as t(v)', p_sql
  ) into v_got;
  select coalesce(array_agg(value::text), '{}'::text[]) into v_want from unnest(p_expected) value;
  perform public.record_tap(v_got = v_want, p_label);
  if v_got is distinct from v_want then
    raise notice '  have %, want %', v_got, v_want;
  end if;
end;
$$;

create or replace function public.is_empty(p_sql text, p_label text)
returns void
language plpgsql
as $$
declare
  v_empty boolean;
begin
  -- A CTE, not a subquery: `update ... returning` is only allowed there, and the RLS
  -- suites use is_empty() on updates and deletes to prove they changed nothing.
  execute format('with x as (%s) select count(*) = 0 from x', p_sql) into v_empty;
  perform public.record_tap(coalesce(v_empty, false), p_label);
end;
$$;

create or replace function public.finish()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total  integer;
  v_failed integer;
  v_plan   integer;
begin
  select count(*), count(*) filter (where not ok)
    into v_total, v_failed
  from public.tap_results;

  v_plan := coalesce(nullif(current_setting('pgcheck.tap_plan', true), '')::integer, v_total);

  if v_failed > 0 then
    raise exception 'TAP FAILED: % of % assertions failed', v_failed, v_total;
  end if;

  if v_total <> v_plan then
    raise exception 'TAP FAILED: planned % assertions, ran %', v_plan, v_total;
  end if;

  raise notice 'TAP ok: % assertions passed', v_total;
  return 'ok';
end;
$$;
