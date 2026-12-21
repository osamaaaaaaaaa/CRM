-- A hot lead that went quiet: one manager alert per lead, dismissible with a reason.
--
-- The alert answers one question a manager actually asks: which client showed real interest and
-- then nobody spoke to them again. Both halves come from records the app already keeps.
--
--   engaged   at least one of: a quotation that went out on a deal of this lead
--             (quotations have no lead_id; they link through deals.lead_id), a site visit that
--             actually happened (unit_visits.status = 'done'), or a callback the agent promised
--             (activities.outcome = 'callback').
--   cold      the newest contact activity (call, WhatsApp, meeting, email — the same set the
--             dormant list uses) is more than three days old, or there never was one and the
--             lead itself is that old.
--
-- Two exclusions, both deliberate:
--   * A lead with a follow-up booked for a later day is not cold; somebody has a plan for it,
--     and today's screen already puts it in front of the agent on its own day.
--   * A closed lead (won, lost, or converted to a contact) is not a lead any more.
--
-- One row per lead, and it never becomes a daily nag: dismissing it writes the reason and the
-- alert is gone for that lead for good. The reason is a code from a fixed set; the screen owns
-- the Arabic. There is no cron and no email here — the alert appears where a manager already
-- looks, in the alerts screen and the rail badge.

create table public.lead_cold_dismissals (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  lead_id      uuid not null references public.leads(id) on delete cascade,
  reason       text not null
                 check (reason in ('contacted', 'not_hot', 'wrong_data', 'other')),
  note         text check (note is null or char_length(btrim(note)) between 1 and 300),
  dismissed_by uuid not null default auth.uid() references auth.users(id),
  dismissed_at timestamptz not null default now(),
  unique (tenant_id, lead_id),
  check (reason <> 'other' or note is not null)
);

create index lead_cold_dismissals_lead_idx on public.lead_cold_dismissals (lead_id);

alter table public.lead_cold_dismissals enable row level security;
revoke all on table public.lead_cold_dismissals from anon, authenticated;
grant select, insert on table public.lead_cold_dismissals to authenticated;

-- The alert is the manager's, so only a manager reads the dismissal record. It is a decision
-- log: written once, never edited and never deleted from the app.
create policy lead_cold_dismissals_select on public.lead_cold_dismissals
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

create policy lead_cold_dismissals_insert on public.lead_cold_dismissals
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and (select private.current_member_role()) in ('owner', 'admin')
              and dismissed_by = (select auth.uid())
              and exists (
                select 1 from public.leads l
                where l.id = lead_id
                  and l.tenant_id = (select private.active_tenant_id())
              ));

create trigger lead_cold_dismissals_tenant_immutable
  before update of tenant_id on public.lead_cold_dismissals
  for each row execute function private.reject_tenant_change();

-- One write path, so a dismissal cannot arrive without a reason, cannot be repeated, and cannot
-- be aimed at another tenant's lead.
create or replace function public.dismiss_cold_lead(
  p_lead_id uuid,
  p_reason  text,
  p_note    text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_role   text := private.current_member_role();
  v_note   text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_tenant is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_reason is null or p_reason not in ('contacted', 'not_hot', 'wrong_data', 'other') then
    raise exception 'unknown_dismiss_reason' using errcode = '22023';
  end if;

  if p_reason = 'other' and v_note is null then
    raise exception 'dismiss_note_required' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.leads l
    where l.id = p_lead_id and l.tenant_id = v_tenant
  ) then
    raise exception 'lead_not_in_tenant' using errcode = '42501';
  end if;

  insert into public.lead_cold_dismissals (tenant_id, lead_id, reason, note, dismissed_by)
  values (v_tenant, p_lead_id, p_reason, v_note, (select auth.uid()))
  on conflict (tenant_id, lead_id) do nothing;
end;
$$;

revoke all on function public.dismiss_cold_lead(uuid, text, text) from public, anon;
grant execute on function public.dismiss_cold_lead(uuid, text, text) to authenticated;

