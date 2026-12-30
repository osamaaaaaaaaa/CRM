-- ============================================================================
-- Rawafed CRM — Phase 1 consolidated SQL / ملف SQL مجمّع للمرحلة الأولى
-- Date: 2026-12-30 · Branch: muse/crm-professional-phase1
--
-- ما هذا الملف؟ / What is this?
--   كل تغييرات قاعدة البيانات في المرحلة الأولى في ملف واحد، بالترتيب الصحيح،
--   جاهز للنسخ والتشغيل مرة واحدة في Supabase SQL Editor على مشروع CRM.
--   All Phase 1 database changes in one file, in order, ready to paste once
--   into the Supabase SQL Editor of the CRM project.
--
-- قبل التشغيل / Before running:
--   1) خذ نسخة احتياطية (Backup / PITR) من مشروع CRM.
--   2) شغّل استعلامات الفحص قبل التطبيق في آخر هذا الملف (قسم PRE-CHECKS)
--      واقرأ النتائج: خصوصًا قيم حالة الوحدة، أي بيع مزدوج موجود، دفعات
--      تتجاوز إجمالي فاتورة، وتكاملات واتساب بدون app_secret.
--   3) طبّق هذا الملف كله مرة واحدة. أغلب الجمل idempotent (create or
--      replace / if not exists) فإعادة التشغيل آمنة غالبًا، لكن لا تعتمد
--      على ذلك بدل النسخة الاحتياطية.
--
-- بعد SQL / After the SQL, in this order:
--   1) شغّل استعلامات POST-CHECKS في آخر الملف.
--   2) احفظ app_secret لكل تكامل واتساب موجود (الويبهوك بقى fail-closed:
--      بدون السر الرسائل الواردة هتترفض 403). واحفظ اعتماد إرسال التقرير
--      الأسبوعي من كونسول المنصة (platform-report-mail) وتأكد من سر
--      REPORT_CREDENTIAL_KEY في Edge Function secrets. لا أسرار في هذا الملف.
--   3) انشر Edge Functions المحدثة: integrations, ai-assist, weekly-report.
--      واحذف دالة smtp-probe من المشروع الحي وأسرار SMTP بتاعتها لو موجودة
--      (حذفها من الريبو لا يلغي نشرها).
--   4) انشر الفرونت بعد SQL فقط: نموذج/قائمة/استيراد الليدز بيكتبوا ويقروا
--      الأعمدة الجديدة.
--   5) اختبار دخان بحسابات أدوار: owner/admin/sales/viewer/marketing،
--      اشتراك منتهي، واتساب موقّع/غير موقّع، تقرير أسبوعي يدوي، AI،
--      ليد إنشاء/تعديل/استيراد/فلتر حرارة، حجز وحدة وبيعها، فاتورة جزئية.
--
-- ملاحظة وصول / Access note:
--   لم يُطبق أي شيء من هذا على أي مشروع حي بواسطة Muse؛ الوصول الحالي
--   لمشروع Arhboo فقط ومشروع CRM غير ظاهر. التطبيق الحي يحتاج وصول أسامة
--   لمشروع CRM وموافقته.
--
-- الرجوع / Rollback notes:
--   * أقسام الصلاحيات/الاشتراك/الويبهوك: الرجوع عنها يعيد فتح ثغرات
--     (تنزيل الـ owner، bootstrap مفتوح، كتابة باشتراك منتهي، ويبهوك
--     غير موقّع). لا ترجع إلا لو فيه عطل مانع، وأصلح للأمام بدل الرجوع.
--   * حقول الليد: أعمدة nullable/defaults؛ الرجوع الآمن هو ترك الأعمدة
--     ورجوع الكود فقط. حذف الأعمدة يفقد البيانات المدخلة فيها.
--   * حالة الوحدة: القيم الإنجليزية هي قيم القيد أصلًا؛ لا رجوع مطلوب.
--   * المال/التحصيل: الدوال قابلة للاستبدال بالنسخ القديمة من migrations
--     سابقة، لكن ذلك يعيد أخطاء التحصيل والسباقات.
-- ============================================================================

begin;

-- ============================================================================
-- القسم 1: الصلاحيات وبوابة الاشتراك والتقرير الأسبوعي وحد الذكاء الاصطناعي / Security, subscription gate, report tick, AI limit
-- Source migration: supabase/migrations/20261230010000_phase1_security_and_report_tick.sql
-- ============================================================================

-- Phase 1 professional hardening: privilege escalation, subscription gate,
-- weekly-report tick verification, and an AI rate limit.
--
-- Safe on live data: no column drops, no data rewrites. Every change either
-- narrows who may do something or adds a new object.

-- ---------------------------------------------------------------------------------------
-- 1. invite_member: an admin must not demote an existing owner (or edit themselves)
-- ---------------------------------------------------------------------------------------

