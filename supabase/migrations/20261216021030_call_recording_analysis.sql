-- 20261216021030_call_recording_analysis.sql
-- Call recording, Arabic transcription and sales analysis for leads and deals.
--
-- A rep records the call on his own phone (the other party knows), then uploads
-- the audio file here. The audio lives in the private `call-recordings` bucket,
-- reached only through short-lived signed URLs, one folder per tenant.
-- Transcription and analysis run in the `ai-assist` edge function; this
-- migration stores their output on the call row and reports per rep.

begin;

-- ---------------------------------------------------------------------------
-- 1. The call entry
-- ---------------------------------------------------------------------------
create table if not exists public.call_recordings (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants(id) on delete cascade,
  lead_id               uuid references public.leads(id) on delete cascade,
  deal_id               uuid references public.deals(id) on delete cascade,
  owner_id              uuid references auth.users(id) on delete set null,
  title                 text,
  recorded_at           timestamptz not null default now(),
  duration_seconds      integer,
  file_path             text not null,
  file_name             text,
  file_size_bytes       bigint,
  mime_type             text,
  status                text not null default 'uploaded',
  transcript            text,
  transcription_error   text,
  summary               text,
  objections            jsonb not null default '[]'::jsonb,
  next_step             text,
  next_step_due         date,
  tone                  text,
  intent_score          integer,
  analysis              jsonb,
  analysed_at           timestamptz,
  rep_word_count        integer,
  customer_word_count   integer,
  talk_ratio            numeric(4,3),
  rep_questions         integer,
  objections_total      integer,
  objections_answered   integer,
  created_by            uuid not null default auth.uid() references auth.users(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint call_recordings_status_check
    check (status in ('uploaded', 'transcribing', 'transcribed', 'failed', 'analysed')),
  constraint call_recordings_target_check
    check (lead_id is not null or deal_id is not null),
  constraint call_recordings_duration_check
    check (duration_seconds is null or (duration_seconds > 0 and duration_seconds <= 7200)),
  constraint call_recordings_tone_check
    check (tone is null or tone in ('متحمس', 'متردد', 'رافض', 'محايد')),
  constraint call_recordings_intent_check
    check (intent_score is null or (intent_score >= 0 and intent_score <= 100)),
  constraint call_recordings_talk_ratio_check
    check (talk_ratio is null or (talk_ratio >= 0 and talk_ratio <= 1))
);

comment on table public.call_recordings is
  'A recorded sales call: private audio file, Arabic transcript, and the model reading of it (summary, objections, next step, tone, buying intent).';
comment on column public.call_recordings.file_path is
  'Object path inside the private call-recordings bucket: <tenant_id>/<call uuid>/<file>.';
comment on column public.call_recordings.tone is
  'Customer tone as read by the model: متحمس / متردد / رافض / محايد. A model reading, not a fact.';
comment on column public.call_recordings.intent_score is
  'Buying-intent score 0-100 read by the model from the transcript. A model reading, not a fact.';
comment on column public.call_recordings.talk_ratio is
  'Rep share of spoken words (0-1), only set when the transcript labels the speakers.';
comment on column public.call_recordings.status is
  'uploaded -> transcribing -> transcribed -> analysed; failed keeps the audio and the error.';

create index if not exists call_recordings_tenant_time_idx
  on public.call_recordings (tenant_id, recorded_at desc);
create index if not exists call_recordings_lead_idx on public.call_recordings (lead_id);
create index if not exists call_recordings_deal_idx on public.call_recordings (deal_id);
create index if not exists call_recordings_owner_idx on public.call_recordings (owner_id);

drop trigger if exists call_recordings_audit on public.call_recordings;
create trigger call_recordings_audit
  after insert or delete or update on public.call_recordings
  for each row execute function private.audit_row();

drop trigger if exists call_recordings_role_guard on public.call_recordings;
create trigger call_recordings_role_guard
  before insert or delete or update on public.call_recordings
  for each row execute function private.enforce_member_role_write('business');

drop trigger if exists call_recordings_tenant_immutable on public.call_recordings;
create trigger call_recordings_tenant_immutable
  before update of tenant_id on public.call_recordings
  for each row execute function private.reject_tenant_change();

drop trigger if exists call_recordings_touch on public.call_recordings;
create trigger call_recordings_touch
  before update on public.call_recordings
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row level security: one tenant per row, same shape as leads and deals
-- ---------------------------------------------------------------------------
alter table public.call_recordings enable row level security;

drop policy if exists call_recordings_select on public.call_recordings;
create policy call_recordings_select on public.call_recordings
  for select using (tenant_id = (select private.active_tenant_id()));

drop policy if exists call_recordings_insert on public.call_recordings;
create policy call_recordings_insert on public.call_recordings
  for insert with check (
    tenant_id = (select private.active_tenant_id())
    and created_by = (select auth.uid())
    and (select private.can_write_business())
  );

drop policy if exists call_recordings_update on public.call_recordings;
create policy call_recordings_update on public.call_recordings
  for update using (
    tenant_id = (select private.active_tenant_id())
    and (select private.can_write_business())
  ) with check (
    tenant_id = (select private.active_tenant_id())
    and (select private.can_write_business())
  );

drop policy if exists call_recordings_delete on public.call_recordings;
create policy call_recordings_delete on public.call_recordings
  for delete using (
    tenant_id = (select private.active_tenant_id())
    and (select private.can_write_business())
  );

revoke all on public.call_recordings from anon;
grant select, insert, update, delete on public.call_recordings to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Private audio bucket, one folder per tenant, signed URLs only
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'call-recordings',
  'call-recordings',
  false,
  26214400, -- 25 MB
  array[
    'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/m4a', 'audio/x-m4a',
    'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg', 'audio/webm',
    'audio/3gpp', 'audio/aac'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists call_recordings_files_select on storage.objects;
create policy call_recordings_files_select on storage.objects
  for select using (
    bucket_id = 'call-recordings'
    and (storage.foldername(name))[1] = ((select private.active_tenant_id()))::text
  );

drop policy if exists call_recordings_files_insert on storage.objects;
create policy call_recordings_files_insert on storage.objects
  for insert with check (
    bucket_id = 'call-recordings'
    and (storage.foldername(name))[1] = ((select private.active_tenant_id()))::text
    and (select private.can_write_business())
  );

drop policy if exists call_recordings_files_update on storage.objects;
create policy call_recordings_files_update on storage.objects
  for update using (
    bucket_id = 'call-recordings'
    and (storage.foldername(name))[1] = ((select private.active_tenant_id()))::text
    and (select private.can_write_business())
  );

drop policy if exists call_recordings_files_delete on storage.objects;
create policy call_recordings_files_delete on storage.objects
  for delete using (
    bucket_id = 'call-recordings'
    and (storage.foldername(name))[1] = ((select private.active_tenant_id()))::text
    and (select private.can_write_business())
  );

-- ---------------------------------------------------------------------------
-- 4. مندوب performance: owner / admin only, over a date range
-- ---------------------------------------------------------------------------
create or replace function public.rep_call_performance(p_from date, p_to date)
returns table (
  rep_id                uuid,
  rep_name              text,
  calls_total           bigint,
  calls_analysed        bigint,
  avg_duration_seconds  integer,
  avg_talk_ratio        numeric,
  avg_questions         numeric,
  objections_total      bigint,
  objections_answered   bigint,
  avg_intent_score      numeric,
  leads_called          bigint,
  leads_won             bigint
)
language plpgsql
stable
security definer
set search_path = public, private, auth
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'bad_range' using errcode = '22007';
  end if;

  return query
  with scoped as (
    select c.*
      from public.call_recordings c
     where c.tenant_id = v_tenant
       and c.recorded_at >= p_from::timestamptz
       and c.recorded_at < (p_to + 1)::timestamptz
  ), won as (
    select distinct d.lead_id
      from public.deals d
      join public.pipeline_stages ps on ps.id = d.stage_id
     where d.tenant_id = v_tenant
       and ps.is_won
       and d.lead_id is not null
  )
  select
    coalesce(s.owner_id, s.created_by) as rep_id,
    coalesce(u.email::text, '') as rep_name,
    count(*) as calls_total,
    count(*) filter (where s.status = 'analysed') as calls_analysed,
    round(avg(s.duration_seconds) filter (where s.status = 'analysed'))::integer
      as avg_duration_seconds,
    round(avg(s.talk_ratio) filter (where s.talk_ratio is not null), 3) as avg_talk_ratio,
    round(avg(s.rep_questions) filter (where s.status = 'analysed'), 1) as avg_questions,
    coalesce(sum(s.objections_total) filter (where s.status = 'analysed'), 0)
      as objections_total,
    coalesce(sum(s.objections_answered) filter (where s.status = 'analysed'), 0)
      as objections_answered,
    round(avg(s.intent_score) filter (where s.intent_score is not null), 1)
      as avg_intent_score,
    count(distinct s.lead_id) filter (where s.lead_id is not null) as leads_called,
    count(distinct s.lead_id) filter (
      where s.lead_id is not null and s.lead_id in (select w.lead_id from won w)
    ) as leads_won
  from scoped s
  left join auth.users u on u.id = coalesce(s.owner_id, s.created_by)
  group by 1, 2
  order by 4 desc, 3 desc;
end;
$$;

comment on function public.rep_call_performance(date, date) is
  'Per-salesperson call performance for owner/admin over [p_from, p_to]: analysed calls, average length, talk ratio, questions, objections and how many of those leads became deals. Empty result means there is not enough data.';

revoke all on function public.rep_call_performance(date, date) from public;
revoke all on function public.rep_call_performance(date, date) from anon;
grant execute on function public.rep_call_performance(date, date) to authenticated;

commit;
