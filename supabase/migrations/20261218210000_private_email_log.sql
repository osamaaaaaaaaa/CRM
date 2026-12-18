-- Mail is personal. Neither the tenant owner nor a teammate gets mailbox access.
-- Limits on historical shared activity paths apply to normal roles as well as admins.
create policy email_activities_are_personal on public.activities
  as restrictive for all to authenticated
  using (kind <> 'email' or created_by = (select auth.uid()))
  with check (kind <> 'email' or created_by = (select auth.uid()));

create function private.guard_email_activity_boundary() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (old.kind = 'email' or new.kind = 'email') and
     (old.kind is distinct from new.kind or old.created_by is distinct from new.created_by) then
    raise exception 'email_activity_owner_immutable' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_email_activity_boundary() from public, anon, authenticated;
create trigger email_activity_owner_immutable before update on public.activities
for each row execute function private.guard_email_activity_boundary();

-- Historical audit updates may lack kind because they contain only changed fields.
-- Show an activity audit entry only when there is evidence it was never mail.
create function private.audit_activity_is_not_mail(p_tenant uuid, p_record uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_tenant = (select private.active_tenant_id())
    and not exists (select 1 from public.activity_log a
       where a.table_name = 'activities' and a.tenant_id = p_tenant and a.record_id = p_record
         and ('email' = a.before_values ->> 'kind' or 'email' = a.after_values ->> 'kind'))
    and (exists (select 1 from public.activities a
       where a.id = p_record and a.tenant_id = p_tenant and a.kind <> 'email')
      or exists (select 1 from public.activity_log a where a.table_name = 'activities'
        and a.tenant_id = p_tenant and a.record_id = p_record
        and a.after_values ->> 'kind' <> 'email' and a.action = 'insert'
        and not exists (select 1 from public.activities live where live.id = p_record)))
$$;
revoke all on function private.audit_activity_is_not_mail(uuid,uuid) from public, anon, authenticated;
grant execute on function private.audit_activity_is_not_mail(uuid,uuid) to authenticated;
create policy no_mail_activity_audit on public.activity_log as restrictive for select to authenticated
  using (table_name <> 'activities' or private.audit_activity_is_not_mail(tenant_id, record_id));

alter table public.email_accounts drop constraint email_accounts_user_id_provider_key;
alter table public.email_accounts add unique (tenant_id, user_id, provider);
alter table public.email_accounts add unique (tenant_id, user_id, id);
alter table public.email_credentials add column token_version uuid not null default gen_random_uuid();
create index mail_address_lookup on public.email_accounts(provider, lower(address)) where status='connected';

create table public.mail_connect_attempts (
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  nonce uuid not null unique,
  verifier text not null,
  expires_at timestamptz not null,
  primary key (tenant_id, user_id)
);
alter table public.mail_connect_attempts enable row level security;
revoke all on public.mail_connect_attempts from anon, authenticated;
grant all on public.mail_connect_attempts to service_role;

create table public.mail_record_watches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null,
  account_id uuid not null,
  lead_id uuid references public.leads on delete cascade,
  contact_id uuid references public.contacts on delete cascade,
  company_id uuid references public.companies on delete cascade,
  record_id uuid generated always as (coalesce(lead_id, contact_id, company_id)) stored,
  record_kind text generated always as (case when lead_id is not null then 'lead' when contact_id is not null then 'contact' else 'company' end) stored,
  address text not null,
  page_token text,
  synced_through timestamptz,
  scan_started_at timestamptz,
  next_sync_at timestamptz not null default now(),
  lease uuid,
  check (num_nonnulls(lead_id, contact_id, company_id) = 1),
  foreign key (tenant_id, user_id, account_id) references public.email_accounts(tenant_id, user_id, id) on delete cascade,
  unique (account_id, record_kind, record_id, address)
);
create index mail_record_watches_schedule on public.mail_record_watches(next_sync_at, id);
create index mail_record_watches_lead on public.mail_record_watches(lead_id);
create index mail_record_watches_contact on public.mail_record_watches(contact_id);
create index mail_record_watches_company on public.mail_record_watches(company_id);
alter table public.mail_record_watches enable row level security;
revoke all on public.mail_record_watches from anon, authenticated;
grant all on public.mail_record_watches to service_role;

