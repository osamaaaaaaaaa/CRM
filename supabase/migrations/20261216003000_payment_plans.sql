-- Payment plans and the installment schedule they generate.
--
-- A plan belongs to one deal (the contract). It carries the money the customer signed for:
-- the contract total, the down payment paid on signing, how many installments follow and how
-- often they fall. Saving a plan writes the whole schedule in the same transaction, so the
-- dates and the amounts are computed in one place, by the database, and never re-derived by a
-- screen. `src/features/paymentPlans/schedule.ts` mirrors these rules for the preview, and its
-- tests pin the two together.
--
-- Money is integer piastres in every *_minor column, like the rest of the app.
--
-- Rounding rule, applied by private.build_installment_schedule():
--   remaining        = total_minor - down_payment_minor
--   base             = remaining / installments_count              (bigint division)
--   installment i<N  = base
--   installment N    = remaining - base * (installments_count - 1)
-- so the schedule always sums to the contract total exactly, to the piastre.
--
-- Due dates are Cairo calendar dates one frequency step apart from the start date:
-- monthly = 1 month, quarterly = 3 months, yearly = 12 months, added with
-- make_interval(months => n). Postgres clamps a month-end start date to the last day of a
-- shorter month (31 Jan + 1 month = 28 Feb), and addMonthsKey() in the client clamps the same
-- way, so the preview and the saved schedule cannot disagree.
--
-- An installment is not a second kind of receivable: it becomes an invoice, which is what the
-- collections screen, the aging buckets and the payment reminders already work on.
-- installments.invoice_id is that link, and a plan whose installments carry invoices past draft
-- is locked against regeneration rather than silently renumbered or orphaned.
--
-- Both tables are read-only to the client (select only, one policy). The schedule is written
-- by the RPCs below, which are security definer and check the tenant themselves; a client that
-- could insert an installment directly could create a row no invoice will ever match, and the
-- plan would then disagree with the money.

create table public.payment_plans (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null default private.current_tenant_id()
                       references public.tenants(id) on delete cascade,
  deal_id            uuid not null references public.deals(id) on delete cascade,
  total_minor        bigint not null check (total_minor > 0),
  down_payment_minor bigint not null default 0 check (down_payment_minor >= 0),
  installments_count integer not null check (installments_count between 1 and 600),
  frequency          text not null default 'monthly'
                       check (frequency in ('monthly', 'quarterly', 'yearly')),
  start_date         date not null,
  vat_rate_bp        integer not null default 0 check (vat_rate_bp between 0 and 10000),
  notes              text,
  created_by         uuid not null default auth.uid() references auth.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- A plan with the whole price paid up front finances nothing; that contract needs no schedule.
  check (down_payment_minor < total_minor)
);

-- One contract, one plan. Two plans on a deal would invoice the same unit twice.
create unique index payment_plans_deal_uniq on public.payment_plans (deal_id);
create index payment_plans_tenant_idx on public.payment_plans (tenant_id, created_at desc);

alter table public.payment_plans enable row level security;
revoke all on table public.payment_plans from anon, authenticated;
grant select on table public.payment_plans to authenticated;

create policy payment_plans_select on public.payment_plans
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger payment_plans_tenant_immutable before update of tenant_id
  on public.payment_plans
  for each row execute function private.reject_tenant_change();

create trigger payment_plans_touch before update on public.payment_plans
  for each row execute function private.touch_updated_at();