create or replace function public.invite_member(p_email text, p_role public.member_role)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := (select auth.uid());
  v_tenant  uuid;
  v_role    public.member_role;
  v_target  uuid;
  v_member  uuid;
  v_existing public.member_role;
  v_status  text;
  v_owners  integer;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select m.tenant_id, m.role into v_tenant, v_role
  from public.memberships m
  where m.user_id = v_user and m.status = 'active'
  limit 1;

  if v_tenant is null then
    raise exception 'no_tenant' using errcode = '28000';
  end if;

  if v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_role = 'owner' and v_role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select u.id into v_target
  from auth.users u
  where lower(u.email) = lower(btrim(p_email))
  limit 1;

  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  -- Nobody changes their own role through the invite path.
  if v_target = v_user then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select m.role, m.status into v_existing, v_status
  from public.memberships m
  where m.tenant_id = v_tenant and m.user_id = v_target;

  if v_existing is not null then
    -- Only an owner may change an existing owner's role. This closes the
    -- on-conflict demotion: an admin re-inviting the owner as viewer.
    if v_existing = 'owner' and v_role <> 'owner' then
      raise exception 'not_allowed' using errcode = '42501';
    end if;

    -- The tenant must always keep at least one active owner.
    if v_existing = 'owner' and v_status = 'active' and p_role <> 'owner' then
      select count(*) into v_owners
      from public.memberships m
      where m.tenant_id = v_tenant and m.role = 'owner' and m.status = 'active';
      if v_owners <= 1 then
        raise exception 'last_owner' using errcode = '42501';
      end if;
    end if;
  else
    -- A person active in another tenant gets a readable refusal instead of a
    -- raw unique-violation from memberships_one_active_per_user.
    if exists (
      select 1 from public.memberships m
      where m.user_id = v_target and m.status = 'active'
    ) then
      raise exception 'already_in_another_tenant' using errcode = '23505';
    end if;
  end if;

  insert into public.memberships (tenant_id, user_id, role, status, invited_by)
  values (v_tenant, v_target, p_role, 'active', v_user)
  on conflict (tenant_id, user_id)
    do update set status = 'active', role = excluded.role
  returning id into v_member;

  return v_member;
end;
$$;

revoke all on function public.invite_member(text, public.member_role) from public, anon;
grant execute on function public.invite_member(text, public.member_role) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 2. memberships_delete / tenants_update: read the role from the database,
--    not from a possibly stale JWT claim.
-- ---------------------------------------------------------------------------------------

drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships
  for delete to authenticated
  using (tenant_id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin')
         and role <> 'owner'
         and user_id <> (select auth.uid()));

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
  for update to authenticated
  using (id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'))
  with check (id = (select private.active_tenant_id())
         and (select private.current_member_role()) in ('owner', 'admin'));

-- ---------------------------------------------------------------------------------------
-- 3. bootstrap_platform_admin: closed after first setup.
--    The function stays for a manual, operator-run bootstrap on a fresh
--    database, but no signed-in user may call it through the Data API.
-- ---------------------------------------------------------------------------------------

create or replace function public.bootstrap_platform_admin()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  -- Operator sessions only (SQL editor / service role). A normal signed-in
  -- user can never claim platform admin, even if the table is emptied.
  if session_user in ('authenticated', 'anon') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(918273645);
  if exists (select 1 from public.platform_admins) then
    return false;
  end if;
  insert into public.platform_admins (user_id, note) values (v_user, 'bootstrap');
  return true;
end;
$$;

revoke all on function public.bootstrap_platform_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. Restore the subscription write gate dropped by the marketing-role rewrite.
--    Full current guard (viewer/support/marketing) plus the subscription check.
-- ---------------------------------------------------------------------------------------

create or replace function private.enforce_member_role_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor  uuid := (select auth.uid());
  v_role   text;
  v_kind   text := coalesce(tg_argv[0], 'business');
  v_tenant uuid;
  v_row    jsonb;
  v_old    jsonb;
  v_money  text[];
begin
  -- No end user in the token: service_role, a migration, a seed, the SQL editor.
  if v_actor is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_role := private.current_member_role();

  if v_role is null then
    raise exception 'no_membership' using errcode = '42501';
  end if;

  if v_role = 'viewer' then
    raise exception 'viewer_cannot_write' using errcode = '42501';
  end if;

  -- An expired or canceled subscription may read and export, but not write.
  v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;
  if v_tenant is not null and not private.subscription_allows_writes(v_tenant) then
    raise exception 'subscription_inactive' using errcode = '53401';
  end if;

  if v_kind = 'money' and v_role = 'support' then
    raise exception 'support_cannot_change_money' using errcode = '42501';
  end if;

  if v_kind = 'business' and v_role = 'support' then
    v_row := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
    v_old := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
    v_money := private.money_fields_changed(v_old, v_row);
    if array_length(v_money, 1) > 0 then
      raise exception 'support_cannot_change_money' using errcode = '42501';
    end if;
  end if;

  if v_role = 'marketing' then
    if tg_table_name is distinct from 'leads' then
      raise exception 'marketing_cannot_write' using errcode = '42501';
    end if;

    if tg_op = 'DELETE' then
      raise exception 'marketing_cannot_delete_lead' using errcode = '42501';
    end if;

    if tg_op = 'UPDATE' then
      v_money := private.money_fields_changed(to_jsonb(old), to_jsonb(new));
      if array_length(v_money, 1) > 0 then
        raise exception 'marketing_cannot_change_value' using errcode = '42501';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function private.enforce_member_role_write() from public, anon, authenticated;

-- The gate helper is internal: no signed-in user needs to probe another
-- tenant's subscription state through it.
revoke execute on function private.subscription_allows_writes(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 5. verify_report_tick: the function the weekly-report cron path calls.
--    Service-role only, so it cannot become a token-guessing oracle.
-- ---------------------------------------------------------------------------------------

create or replace function public.verify_report_tick(provided text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select provided is not null
     and provided <> ''
     and exists (
       select 1 from private.report_tick t
       where t.id and t.token = provided
     )
$$;

revoke all on function public.verify_report_tick(text) from public, anon, authenticated;
grant execute on function public.verify_report_tick(text) to service_role;

-- ---------------------------------------------------------------------------------------
-- 6. ai-assist authorization + rate limit.
--    One RPC the edge function calls with the caller's own JWT before any
--    paid provider call: active membership, a role that may use AI,
--    an active subscription, and a fixed hourly window per user.
-- ---------------------------------------------------------------------------------------

create table if not exists private.ai_rate_limits (
  user_id      uuid not null,
  window_start timestamptz not null,
  calls        integer not null default 0,
  primary key (user_id, window_start)
);

revoke all on table private.ai_rate_limits from public, anon, authenticated;

create or replace function public.ai_assist_authorize()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid;
  v_role   text;
  v_window timestamptz := date_trunc('hour', now());
  v_calls  integer;
  v_limit  constant integer := 60;
begin
  if v_user is null then
    return 'unauthorized';
  end if;

  select m.tenant_id, m.role::text into v_tenant, v_role
  from public.memberships m
  where m.user_id = v_user and m.status = 'active'
  limit 1;

  if v_tenant is null then
    return 'no_membership';
  end if;

  if v_role = 'viewer' then
    return 'viewer_cannot_use_ai';
  end if;

  if not private.subscription_allows_writes(v_tenant) then
    return 'subscription_inactive';
  end if;

  insert into private.ai_rate_limits (user_id, window_start, calls)
  values (v_user, v_window, 1)
  on conflict (user_id, window_start)
    do update set calls = private.ai_rate_limits.calls + 1
  returning calls into v_calls;

  if v_calls > v_limit then
    return 'rate_limited';
  end if;

  return 'ok';
end;
$$;

revoke all on function public.ai_assist_authorize() from public, anon;
grant execute on function public.ai_assist_authorize() to authenticated;

-- ============================================================================
-- القسم 2: حالة الوحدة والحجوزات ومنع البيع المزدوج / Unit status, holds, double-sale guard
-- Source migration: supabase/migrations/20261230020000_unit_status_and_hold_safety.sql
-- ============================================================================

-- Unit status unification and hold/deal safety.
--
-- units.status accepts English values only
-- ('available','reserved','contracted','sold'), but the reservation layer
-- wrote Arabic labels into it, so holds never marked a unit reserved and a
-- won deal on a unit failed the check constraint. This migration makes the
-- English values the single vocabulary, stops a second won deal on the same
-- unit, and stops an unrelated deal from releasing somebody else's hold.

-- 1. The label table now holds the stored values themselves.
update private.real_estate_status set label = 'available'  where kind = 'available';
update private.real_estate_status set label = 'reserved'   where kind = 'held';
update private.real_estate_status set label = 'contracted' where kind = 'contracted';
update private.real_estate_status set label = 'sold'       where kind = 'sold';

-- Any unit that somehow carries an Arabic label (manual live edit) is
-- normalised to the English vocabulary. No-op when none exist.
update public.units set status = 'available'  where status = 'متاح';
update public.units set status = 'reserved'   where status = 'محجوز';
update public.units set status = 'contracted' where status = 'متعاقد';
update public.units set status = 'sold'       where status = 'مبيع';

-- 2. One writer, English values, explicit mapping (held -> reserved).
create or replace function private.set_unit_status(
  p_unit_id uuid,
  p_kind    text,
  p_only_if text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text := case p_kind
    when 'available' then 'available'
    when 'held' then 'reserved'
    when 'reserved' then 'reserved'
    when 'contracted' then 'contracted'
    when 'sold' then 'sold'
    else null
  end;
  v_only_if text := case p_only_if
    when 'available' then 'available'
    when 'held' then 'reserved'
    when 'reserved' then 'reserved'
    when 'contracted' then 'contracted'
    when 'sold' then 'sold'
    else null
  end;
begin
  if v_status is null or to_regclass('public.units') is null then
    return;
  end if;

  if p_only_if is null then
    update public.units set status = v_status where id = p_unit_id;
  else
    update public.units set status = v_status
     where id = p_unit_id and status = v_only_if;
  end if;
end;
$$;

revoke all on function private.set_unit_status(uuid, text, text) from public, anon, authenticated;

-- 3. Holding a unit: the unit must exist in the tenant, be available, and
--    the hold must name a customer (lead, contact, or name+phone).
create or replace function public.create_unit_hold(
  p_unit_id       uuid,
  p_hours         integer,
  p_lead_id       uuid default null,
  p_contact_id    uuid default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_note          text default null
)
returns public.unit_holds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_tenant uuid := (select private.active_tenant_id());
  v_hold   public.unit_holds;
  v_status text;
begin
  if v_user is null or v_tenant is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_hours is null or p_hours < 1 or p_hours > 8760 then
    raise exception 'invalid_hold_duration' using errcode = '22023';
  end if;

  if p_lead_id is null and p_contact_id is null
     and (nullif(btrim(coalesce(p_customer_name, '')), '') is null
          or nullif(btrim(coalesce(p_customer_phone, '')), '') is null) then
    raise exception 'hold_customer_required' using errcode = '22023';
  end if;

  -- Clear stale holds first so an expired reservation frees the unit.
  perform private.sweep_unit_holds(p_unit_id);

  -- Lock the unit row: two reps holding the same unit serialise here.
  select u.status into v_status
  from public.units u
  where u.id = p_unit_id and u.tenant_id = v_tenant
  for update;

  if v_status is null then
    raise exception 'unit_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'available' then
    raise exception 'unit_not_available' using errcode = '23505';
  end if;

  begin
    insert into public.unit_holds (
      tenant_id, unit_id, lead_id, contact_id, customer_name, customer_phone,
      expires_at, note, created_by
    ) values (
      v_tenant, p_unit_id, p_lead_id, p_contact_id, p_customer_name, p_customer_phone,
      now() + make_interval(hours => p_hours), p_note, v_user
    )
    returning * into v_hold;
  exception when unique_violation then
    raise exception 'unit_already_held' using errcode = '23505';
  end;

  return v_hold;
end;
$$;

revoke all on function public.create_unit_hold(uuid, integer, uuid, uuid, text, text, text)
  from public, anon;
grant execute on function public.create_unit_hold(uuid, integer, uuid, uuid, text, text, text)
  to authenticated;

-- 4. Double-sale guard: a unit may have at most one won deal. Runs before
--    the write and locks the unit row so concurrent wins serialise.
create or replace function private.guard_unit_double_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_won boolean := false;
begin
  if new.unit_id is null then
    return new;
  end if;

  select ps.is_won into v_won
  from public.pipeline_stages ps
  where ps.id = new.stage_id;

  if not coalesce(v_won, false) then
    return new;
  end if;

  perform 1 from public.units u where u.id = new.unit_id for update;

  if private.unit_has_other_won_deal(new.unit_id, new.id) then
    raise exception 'unit_already_sold' using errcode = '23505';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_unit_double_sale() from public, anon, authenticated;

drop trigger if exists deals_guard_unit_double_sale on public.deals;
create trigger deals_guard_unit_double_sale
  before insert or update of unit_id, stage_id on public.deals
  for each row execute function private.guard_unit_double_sale();

-- 5. Deal -> unit sync that only touches what this deal owns:
--    * a title edit on an open deal releases nothing;
--    * a hold linked to another deal is never released or converted here;
--    * moving a deal off a unit (including to null) cleans the old unit.
create or replace function private.sync_unit_status_from_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_won     boolean := false;
  v_old_won boolean := false;
begin
  if to_regclass('public.units') is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.unit_id is not null then
      select ps.is_won into v_old_won
      from public.pipeline_stages ps where ps.id = old.stage_id;
      if coalesce(v_old_won, false)
         and not private.unit_has_other_won_deal(old.unit_id, old.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      -- Only this deal's own hold is released by deleting the deal.
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'deleted'
       where unit_id = old.unit_id and status = 'active' and deal_id = old.id;
    end if;
    return old;
  end if;

  select ps.is_won into v_won
  from public.pipeline_stages ps where ps.id = new.stage_id;
  v_won := coalesce(v_won, false);

  if tg_op = 'UPDATE' then
    select ps.is_won into v_old_won
    from public.pipeline_stages ps where ps.id = old.stage_id;
    v_old_won := coalesce(v_old_won, false);

    -- The deal left its old unit: free it if this deal had contracted it.
    if old.unit_id is not null and old.unit_id is distinct from new.unit_id then
      if v_old_won and not private.unit_has_other_won_deal(old.unit_id, new.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'manual'
       where unit_id = old.unit_id and status = 'active' and deal_id = new.id;
    end if;
  end if;

  if new.unit_id is null then
    return new;
  end if;

  if v_won then
    perform private.set_unit_status(new.unit_id, 'contracted');
    -- Convert this deal's hold, or an unlinked hold on the unit. A hold
    -- linked to a different deal belongs to that deal and stays untouched.
    update public.unit_holds
       set status = 'converted', released_at = now(), release_reason = 'deal_won',
           deal_id = new.id
     where unit_id = new.unit_id and status = 'active'
       and (deal_id is null or deal_id = new.id);
    return new;
  end if;

  -- Not won: only a deal that used to be won gives the unit back. An open
  -- deal that never contracted the unit changes nothing here.
  if tg_op = 'UPDATE' and v_old_won and old.unit_id = new.unit_id
     and not private.unit_has_other_won_deal(new.unit_id, new.id) then
    perform private.set_unit_status(new.unit_id, 'available', 'contracted');
    update public.unit_holds
       set status = 'released', released_at = now(), release_reason = 'manual'
     where unit_id = new.unit_id and status = 'active' and deal_id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_unit_status_from_deal() from public, anon, authenticated;

-- ============================================================================
-- القسم 3: سلامة المال والتحصيل / Money integrity and collections
-- Source migration: supabase/migrations/20261230030000_money_integrity_and_collections.sql
-- ============================================================================

-- Money integrity: payment races, void races, status re-derivation, and
-- collections that count partial payments.
--
-- Before this migration:
--   * two concurrent payments could both pass the overpayment check;
--   * a payment could land while void_invoice was cancelling the invoice;
--   * editing a sent invoice's discount/lines never re-derived its status;
--   * collections only looked at status = 'sent' and full totals, so the
--     first partial payment made an invoice vanish from collections while
--     its balance was still owed, and Forecast counted only fully paid
--     invoices as collected.

-- 1. Payments lock their invoice row before checking anything. The lock is
--    the same one void_invoice takes, so payment-vs-void and
--    payment-vs-payment serialise on the invoice.
create or replace function private.invoice_payments_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_status text;
  v_total  bigint;
  v_others bigint;
begin
  -- Moving a payment between invoices locks both rows, in id order so two
  -- opposite moves cannot deadlock each other.
  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform 1 from public.invoices i
     where i.id in (old.invoice_id, new.invoice_id)
     order by i.id
     for update;
  end if;

  select i.tenant_id, i.status, i.total_minor
    into v_tenant, v_status, v_total
    from public.invoices i
   where i.id = new.invoice_id
   for update;

  if v_tenant is null then
    raise exception 'invoice_not_found' using errcode = '23503';
  end if;

  new.tenant_id := v_tenant;

  if v_status = 'void' then
    raise exception 'invoice_is_void' using errcode = '22023';
  end if;

  if v_status = 'draft' then
    raise exception 'invoice_is_draft' using errcode = '22023';
  end if;

  select coalesce(sum(p.amount_minor), 0)
    into v_others
    from public.invoice_payments p
   where p.invoice_id = new.invoice_id
     and p.id <> new.id;

  if v_others + new.amount_minor > v_total then
    raise exception 'payment_exceeds_invoice' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function private.invoice_payments_before() from public, anon, authenticated;

-- 2. Invoice validation gains the money guards the direct-update path lacked:
--    voiding with payments (not only through the RPC), shrinking the total
--    below what was already paid, and editing the money of an invoice that
--    already has payments.
create or replace function private.invoices_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lines    integer;
  v_subtotal bigint;
  v_paid     bigint;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'invoice_must_start_as_draft' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;

    return new;
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_paid
    from public.invoice_payments p
   where p.invoice_id = new.id;

  if new.status = 'void' then
    if new.void_reason is null or char_length(btrim(new.void_reason)) < 3 then
      raise exception 'void_reason_required' using errcode = '22023';
    end if;
    if old.status = 'void' and new.void_reason is distinct from old.void_reason then
      raise exception 'invoice_is_void' using errcode = '42501';
    end if;
    if old.status <> 'void' and v_paid > 0 then
      raise exception 'invoice_has_payments' using errcode = '22023';
    end if;
    return new;
  end if;

  if old.status = 'void' and new.status is distinct from old.status then
    raise exception 'invoice_is_void' using errcode = '42501';
  end if;

  -- Once money is recorded, the invoice's money is frozen. Correcting it
  -- means reversing the payment first, then editing, then re-recording.
  if v_paid > 0 and (
       new.discount_minor is distinct from old.discount_minor
       or new.vat_rate_bp is distinct from old.vat_rate_bp
       or new.subtotal_minor is distinct from old.subtotal_minor
       or new.total_minor is distinct from old.total_minor
     ) then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  if new.total_minor < v_paid then
    raise exception 'payment_exceeds_invoice' using errcode = '22023';
  end if;

  if new.status in ('paid', 'partially_paid') and new.status is distinct from old.status then
    if new.status = 'paid' and v_paid < new.total_minor then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;

    if new.status = 'partially_paid' and v_paid <= 0 then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;
  end if;

  if new.status <> 'draft' and new.status is distinct from old.status then
    select count(*), coalesce(sum(l.line_total_minor), 0)
      into v_lines, v_subtotal
      from public.invoice_lines l
     where l.invoice_id = new.id;

    if v_lines = 0 or v_subtotal - new.discount_minor <= 0 then
      raise exception 'invoice_needs_lines' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.invoices_validate() from public, anon, authenticated;

-- 3. Lines of an invoice with payments are frozen too: the recalc they
--    trigger would otherwise rewrite a paid invoice's total.
create or replace function private.invoice_lines_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice_tenant uuid;
  v_paid           bigint;
begin
  select i.tenant_id into v_invoice_tenant
  from public.invoices i
  where i.id = coalesce(new.invoice_id, old.invoice_id);

  if v_invoice_tenant is null then
    raise exception 'invoice_not_found' using errcode = '23503';
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_paid
    from public.invoice_payments p
   where p.invoice_id = coalesce(new.invoice_id, old.invoice_id);

  if v_paid > 0 then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  new.tenant_id := v_invoice_tenant;
  new.line_total_minor := (new.unit_price_minor * new.quantity_milli + 500) / 1000;
  return new;
end;
$$;

revoke all on function private.invoice_lines_before() from public, anon, authenticated;

drop trigger if exists invoice_lines_before_write on public.invoice_lines;
create trigger invoice_lines_before_write
  before insert or update or delete on public.invoice_lines
  for each row execute function private.invoice_lines_before();

-- 4. Re-derive payment state whenever totals move (discount/rate edit or a
--    line change), so status can never disagree with the money.
create or replace function private.invoices_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal bigint;
  v_base     bigint;
  v_vat      bigint;
  v_discount bigint;
begin
  select coalesce(sum(l.line_total_minor), 0)
    into v_subtotal
  from public.invoice_lines l
  where l.invoice_id = new.id;

  v_discount := least(new.discount_minor, v_subtotal);
  v_base := v_subtotal - v_discount;
  v_vat := (v_base * new.vat_rate_bp + 5000) / 10000;

  if new.subtotal_minor <> v_subtotal
     or new.discount_minor <> v_discount
     or new.vat_minor <> v_vat
     or new.total_minor <> v_base + v_vat then
    update public.invoices
       set subtotal_minor = v_subtotal,
           discount_minor = v_discount,
           vat_minor = v_vat,
           total_minor = v_base + v_vat
     where id = new.id;
    perform private.recalc_invoice_payment_state(new.id);
  end if;

  return null;
end;
$$;

revoke all on function private.invoices_after_update() from public, anon, authenticated;

create or replace function private.invoice_lines_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_invoice_totals(old.invoice_id);
    perform private.recalc_invoice_payment_state(old.invoice_id);
    return null;
  end if;

  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    perform private.recalc_invoice_totals(old.invoice_id);
    perform private.recalc_invoice_payment_state(old.invoice_id);
  end if;

  perform private.recalc_invoice_totals(new.invoice_id);
  perform private.recalc_invoice_payment_state(new.invoice_id);
  return null;
end;
$$;

revoke all on function private.invoice_lines_after() from public, anon, authenticated;

-- 5. Collections count what is still owed: sent AND partially paid, at
--    balance (total minus receipts), never below zero.
create or replace function public.collections_totals(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with owed as (
    select
      i.id,
      greatest(i.total_minor - coalesce(p.paid_minor, 0), 0)::bigint as balance_minor,
      i.buyer_name,
      case
        when i.due_date is null then 0
        else greatest(0, p_today - i.due_date)
      end as days_late
    from public.invoices i
    left join (
      select invoice_id, sum(amount_minor) as paid_minor
      from public.invoice_payments
      group by invoice_id
    ) p on p.invoice_id = i.id
    where i.status in ('sent', 'partially_paid')
      and i.total_minor - coalesce(p.paid_minor, 0) > 0
  ),
  bucketed as (
    select
      o.id,
      o.balance_minor,
      o.buyer_name,
      case
        when o.days_late = 0 then 'not_due'
        when o.days_late <= 30 then 'late_1_30'
        when o.days_late <= 60 then 'late_31_60'
        else 'late_60_plus'
      end as bucket
    from owed o
  )
  select jsonb_build_object(
    'outstandingMinor', coalesce((select sum(balance_minor) from bucketed), 0)::bigint,
    'overdueMinor', coalesce((select sum(balance_minor) from bucketed where bucket <> 'not_due'), 0)::bigint,
    'owedCount', (select count(*) from bucketed)::bigint,
    'collectedMinor', coalesce((
      select sum(p.amount_minor)
      from public.invoice_payments p
      join public.invoices i on i.id = p.invoice_id
      where i.status <> 'void'
    ), 0)::bigint,
    'paidCount', (select count(*) from public.invoices i where i.status = 'paid')::bigint,
    'draftCount', (select count(*) from public.invoices i where i.status = 'draft')::bigint,
    'customerCount', (
      select count(distinct lower(btrim(regexp_replace(buyer_name, '\s+', ' ', 'g'))))
      from bucketed
    )::bigint,
    'buckets', jsonb_build_array(
      jsonb_build_object(
        'bucket', 'not_due',
        'count', (select count(*) from bucketed where bucket = 'not_due')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'not_due'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_1_30',
        'count', (select count(*) from bucketed where bucket = 'late_1_30')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_1_30'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_31_60',
        'count', (select count(*) from bucketed where bucket = 'late_31_60')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_31_60'), 0)::bigint
      ),
      jsonb_build_object(
        'bucket', 'late_60_plus',
        'count', (select count(*) from bucketed where bucket = 'late_60_plus')::bigint,
        'amountMinor', coalesce((select sum(balance_minor) from bucketed where bucket = 'late_60_plus'), 0)::bigint
      )
    )
  );
$$;

revoke all on function public.collections_totals(date) from public, anon;
grant execute on function public.collections_totals(date) to authenticated;

create or replace function public.collections_customers(
  p_today date,
  p_limit integer default 25,
  p_offset integer default 0,
  p_search text default null,
  p_sort text default 'overdue',
  p_dir text default 'desc',
  p_bucket text default null
)
returns table (
  customer_key      text,
  name              text,
  contact_id        uuid,
  company_id        uuid,
  outstanding_minor bigint,
  overdue_minor     bigint,
  invoice_count     bigint,
  oldest_due_date   date,
  max_days_late     integer,
  chase_invoice_id  uuid,
  total_count       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with owed as (
    select
      i.id,
      greatest(i.total_minor - coalesce(p.paid_minor, 0), 0)::bigint as balance_minor,
      i.buyer_name,
      i.contact_id,
      i.company_id,
      i.due_date,
      case when i.due_date is null then 0 else greatest(0, p_today - i.due_date) end as days_late
    from public.invoices i
    left join (
      select invoice_id, sum(amount_minor) as paid_minor
      from public.invoice_payments
      group by invoice_id
    ) p on p.invoice_id = i.id
    where i.status in ('sent', 'partially_paid')
      and i.total_minor - coalesce(p.paid_minor, 0) > 0
  ),
  in_bucket as (
    select o.*
    from owed o
    where p_bucket is null
      or btrim(p_bucket) = ''
      or (p_bucket = 'not_due' and o.days_late = 0)
      or (p_bucket = 'late_1_30' and o.days_late between 1 and 30)
      or (p_bucket = 'late_31_60' and o.days_late between 31 and 60)
      or (p_bucket = 'late_60_plus' and o.days_late > 60)
  ),
  grouped as (
    select
      lower(btrim(regexp_replace(o.buyer_name, '\s+', ' ', 'g'))) as customer_key,
      min(btrim(regexp_replace(o.buyer_name, '\s+', ' ', 'g'))) as name,
      (array_agg(o.contact_id order by o.contact_id nulls last))[1] as contact_id,
      (array_agg(o.company_id order by o.company_id nulls last))[1] as company_id,
      sum(o.balance_minor)::bigint as outstanding_minor,
      coalesce(sum(o.balance_minor) filter (where o.days_late > 0), 0)::bigint as overdue_minor,
      count(*)::bigint as invoice_count,
      min(o.due_date) as oldest_due_date,
      max(o.days_late)::integer as max_days_late,
      (array_agg(o.id order by o.days_late desc, coalesce(o.due_date, '9999-12-31'::date) asc))[1] as chase_invoice_id
    from in_bucket o
    group by 1
  ),
  filtered as (
    select g.*
    from grouped g
    where p_search is null
      or btrim(p_search) = ''
      or g.name ilike '%' || btrim(p_search) || '%'
  ),
  counted as (
    select f.*, count(*) over ()::bigint as total_count
    from filtered f
  )
  select
    o.customer_key, o.name, o.contact_id, o.company_id, o.outstanding_minor, o.overdue_minor,
    o.invoice_count, o.oldest_due_date, o.max_days_late, o.chase_invoice_id, o.total_count
  from counted o
  order by
    case when p_dir = 'asc' then
      case p_sort when 'name' then o.name end
    end asc nulls last,
    case when p_dir = 'desc' then
      case p_sort when 'name' then o.name end
    end desc nulls last,
    case when p_dir = 'asc' then
      case p_sort
        when 'outstanding' then o.outstanding_minor
        when 'count' then o.invoice_count
        when 'days' then o.max_days_late::bigint
        else o.overdue_minor
      end
    end asc nulls last,
    case when p_dir = 'desc' then
      case p_sort
        when 'outstanding' then o.outstanding_minor
        when 'count' then o.invoice_count
        when 'days' then o.max_days_late::bigint
        else o.overdue_minor
      end
    end desc nulls last,
    o.customer_key asc
  limit greatest(coalesce(p_limit, 25), 0)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.collections_customers(date, integer, integer, text, text, text, text)
  from public, anon;
grant execute on function public.collections_customers(date, integer, integer, text, text, text, text)
  to authenticated;

-- 6. Forecast "collected in range" counts receipts in the range, partial
--    payments included, instead of only invoices that reached paid.
create or replace function public.collected_in_range(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'paidCount', count(distinct p.invoice_id)::bigint,
    'collectedMinor', coalesce(sum(p.amount_minor), 0)::bigint
  )
  from public.invoice_payments p
  join public.invoices i on i.id = p.invoice_id
  where i.status <> 'void'
    and p.paid_on >= (p_from at time zone 'Africa/Cairo')::date
    and p.paid_on < (p_to at time zone 'Africa/Cairo')::date;
$$;

revoke all on function public.collected_in_range(timestamptz, timestamptz) from public, anon;
grant execute on function public.collected_in_range(timestamptz, timestamptz) to authenticated;

-- ============================================================================
-- القسم 4: حقول الليد الاحترافية / Professional lead fields
-- Source migration: supabase/migrations/20261230040000_lead_professional_fields.sql
-- ============================================================================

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

-- ============================================================================
-- القسم 5: اتساق الأرقام وربط الوحدة بالصفقة / Consistency follow-ups
-- Source migration: supabase/migrations/20261230050000_consistency_followups.sql
-- ============================================================================

-- Consistency follow-ups: dashboard outstanding at balance, paid states
-- cannot be walked back by hand, and units.deal_id follows the won deal.

create or replace function public.dashboard_snapshot(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with stage_deals as (
    select d.amount_minor, s.is_won, s.is_lost, s.probability
    from public.deals d
    join public.pipeline_stages s on s.id = d.stage_id
  )
  select jsonb_build_object(
    'leads', (select count(*) from public.leads)::bigint,
    'deals', (select count(*) from public.deals)::bigint,
    'contacts', (select count(*) from public.contacts)::bigint,
    'companies', (select count(*) from public.companies)::bigint,
    'units', (select count(*) from public.units)::bigint,
    'availableUnits', (select count(*) from public.units where status = 'available')::bigint,
    'visitsUpcoming', (
      select count(*) from public.unit_visits
      where scheduled_at >= (p_today::timestamp at time zone 'Africa/Cairo')
    )::bigint,
    'openTasks', (
      select count(*) from public.activities where completed_at is null
    )::bigint,
    'openValueMinor', coalesce((select sum(amount_minor) from stage_deals where not is_won and not is_lost), 0)::bigint,
    'weightedMinor', coalesce((select sum(round(amount_minor * probability / 100.0)) from stage_deals where not is_won and not is_lost), 0)::bigint,
    'wonValueMinor', coalesce((select sum(amount_minor) from stage_deals where is_won), 0)::bigint,
    'lostValueMinor', coalesce((select sum(amount_minor) from stage_deals where is_lost), 0)::bigint,
    'outstandingMinor', coalesce((
      select sum(greatest(i.total_minor - coalesce(p.paid_minor, 0), 0))
      from public.invoices i
      left join (
        select invoice_id, sum(amount_minor) as paid_minor
        from public.invoice_payments group by invoice_id
      ) p on p.invoice_id = i.id
      where i.status in ('sent', 'partially_paid')
    ), 0)::bigint
  );
$$;

revoke all on function public.dashboard_snapshot(date) from public, anon;
grant execute on function public.dashboard_snapshot(date) to authenticated;

create or replace function private.invoices_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lines    integer;
  v_subtotal bigint;
  v_paid     bigint;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'invoice_must_start_as_draft' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;

    return new;
  end if;

  select coalesce(sum(p.amount_minor), 0) into v_paid
    from public.invoice_payments p
   where p.invoice_id = new.id;

  if new.status = 'void' then
    if new.void_reason is null or char_length(btrim(new.void_reason)) < 3 then
      raise exception 'void_reason_required' using errcode = '22023';
    end if;
    if old.status = 'void' and new.void_reason is distinct from old.void_reason then
      raise exception 'invoice_is_void' using errcode = '42501';
    end if;
    if old.status <> 'void' and v_paid > 0 then
      raise exception 'invoice_has_payments' using errcode = '22023';
    end if;
    return new;
  end if;

  if old.status = 'void' and new.status is distinct from old.status then
    raise exception 'invoice_is_void' using errcode = '42501';
  end if;

  -- Once money is recorded, the invoice's money is frozen. Correcting it
  -- means reversing the payment first, then editing, then re-recording.
  if v_paid > 0 and (
       new.discount_minor is distinct from old.discount_minor
       or new.vat_rate_bp is distinct from old.vat_rate_bp
       or new.subtotal_minor is distinct from old.subtotal_minor
       or new.total_minor is distinct from old.total_minor
     ) then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  -- Paid states are derived from receipts, never set by hand: an invoice
  -- with money on it cannot be walked back to draft or sent.
  if v_paid > 0 and old.status in ('paid', 'partially_paid')
     and new.status in ('draft', 'sent') then
    raise exception 'invoice_money_locked' using errcode = '22023';
  end if;

  if new.total_minor < v_paid then
    raise exception 'payment_exceeds_invoice' using errcode = '22023';
  end if;

  if new.status in ('paid', 'partially_paid') and new.status is distinct from old.status then
    if new.status = 'paid' and v_paid < new.total_minor then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;

    if new.status = 'partially_paid' and v_paid <= 0 then
      raise exception 'invoice_paid_needs_payments' using errcode = '22023';
    end if;
  end if;

  if new.status <> 'draft' and new.status is distinct from old.status then
    select count(*), coalesce(sum(l.line_total_minor), 0)
      into v_lines, v_subtotal
      from public.invoice_lines l
     where l.invoice_id = new.id;

    if v_lines = 0 or v_subtotal - new.discount_minor <= 0 then
      raise exception 'invoice_needs_lines' using errcode = '22023';
    end if;

    if new.due_date is null then
      raise exception 'invoice_due_date_required' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.invoices_validate() from public, anon, authenticated;

create or replace function private.sync_unit_status_from_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_won     boolean := false;
  v_old_won boolean := false;
begin
  if to_regclass('public.units') is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if old.unit_id is not null then
      select ps.is_won into v_old_won
      from public.pipeline_stages ps where ps.id = old.stage_id;
      if coalesce(v_old_won, false)
         and not private.unit_has_other_won_deal(old.unit_id, old.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      -- Only this deal's own hold is released by deleting the deal.
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'deleted'
       where unit_id = old.unit_id and status = 'active' and deal_id = old.id;
    end if;
    return old;
  end if;

  select ps.is_won into v_won
  from public.pipeline_stages ps where ps.id = new.stage_id;
  v_won := coalesce(v_won, false);

  if tg_op = 'UPDATE' then
    select ps.is_won into v_old_won
    from public.pipeline_stages ps where ps.id = old.stage_id;
    v_old_won := coalesce(v_old_won, false);

    -- The deal left its old unit: free it if this deal had contracted it.
    if old.unit_id is not null and old.unit_id is distinct from new.unit_id then
      if v_old_won and not private.unit_has_other_won_deal(old.unit_id, new.id) then
        perform private.set_unit_status(old.unit_id, 'available', 'contracted');
      end if;
      update public.unit_holds
         set status = 'released', released_at = now(), release_reason = 'manual'
       where unit_id = old.unit_id and status = 'active' and deal_id = new.id;
    end if;
  end if;

  if new.unit_id is null then
    return new;
  end if;

  if v_won then
    perform private.set_unit_status(new.unit_id, 'contracted');
    update public.units set deal_id = new.id where id = new.unit_id;
    -- Convert this deal's hold, or an unlinked hold on the unit. A hold
    -- linked to a different deal belongs to that deal and stays untouched.
    update public.unit_holds
       set status = 'converted', released_at = now(), release_reason = 'deal_won',
           deal_id = new.id
     where unit_id = new.unit_id and status = 'active'
       and (deal_id is null or deal_id = new.id);
    return new;
  end if;

  -- Not won: only a deal that used to be won gives the unit back. An open
  -- deal that never contracted the unit changes nothing here.
  if tg_op = 'UPDATE' and v_old_won and old.unit_id = new.unit_id
     and not private.unit_has_other_won_deal(new.unit_id, new.id) then
    perform private.set_unit_status(new.unit_id, 'available', 'contracted');
    update public.units set deal_id = null where id = new.unit_id and deal_id = new.id;
    update public.unit_holds
       set status = 'released', released_at = now(), release_reason = 'manual'
     where unit_id = new.unit_id and status = 'active' and deal_id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_unit_status_from_deal() from public, anon, authenticated;

commit;

-- ============================================================================
-- PRE-CHECKS (read-only) — شغّلها قبل التطبيق واقرأ النتائج
-- انسخ كل استعلام لوحده في SQL Editor. لا تغيّر أي بيانات.
-- ============================================================================
-- 1) قيم حالة الوحدة الحالية:
--    select status, count(*) from public.units group by status order by status;
-- 2) بيع مزدوج موجود أصلًا (أكتر من صفقة won على نفس الوحدة):
--    select d.unit_id, count(*) from public.deals d
--    join public.pipeline_stages ps on ps.id = d.stage_id
--    where ps.is_won and d.unit_id is not null
--    group by d.unit_id having count(*) > 1;
-- 3) حجوزات نشطة على وحدات متعاقد عليها/مباعة:
--    select h.id, h.unit_id, u.status from public.unit_holds h
--    join public.units u on u.id = h.unit_id
--    where h.status = 'active' and u.status in ('contracted','sold');
-- 4) دفعات تتجاوز إجمالي فاتورتها، وفواتير ملغية عليها دفعات:
--    select i.id, i.status, i.total_minor, sum(p.amount_minor) as paid
--    from public.invoices i join public.invoice_payments p on p.invoice_id = i.id
--    group by i.id having sum(p.amount_minor) > i.total_minor or i.status = 'void';
-- 5) عدد مديري المنصة (لو صفر، bootstrap كان مفتوحًا لأول حساب):
--    select count(*) from public.platform_admins;
-- 6) هل اعتماد إرسال التقرير محفوظ؟ (وجود فقط، بدون عرض أي سر)
--    select count(*) from public.platform_report_mail;
-- 7) تكاملات واتساب بدون app_secret (هتقف واردها بعد النشر لحد ما يتحفظ):
--    راجع شاشة التكاملات في التطبيق لكل شركة، أو جدول أسرار التكاملات
--    عندك، وتأكد أن كل واتساب عنده app_secret محفوظ.

-- ============================================================================
-- POST-CHECKS (read-only) — شغّلها بعد التطبيق
-- ============================================================================
-- 1) الدوال الجديدة موجودة:
--    select proname from pg_proc
--    where proname in ('verify_report_tick','ai_assist_authorize','create_unit_hold','void_invoice')
--    order by proname;
-- 2) authenticated لا يستطيع تنفيذ verify_report_tick:
--    select has_function_privilege('authenticated','public.verify_report_tick(text)','execute');
--    -- المتوقع: false
-- 3) أعمدة الليد الجديدة:
--    select column_name, column_default from information_schema.columns
--    where table_schema='public' and table_name='leads'
--      and column_name in ('campaign_name','interested_project_id','purpose','heat','payment_method')
--    order by column_name;
-- 4) حالة الوحدة كلها إنجليزية:
--    select status, count(*) from public.units group by status order by status;
-- 5) التحصيل يشمل partially_paid (استبدل التاريخ بتاريخ اليوم):
--    select public.collections_totals(current_date);