create table public.mail_record_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null,
  account_id uuid not null,
  lead_id uuid references public.leads on delete cascade,
  contact_id uuid references public.contacts on delete cascade,
  company_id uuid references public.companies on delete cascade,
  record_id uuid generated always as (coalesce(lead_id, contact_id, company_id)) stored,
  record_kind text generated always as (case when lead_id is not null then 'lead' when contact_id is not null then 'contact' else 'company' end) stored,
  address text not null,
  mailbox text not null,
  provider_id text not null,
  thread_id text not null default '',
  internet_id text,
  sender text not null,
  recipient text not null,
  subject text not null,
  snippet text not null default '',
  body text not null,
  message_at timestamptz not null,
  check (num_nonnulls(lead_id, contact_id, company_id) = 1),
  foreign key (tenant_id, user_id, account_id) references public.email_accounts(tenant_id, user_id, id) on delete cascade,
  unique (account_id, mailbox, record_kind, record_id, address, provider_id)
);
create index mail_record_messages_history on public.mail_record_messages(tenant_id, user_id, record_kind, record_id, address, message_at desc, id desc);
create index mail_record_messages_lead on public.mail_record_messages(lead_id);
create index mail_record_messages_contact on public.mail_record_messages(contact_id);
create index mail_record_messages_company on public.mail_record_messages(company_id);
alter table public.mail_record_messages enable row level security;
revoke all on public.mail_record_messages from anon, authenticated;
grant select on public.mail_record_messages to authenticated;
grant all on public.mail_record_messages to service_role;
create policy only_own_record_messages on public.mail_record_messages for select to authenticated
  using (user_id = (select auth.uid()) and tenant_id = (select private.active_tenant_id()));