create table public.installments (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null default private.current_tenant_id()
                 references public.tenants(id) on delete cascade,
  plan_id      uuid not null references public.payment_plans(id) on delete cascade,
  seq          integer not null check (seq >= 0),
  kind         text not null check (kind in ('down_payment', 'installment')),
  due_date     date not null,
  amount_minor bigint not null check (amount_minor > 0),
  invoice_id   uuid references public.invoices(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (plan_id, seq),
  -- Only the down payment sits at seq 0, so the installment number the customer hears on the
  -- phone is the seq the database holds.
  check ((kind = 'down_payment') = (seq = 0))
);

create index installments_plan_due_idx on public.installments (plan_id, due_date asc);
create index installments_tenant_due_idx on public.installments (tenant_id, due_date asc);
create index installments_invoice_idx on public.installments (invoice_id);

alter table public.installments enable row level security;
revoke all on table public.installments from anon, authenticated;
grant select on table public.installments to authenticated;

create policy installments_select on public.installments
  for select to authenticated
  using (tenant_id = (select private.active_tenant_id()));

create trigger installments_tenant_immutable before update of tenant_id
  on public.installments
  for each row execute function private.reject_tenant_change();

create trigger installments_touch before update on public.installments
  for each row execute function private.touch_updated_at();

create or replace function private.plan_frequency_months(p_frequency text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_frequency
           when 'monthly' then 1
           when 'quarterly' then 3
           when 'yearly' then 12
         end
$$;

revoke all on function private.plan_frequency_months(text) from public, anon, authenticated;

-- One place for the input rules, so create and replace cannot drift apart.
create or replace function private.validate_plan_input(
  p_total_minor        bigint,
  p_down_payment_minor bigint,
  p_installments       integer,
  p_frequency          text,
  p_start_date         date,
  p_vat_rate_bp        integer
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_total_minor is null or p_total_minor <= 0 then
    raise exception 'payment_plan_invalid_total' using errcode = '22023';
  end if;

  if p_down_payment_minor is null or p_down_payment_minor < 0
     or p_down_payment_minor >= p_total_minor then
    raise exception 'payment_plan_invalid_down_payment' using errcode = '22023';
  end if;

  if p_installments is null or p_installments < 1 or p_installments > 600 then
    raise exception 'payment_plan_invalid_count' using errcode = '22023';
  end if;

  if p_frequency is null or p_frequency not in ('monthly', 'quarterly', 'yearly') then
    raise exception 'payment_plan_invalid_frequency' using errcode = '22023';
  end if;

  if p_start_date is null then
    raise exception 'payment_plan_invalid_start' using errcode = '22023';
  end if;

  if p_vat_rate_bp is null or p_vat_rate_bp < 0 or p_vat_rate_bp > 10000 then
    raise exception 'payment_plan_invalid_vat' using errcode = '22023';
  end if;

  -- Every installment has to carry at least one piastre, or the schedule holds a zero row that
  -- looks like a paid installment.
  if (p_total_minor - p_down_payment_minor) < p_installments then
    raise exception 'payment_plan_installments_too_small' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.validate_plan_input(bigint, bigint, integer, text, date, integer)
  from public, anon, authenticated;

create or replace function private.build_installment_schedule(
  p_plan_id   uuid,
  p_tenant_id uuid,
  p_total     bigint,
  p_down      bigint,
  p_count     integer,
  p_frequency text,
  p_start     date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remaining bigint := p_total - p_down;
  v_base      bigint := (p_total - p_down) / p_count;
  v_months    integer := private.plan_frequency_months(p_frequency);
  v_seq       integer := 0;
  v_i         integer;
  v_amount    bigint;
begin
  if p_down > 0 then
    insert into public.installments (tenant_id, plan_id, seq, kind, due_date, amount_minor)
    values (p_tenant_id, p_plan_id, 0, 'down_payment', p_start, p_down);
  end if;

  for v_i in 1..p_count loop
    v_seq := v_seq + 1;
    if v_i = p_count then
      -- The last installment absorbs the remainder, so the schedule sums to the contract total.
      v_amount := v_remaining - v_base * (p_count - 1);
    else
      v_amount := v_base;
    end if;

    insert into public.installments (tenant_id, plan_id, seq, kind, due_date, amount_minor)
    values (
      p_tenant_id,
      p_plan_id,
      v_seq,
      'installment',
      (p_start + make_interval(months => v_i * v_months))::date,
      v_amount
    );
  end loop;
end;
$$;

revoke all on function private.build_installment_schedule(uuid, uuid, bigint, bigint, integer, text, date)
  from public, anon, authenticated;

-- Every invoice this plan created, unless one of them has left draft. Called before a
-- regeneration or a delete, so a plan can never leave a sent invoice behind that nothing points
-- at, and can never duplicate one either.
create or replace function private.drop_plan_invoices(p_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issued integer;
begin
  select count(*)
    into v_issued
  from public.installments i
  join public.invoices v on v.id = i.invoice_id
  where i.plan_id = p_plan_id
    and v.status <> 'draft';

  if v_issued > 0 then
    raise exception 'payment_plan_invoices_issued' using errcode = '23514';
  end if;

  delete from public.invoices v
  using public.installments i
  where i.plan_id = p_plan_id
    and v.id = i.invoice_id;
end;
$$;

revoke all on function private.drop_plan_invoices(uuid) from public, anon, authenticated;

-- Issue the invoice for every installment that is due and has none yet. The down payment is
-- always issued: it is what the customer pays on signing, whatever the start date says.
-- Idempotent: an installment that already has an invoice is skipped, so the button can be
-- pressed twice without numbering two invoices for one installment.
--
-- The invoice is a draft, exactly like one written on the invoice screen: nothing has been sent
-- to the customer yet, so the plan stays correctable and collections does not chase a document
-- nobody has seen. Sending it is the user's act on the invoice screen, and that is what locks
-- the plan.
create or replace function public.issue_installment_invoices(
  p_plan_id            uuid,
  p_horizon_days       integer,
  p_line_template      text,
  p_down_line_template text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant   uuid := private.active_tenant_id();
  v_plan     public.payment_plans%rowtype;
  v_deal     record;
  v_row      record;
  v_invoice  uuid;
  v_count    integer := 0;
  v_total    integer;
  v_today    date := (now() at time zone 'Africa/Cairo')::date;
  v_issue    date;
  v_seller   text;
  v_buyer    text;
  v_desc     text;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select p.* into v_plan
  from public.payment_plans p
  where p.id = p_plan_id and p.tenant_id = v_tenant;

  if v_plan.id is null then
    raise exception 'payment_plan_not_found' using errcode = '42501';
  end if;

  select d.title, d.company_id, d.contact_id into v_deal
  from public.deals d
  where d.id = v_plan.deal_id;

  select coalesce(t.name, '') into v_seller
  from public.tenants t
  where t.id = v_tenant;

  -- A contract with no company and no contact is billed to the deal's own title, which is what
  -- the invoice screen would show too.
  select coalesce(
           (select c.name from public.companies c where c.id = v_deal.company_id),
           (select ct.name from public.contacts ct where ct.id = v_deal.contact_id),
           v_deal.title
         )
    into v_buyer;

  select coalesce(max(i.seq), 0) into v_total
  from public.installments i
  where i.plan_id = v_plan.id;

  for v_row in
    select i.*
    from public.installments i
    where i.plan_id = v_plan.id
      and i.invoice_id is null
      and (i.kind = 'down_payment' or i.due_date <= v_today + coalesce(p_horizon_days, 0))
    order by i.seq asc
  loop
    if v_row.kind = 'down_payment' then
      v_desc := replace(p_down_line_template, '{deal}', v_deal.title);
    else
      v_desc := replace(
        replace(
          replace(p_line_template, '{n}', v_row.seq::text),
          '{count}', v_total::text
        ),
        '{deal}', v_deal.title
      );
    end if;

    -- An installment that is already late is billed on the day it became payable: the invoices
    -- table refuses a due date before the issue date, and back-dating the billing to the due date
    -- is the reading that keeps both dates true.
    v_issue := least(v_row.due_date, v_today);

    insert into public.invoices (
      tenant_id, status, issue_date, due_date, deal_id, company_id, contact_id,
      seller_name, buyer_name, vat_rate_bp, created_by
    ) values (
      v_tenant, 'draft', v_issue, v_row.due_date, v_plan.deal_id, v_deal.company_id,
      v_deal.contact_id, v_seller, v_buyer, v_plan.vat_rate_bp, auth.uid()
    )
    returning id into v_invoice;

    insert into public.invoice_lines (
      tenant_id, invoice_id, position, description, quantity_milli, unit_price_minor, created_by
    ) values (
      v_tenant, v_invoice, 10, left(v_desc, 300), 1000, v_row.amount_minor, auth.uid()
    );

    update public.installments
       set invoice_id = v_invoice
     where id = v_row.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.issue_installment_invoices(uuid, integer, text, text)
  from public, anon;
grant execute on function public.issue_installment_invoices(uuid, integer, text, text)
  to authenticated;

create or replace function public.create_payment_plan(
  p_deal_id            uuid,
  p_total_minor        bigint,
  p_down_payment_minor bigint,
  p_installments       integer,
  p_frequency          text,
  p_start_date         date,
  p_vat_rate_bp        integer,
  p_notes              text,
  p_line_template      text,
  p_down_line_template text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_plan   public.payment_plans%rowtype;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- A definer function bypasses RLS, so this is what stops a plan being written onto another
  -- tenant's deal.
  if not exists (select 1 from public.deals d
                  where d.id = p_deal_id and d.tenant_id = v_tenant) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  perform private.validate_plan_input(
    p_total_minor, p_down_payment_minor, p_installments, p_frequency, p_start_date, p_vat_rate_bp);

  if exists (select 1 from public.payment_plans p where p.deal_id = p_deal_id) then
    raise exception 'payment_plan_exists' using errcode = '23505';
  end if;

  insert into public.payment_plans (
    tenant_id, deal_id, total_minor, down_payment_minor, installments_count,
    frequency, start_date, vat_rate_bp, notes, created_by
  ) values (
    v_tenant, p_deal_id, p_total_minor, p_down_payment_minor, p_installments,
    p_frequency, p_start_date, p_vat_rate_bp, nullif(btrim(p_notes), ''), auth.uid()
  )
  returning * into v_plan;

  perform private.build_installment_schedule(
    v_plan.id, v_tenant, v_plan.total_minor, v_plan.down_payment_minor,
    v_plan.installments_count, v_plan.frequency, v_plan.start_date);

  perform public.issue_installment_invoices(
    v_plan.id, 0, p_line_template, p_down_line_template);

  return v_plan.id;
end;
$$;

revoke all on function public.create_payment_plan(
  uuid, bigint, bigint, integer, text, date, integer, text, text, text) from public, anon;
grant execute on function public.create_payment_plan(
  uuid, bigint, bigint, integer, text, date, integer, text, text, text) to authenticated;

create or replace function public.replace_payment_plan(
  p_plan_id            uuid,
  p_total_minor        bigint,
  p_down_payment_minor bigint,
  p_installments       integer,
  p_frequency          text,
  p_start_date         date,
  p_vat_rate_bp        integer,
  p_notes              text,
  p_line_template      text,
  p_down_line_template text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_plan   public.payment_plans%rowtype;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select p.* into v_plan
  from public.payment_plans p
  where p.id = p_plan_id and p.tenant_id = v_tenant;

  if v_plan.id is null then
    raise exception 'payment_plan_not_found' using errcode = '42501';
  end if;

  perform private.validate_plan_input(
    p_total_minor, p_down_payment_minor, p_installments, p_frequency, p_start_date, p_vat_rate_bp);

  -- Refuses when a generated invoice has been sent or paid, and clears the drafts otherwise.
  perform private.drop_plan_invoices(v_plan.id);

  delete from public.installments i where i.plan_id = v_plan.id;

  update public.payment_plans p
     set total_minor        = p_total_minor,
         down_payment_minor = p_down_payment_minor,
         installments_count = p_installments,
         frequency          = p_frequency,
         start_date         = p_start_date,
         vat_rate_bp        = p_vat_rate_bp,
         notes              = nullif(btrim(p_notes), '')
   where p.id = v_plan.id
  returning * into v_plan;

  perform private.build_installment_schedule(
    v_plan.id, v_tenant, v_plan.total_minor, v_plan.down_payment_minor,
    v_plan.installments_count, v_plan.frequency, v_plan.start_date);

  perform public.issue_installment_invoices(
    v_plan.id, 0, p_line_template, p_down_line_template);

  return v_plan.id;
end;
$$;

revoke all on function public.replace_payment_plan(
  uuid, bigint, bigint, integer, text, date, integer, text, text, text) from public, anon;
grant execute on function public.replace_payment_plan(
  uuid, bigint, bigint, integer, text, date, integer, text, text, text) to authenticated;

create or replace function public.delete_payment_plan(p_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.active_tenant_id();
  v_plan   public.payment_plans%rowtype;
begin
  if v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select p.* into v_plan
  from public.payment_plans p
  where p.id = p_plan_id and p.tenant_id = v_tenant;

  if v_plan.id is null then
    raise exception 'payment_plan_not_found' using errcode = '42501';
  end if;

  perform private.drop_plan_invoices(v_plan.id);

  delete from public.payment_plans p where p.id = v_plan.id;
end;
$$;

revoke all on function public.delete_payment_plan(uuid) from public, anon;
grant execute on function public.delete_payment_plan(uuid) to authenticated;
