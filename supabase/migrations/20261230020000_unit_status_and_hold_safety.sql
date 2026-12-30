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
