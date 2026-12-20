-- The clock behind the weekly report.
--
-- A fixed quarter-hour tick, not a cron expression built from the owner's settings: the day and
-- the hour live in `report_settings`, so changing them from the screen takes effect on the next
-- tick without re-scheduling a job, and without a deploy. The function decides which workspaces
-- are due, and records what it sent.
--
-- The tick is authenticated by a token kept in `private`, a schema PostgREST does not expose, so
-- no client role can read it and no anonymous caller can make the platform send mail.

create table if not exists private.report_tick (
  id    boolean primary key default true check (id),
  token text not null
);

insert into private.report_tick (id, token)
values (true, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

revoke all on table private.report_tick from public, anon, authenticated;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function private.run_report_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_value text;
begin
  select token into token_value from private.report_tick where id;

  perform net.http_post(
    url := 'https://fgrckbfvpztxfjlycdwi.supabase.co/functions/v1/weekly-report',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-report-tick', token_value
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke execute on function private.run_report_tick() from public, anon, authenticated;

-- Every fifteen minutes, forever. `cron.schedule` is idempotent by job name.
select cron.schedule('report-weekly-tick', '*/15 * * * *', $$ select private.run_report_tick() $$);