-- The alerts function, rebuilt with the cold-lead kind. Everything above it is unchanged.
create or replace function public.attention_items()
returns table (
  kind      text,
  ref_id    uuid,
  title     text,
  detail    text,
  at        timestamptz,
  severity  text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := (select private.active_tenant_id());
  v_role   text := private.current_member_role();
  v_today  date := (now() at time zone 'Africa/Cairo')::date;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Holds about to run out.
  return query
  select 'hold'::text,
         h.id,
         coalesce(u.code, h.customer_name, ''),
         coalesce(p.name, ''),
         h.expires_at,
         case when h.expires_at <= now() + interval '12 hours' then 'danger' else 'warning' end
  from public.unit_holds h
  left join public.units u on u.id = h.unit_id
  left join public.projects p on p.id = u.project_id
  where h.tenant_id = v_tenant
    and h.status = 'active'
    and h.expires_at <= now() + interval '48 hours';

  -- Leads past the tenant's quiet window; dormant_leads() already applies the role rule.
  return query
  select 'lead'::text,
         d.lead_id,
         d.name,
         coalesce(d.last_outcome, ''),
         d.last_contact_at,
         'warning'::text
  from public.dormant_leads(null, null) d;

  -- Commissions that are due, or expected with a due date that has passed.
  return query
  select 'commission'::text,
         c.id,
         d.title,
         coalesce(p.name, ''),
         coalesce(c.due_date::timestamptz, c.created_at),
         case when c.due_date is not null and c.due_date < v_today then 'danger' else 'warning' end
  from public.deal_commissions c
  join public.deals d on d.id = c.deal_id
  left join public.projects p on p.id = c.project_id
  where c.tenant_id = v_tenant
    and (
      c.status = 'due'
      or (c.status = 'expected' and c.due_date is not null and c.due_date <= v_today)
    )
    and (v_role in ('owner', 'admin', 'viewer') or private.commission_shared_with_me(c.id));

  -- The hot lead nobody followed up. detail is the engagement that made it hot; the screen
  -- turns it into words and counts the days from `at`.
  if v_role in ('owner', 'admin') then
    return query
    select 'cold_lead'::text,
           l.id,
           l.name,
           e.engagement,
           coalesce(lc.last_contact_at, l.created_at),
           'warning'::text
    from public.leads l
    join lateral (
      select case
               when exists (
                 select 1
                 from public.deals d
                 join public.quotations q
                   on q.deal_id = d.id
                  and q.tenant_id = d.tenant_id
                 where d.lead_id = l.id
                   and d.tenant_id = v_tenant
                   and q.status = 'sent'
               ) then 'quote'
               when exists (
                 select 1 from public.unit_visits v
                 where v.lead_id = l.id
                   and v.tenant_id = v_tenant
                   and v.status = 'done'
               ) then 'visit'
               when exists (
                 select 1 from public.activities a2
                 where a2.lead_id = l.id
                   and a2.tenant_id = v_tenant
                   and a2.outcome = 'callback'
               ) then 'callback'
             end as engagement
    ) e on e.engagement is not null
    left join lateral (
      select max(a.created_at) as last_contact_at
      from public.activities a
      where a.lead_id = l.id
        and a.tenant_id = v_tenant
        and a.kind in ('call', 'whatsapp', 'meeting', 'email')
    ) lc on true
    where l.tenant_id = v_tenant
      and l.status in ('new', 'contacted', 'qualified')
      and l.converted_contact_id is null
      and coalesce(lc.last_contact_at, l.created_at) < now() - interval '3 days'
      and (l.next_follow_up_at is null or l.next_follow_up_at <= now())
      and not exists (
        select 1 from public.lead_cold_dismissals c
        where c.lead_id = l.id and c.tenant_id = v_tenant
      );
  end if;

  -- Pending approvals are the manager's queue.
  if v_role in ('owner', 'admin') then
    return query
    select 'approval'::text,
           a.id,
           a.reason,
           a.kind,
           a.created_at,
           'warning'::text
    from public.approvals a
    where a.tenant_id = v_tenant
      and a.status = 'pending';
  end if;
end;
$$;

revoke all on function public.attention_items() from public, anon;
grant execute on function public.attention_items() to authenticated;

-- The badge counts. A new return column means a new function, not a replace.
drop function if exists public.attention_counts();

create function public.attention_counts()
returns table (
  holds      bigint,
  leads      bigint,
  commissions bigint,
  approvals  bigint,
  cold_leads bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where kind = 'hold')::bigint,
         count(*) filter (where kind = 'lead')::bigint,
         count(*) filter (where kind = 'commission')::bigint,
         count(*) filter (where kind = 'approval')::bigint,
         count(*) filter (where kind = 'cold_lead')::bigint
  from public.attention_items()
$$;

revoke all on function public.attention_counts() from public, anon;
grant execute on function public.attention_counts() to authenticated;