-- Shared inputs are scoped by a live membership and the current address on a record.
-- A company address must belong to one of its saved contacts.
create function public.mail_record_allowed(p_tenant uuid, p_user uuid, p_kind text, p_id uuid, p_address text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.memberships m join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active' and t.status = 'active')
    and case p_kind
      when 'lead' then exists (select 1 from public.leads l where l.tenant_id = p_tenant and l.id = p_id and lower(btrim(l.email)) = p_address)
      when 'contact' then exists (select 1 from public.contacts c where c.tenant_id = p_tenant and c.id = p_id and lower(btrim(c.email)) = p_address)
      when 'company' then exists (select 1 from public.companies o join public.contacts c on c.company_id = o.id and c.tenant_id = o.tenant_id
        where o.tenant_id = p_tenant and o.id = p_id and lower(btrim(c.email)) = p_address)
      else false end
$$;
revoke all on function public.mail_record_allowed(uuid,uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.mail_record_allowed(uuid,uuid,text,uuid,text) to service_role;

-- The secret never passes through a browser-facing grants path. This commits account
-- metadata and the token together; failure cannot leave a falsely connected account.
create function public.mail_store_connection(p_tenant uuid, p_user uuid, p_address text, p_scopes text[], p_refresh text, p_access text, p_expiry timestamptz, p_nonce uuid)
returns void language plpgsql set search_path = '' as $$
declare v_id uuid; v_previous_address text;
begin
  delete from public.mail_connect_attempts where tenant_id=p_tenant and user_id=p_user and nonce=p_nonce and expires_at>now();
  if not found then raise exception 'invalid_state' using errcode = '42501'; end if;
  perform 1 from public.memberships m join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = p_tenant and m.user_id = p_user and m.status = 'active' and t.status = 'active' for share of m,t;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- Serialize registrations by the provider-confirmed address. A second member cannot
  -- bring the same connected mailbox into another user or company context.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gmail:' || p_address,0));
  if exists (select 1 from public.email_accounts a where a.provider='gmail' and a.status='connected'
    and lower(a.address)=p_address and (a.tenant_id,a.user_id)<>(p_tenant,p_user)) then
    raise exception 'mailbox_already_connected' using errcode = '23505';
  end if;
  select a.address into v_previous_address from public.email_accounts a where a.tenant_id=p_tenant and a.user_id=p_user and a.provider='gmail' for update;
  insert into public.email_accounts(tenant_id,user_id,provider,address,scopes,status)
    values(p_tenant,p_user,'gmail',p_address,p_scopes,'connected')
  on conflict (tenant_id,user_id,provider) do update set address=excluded.address,
    scopes=excluded.scopes,status='connected',connected_at=now() returning id into v_id;
  if v_previous_address is distinct from p_address then
    delete from public.mail_record_watches where account_id=v_id;
  end if;
  insert into public.email_credentials(account_id,refresh_token,access_token,access_expires_at)
    values(v_id,p_refresh,p_access,p_expiry)
  on conflict (account_id) do update set refresh_token=excluded.refresh_token,
    access_token=excluded.access_token,access_expires_at=excluded.access_expires_at,token_version=gen_random_uuid();
end $$;
revoke all on function public.mail_store_connection(uuid,uuid,text,text[],text,text,timestamptz,uuid) from public, anon, authenticated;
grant execute on function public.mail_store_connection(uuid,uuid,text,text[],text,text,timestamptz,uuid) to service_role;

-- The credential generation is used as a compare-and-set guard so a delayed revocation
-- cannot remove credentials installed by a newer connection.
create function public.mail_drop_connection(p_tenant uuid, p_user uuid, p_account uuid, p_version uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.email_accounts a where a.id=p_account and a.user_id=p_user and a.tenant_id=p_tenant for update;
  if not found then return false; end if;
  delete from public.email_credentials c where c.account_id=p_account and c.token_version=p_version;
  if not found then return false; end if;
  update public.mail_record_watches set lease=null where account_id=p_account;
  update public.email_accounts set status='revoked' where id=p_account;
  return true;
end $$;
revoke all on function public.mail_drop_connection(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.mail_drop_connection(uuid,uuid,uuid,uuid) to service_role;

create function public.mail_claim_watches()
returns setof public.mail_record_watches language sql set search_path = '' as $$
  with due as (select w.id from public.mail_record_watches w
    join public.memberships m on m.user_id=w.user_id and m.tenant_id=w.tenant_id and m.status='active'
    join public.tenants t on t.id=w.tenant_id and t.status='active'
    join public.email_accounts a on a.id=w.account_id and a.status='connected'
    where w.next_sync_at <= now() order by w.next_sync_at,w.id limit 6 for update of w skip locked)
  update public.mail_record_watches w set next_sync_at=now()+interval '10 minutes',lease=gen_random_uuid()
  from due where w.id=due.id returning w.*
$$;
revoke all on function public.mail_claim_watches() from public, anon, authenticated;
grant execute on function public.mail_claim_watches() to service_role;

-- Defense in depth for service-side writers and in-flight jobs. The journal must
-- agree with the same tenant, active membership, record and currently bound mailbox.
create function private.guard_mail_record_write() returns trigger
language plpgsql set search_path = '' as $$
declare v_kind text; v_id uuid; v_mailbox text;
begin
  v_id := coalesce(new.lead_id,new.contact_id,new.company_id);
  v_kind := case when new.lead_id is not null then 'lead' when new.contact_id is not null then 'contact' else 'company' end;
  select a.address into v_mailbox from public.email_accounts a
  where a.id=new.account_id and a.tenant_id=new.tenant_id and a.user_id=new.user_id and a.status='connected' for share;
  if not found or not public.mail_record_allowed(new.tenant_id,new.user_id,v_kind,v_id,new.address)
    or (tg_table_name = 'mail_record_messages' and to_jsonb(new)->>'mailbox' is distinct from v_mailbox) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_mail_record_write() from public, anon, authenticated;
create trigger guard_mail_watch_write before insert on public.mail_record_watches
for each row execute function private.guard_mail_record_write();
create trigger guard_mail_message_write before insert or update on public.mail_record_messages
for each row execute function private.guard_mail_record_write();
