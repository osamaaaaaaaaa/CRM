-- Professional lead fields for Egyptian real-estate brokerages.
--
-- Everything is nullable or defaulted, so existing rows and the current
-- client keep working before and after this migration. Budget range,
-- target area, unit type and rooms already live in match_criteria; this
-- adds what a brokerage actually qualifies on and had nowhere to put:
-- campaign, interested project/developer, purpose, purchase timeline,
-- heat, payment preference, preferred contact, residence and nationality.

alter table public.leads
  add column if not exists campaign_name text
    check (campaign_name is null or char_length(btrim(campaign_name)) between 1 and 160),
  add column if not exists interested_project_id uuid
    references public.projects(id) on delete set null,
  add column if not exists interested_developer text
    check (interested_developer is null
           or char_length(btrim(interested_developer)) between 1 and 160),
  add column if not exists purpose text
    check (purpose is null or purpose in ('residence', 'investment', 'both')),
  add column if not exists purchase_timeline text
    check (purchase_timeline is null
           or purchase_timeline in ('immediate', 'within_3_months', 'within_6_months',
                                    'within_year', 'over_year')),
  add column if not exists heat text not null default 'warm'
    check (heat in ('hot', 'warm', 'cold')),
  add column if not exists payment_method text
    check (payment_method is null
           or payment_method in ('cash', 'installments', 'mortgage', 'either')),
  add column if not exists down_payment_minor bigint
    check (down_payment_minor is null or down_payment_minor >= 0),
  add column if not exists monthly_installment_minor bigint
    check (monthly_installment_minor is null or monthly_installment_minor >= 0),
  add column if not exists preferred_contact text
    check (preferred_contact is null
           or preferred_contact in ('call', 'whatsapp', 'email', 'sms')),
  add column if not exists preferred_contact_time text
    check (preferred_contact_time is null
           or preferred_contact_time in ('morning', 'afternoon', 'evening', 'anytime')),
  add column if not exists residence_country text
    check (residence_country is null
           or char_length(btrim(residence_country)) between 1 and 80),
  add column if not exists nationality text
    check (nationality is null or char_length(btrim(nationality)) between 1 and 80);

create index if not exists leads_tenant_heat_idx
  on public.leads (tenant_id, heat);
create index if not exists leads_tenant_purpose_idx
  on public.leads (tenant_id, purpose);
create index if not exists leads_interested_project_idx
  on public.leads (interested_project_id)
  where interested_project_id is not null;
create index if not exists leads_tenant_campaign_idx
  on public.leads (tenant_id, campaign_name)
  where campaign_name is not null;

comment on column public.leads.heat is
  'Qualification temperature: hot, warm, cold. Distinct from priority, which is work order.';
comment on column public.leads.campaign_name is
  'Marketing campaign that produced the lead, free text as named by the tenant.';
