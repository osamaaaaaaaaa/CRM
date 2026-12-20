-- تقرير الأسبوع بالإيميل: the platform's sending credential and each workspace's schedule.
--
-- Three tables, each with one job:
--   platform_report_mail  one row for the whole platform: the address every report leaves as,
--                         and the credential that sends it. Never readable by a client.
--   report_settings       one row per workspace: on/off, who receives it, which day and hour.
--   report_sends          one row per attempt, so «وصل ولا لأ» has an answer instead of a guess.
--
-- The credential is not a column anybody can select: the table has RLS on and no policy at all,
-- so `authenticated` and `anon` read zero rows even as the platform owner. The value is written
-- and read only by the edge functions, with the service role, encrypted with AES-GCM under a key
-- that lives in the function's secrets and nowhere else. A dump of this table alone is useless.

create table public.platform_report_mail (
  id           boolean primary key default true check (id),
  provider     text not null default 'gmail_smtp'
                 check (provider in ('gmail_smtp', 'gmail_oauth', 'api_key')),
  sender_email text not null check (sender_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  ciphertext   text,
  connected_at timestamptz,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id)
);

comment on table public.platform_report_mail is
  'The platform sending account. One row, no client policies: only the edge functions touch it.';

alter table public.platform_report_mail enable row level security;
revoke all on table public.platform_report_mail from anon, authenticated;

create table public.report_settings (
  tenant_id   uuid primary key default private.current_tenant_id()
                references public.tenants(id) on delete cascade,
  enabled     boolean not null default false,
  recipients  text[] not null default '{}'
                check (array_length(recipients, 1) is null or array_length(recipients, 1) <= 50),
  weekday     smallint not null default 0 check (weekday between 0 and 6),
  send_hour   smallint not null default 8 check (send_hour between 0 and 23),
  send_minute smallint not null default 0 check (send_minute between 0 and 59),
  last_sent_at timestamptz,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id)
);

comment on table public.report_settings is
  'Per workspace: whether the weekly report is sent, to whom, and when. The owner writes it.';

create index report_settings_due_idx on public.report_settings (weekday, send_hour, send_minute)
  where enabled;

alter table public.report_settings enable row level security;
revoke all on table public.report_settings from anon, authenticated;
grant select, insert, update on table public.report_settings to authenticated;

create policy report_settings_select on public.report_settings
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create policy report_settings_insert on public.report_settings
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) = 'owner');

create policy report_settings_update on public.report_settings
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) = 'owner')
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) = 'owner');

create trigger report_settings_tenant_immutable before update of tenant_id on public.report_settings
  for each row execute function private.reject_tenant_change();
create trigger report_settings_touch before update on public.report_settings
  for each row execute function private.touch_updated_at();

create table public.report_sends (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants(id) on delete cascade,
  sent_at             timestamptz not null default now(),
  period_from         date not null,
  period_to           date not null,
  recipients          text[] not null,
  status              text not null check (status in ('sent', 'failed')),
  error               text,
  provider_message_id text
);

create index report_sends_tenant_idx on public.report_sends (tenant_id, sent_at desc);

alter table public.report_sends enable row level security;
revoke all on table public.report_sends from anon, authenticated;
grant select on table public.report_sends to authenticated;

create policy report_sends_select on public.report_sends
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));
