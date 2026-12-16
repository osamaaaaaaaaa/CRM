-- The owner console's data, and the prices a signed-out visitor is allowed to see.
--
-- Five additions. Four are `security definer` and refuse a caller who is not a platform
-- admin, exactly like the activation functions they sit next to. The first is the one thing
-- a visitor needs: the live prices on the landing page, which until now were a mirror file
-- in the browser because `public.plans` grants `select` to `authenticated` only.
--
--   public.public_plans()                  active plans, prices only, readable by anon
--   public.platform_tenant_activity()      the last write per tenant, from the audit log
--   public.platform_tenant_billing()       the payment recorded on each subscription
--   public.platform_extend_subscription()  add paid periods without losing the days left
--   public.platform_resume_subscription()  lift a suspension without re-selling the period
--
-- Short statements on purpose: the dashboard SQL editor drops everything past about 430
-- characters of a filled statement, so each one is applied on its own.
--
-- Nothing here changes a table, a column, a grant on an existing table, or a policy. The
-- tenant app reads the same rows it read before; `public_plans()` returns prices and limits
-- only, never a tenant, a member or a payment.

-- ---------------------------------------------------------------------------------------
-- 1. The prices on the landing page
-- ---------------------------------------------------------------------------------------

create or replace function public.public_plans()
returns table (
  code text,
  price_month_minor bigint,
  price_year_minor bigint,
  max_users integer,
  max_leads integer,
  module_count integer,
  trial_days integer,
  sort_order integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.code,
    p.price_month_minor,
    p.price_year_minor,
    p.max_users,
    p.max_leads,
    coalesce(array_length(p.modules, 1), 0),
    p.trial_days,
    p.sort_order
  from public.plans p
  where p.is_active
  order by p.sort_order, p.code
$$;

comment on function public.public_plans() is
  'The active plans as a marketing page may show them: price, limits, module count, trial.';

revoke all on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. When a tenant last touched anything
-- ---------------------------------------------------------------------------------------

create or replace function public.platform_tenant_activity()
returns table (
  tenant_id uuid,
  last_activity_at timestamptz,
  events_30d integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  return query
    select
      a.tenant_id,
      max(a.occurred_at) as last_activity_at,
      (count(*) filter (where a.occurred_at >= now() - interval '30 days'))::integer
        as events_30d
    from public.activity_log a
    group by a.tenant_id;
end;
$$;

revoke all on function public.platform_tenant_activity() from public, anon;
grant execute on function public.platform_tenant_activity() to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. The payment facts already stored on each subscription
-- ---------------------------------------------------------------------------------------

create or replace function public.platform_tenant_billing()
returns table (
  tenant_id uuid,
  plan_code text,
  status text,
  billing_interval text,
  amount_minor bigint,
  payment_method text,
  payment_reference text,
  notes text,
  activated_at timestamptz,
  canceled_at timestamptz,
  cancel_at_period_end boolean,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  return query
    select
      s.tenant_id, s.plan_code, s.status, s.billing_interval, s.amount_minor,
      s.payment_method, s.payment_reference, s.notes, s.activated_at, s.canceled_at,
      s.cancel_at_period_end, s.trial_ends_at, s.current_period_start,
      s.current_period_end, s.updated_at
    from public.subscriptions s;
end;
$$;

revoke all on function public.platform_tenant_billing() from public, anon;
grant execute on function public.platform_tenant_billing() to authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. Extending a running period
-- ---------------------------------------------------------------------------------------

create or replace function public.platform_extend_subscription(
  p_tenant uuid,
  p_periods integer,
  p_payment_method text default null,
  p_payment_reference text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_interval text;
  v_plan     text;
  v_end      timestamptz;
  v_base     timestamptz;
  v_price    bigint;
  v_amount   bigint;
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;
  if p_periods is null or p_periods < 1 or p_periods > 36 then
    raise exception 'invalid_periods' using errcode = '22023';
  end if;
  if p_payment_method is not null
     and p_payment_method not in ('bank_transfer', 'cash', 'wallet', 'other') then
    raise exception 'unknown_payment_method' using errcode = '22023';
  end if;

  select s.billing_interval, s.plan_code, s.current_period_end
    into v_interval, v_plan, v_end
  from public.subscriptions s
  where s.tenant_id = p_tenant;

  if v_plan is null then
    raise exception 'subscription_not_found' using errcode = 'P0002';
  end if;

  select case when v_interval = 'year' then p.price_year_minor else p.price_month_minor end
    into v_price
  from public.plans p
  where p.code = v_plan;

  if v_price is null then
    raise exception 'unknown_plan' using errcode = '22023';
  end if;

  -- Days already paid for are never thrown away: the extension starts at the later of the
  -- current period end and now, which is what `platform_activate_subscription` cannot do.
  v_base := greatest(coalesce(v_end, now()), now());
  v_amount := v_price * p_periods;

  update public.subscriptions s
  set status = 'active',
      current_period_start = coalesce(s.current_period_start, now()),
      current_period_end = case
        when v_interval = 'year' then v_base + make_interval(years => p_periods)
        else v_base + make_interval(months => p_periods)
      end,
      trial_ends_at = null,
      canceled_at = null,
      cancel_at_period_end = false,
      amount_minor = v_amount,
      payment_method = p_payment_method,
      payment_reference = nullif(btrim(coalesce(p_payment_reference, '')), ''),
      notes = nullif(btrim(coalesce(p_note, '')), '')
  where s.tenant_id = p_tenant;
end;
$$;

revoke all on function public.platform_extend_subscription(uuid, integer, text, text, text)
  from public, anon;
grant execute on function public.platform_extend_subscription(uuid, integer, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------------------
-- 5. Lifting a suspension
-- ---------------------------------------------------------------------------------------

create or replace function public.platform_resume_subscription(
  p_tenant uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'not_platform_admin' using errcode = '42501';
  end if;

  update public.subscriptions s
  set status = 'active',
      canceled_at = null,
      cancel_at_period_end = false,
      current_period_end = case
        when s.current_period_end is null or s.current_period_end < now() then
          case
            when s.billing_interval = 'year' then now() + interval '1 year'
            else now() + interval '1 month'
          end
        else s.current_period_end
      end,
      notes = coalesce(nullif(btrim(coalesce(p_note, '')), ''), s.notes)
  where s.tenant_id = p_tenant;

  if not found then
    raise exception 'subscription_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.platform_resume_subscription(uuid, text) from public, anon;
grant execute on function public.platform_resume_subscription(uuid, text) to authenticated;
