-- دور الماركتنج: يدخل الليدز ويقرأ أداءها، ومش بيمسك صفقة ولا جنيه.
--
-- The company asked for a fourth desk: the person who buys the ads and enters the leads. Until
-- now the enum was owner/admin/sales/support/viewer, so that person had to be invited as a
-- sales member — which handed them every deal, every invoice and every commission in the
-- company, because `sales` writes the business tables and the money tables both.
--
-- This migration adds the role and the smallest write path that makes the job possible:
--
--   role             leads            everything else
--   owner, admin     write            write (unchanged)
--   sales            write            business + money (unchanged)
--   support          write            business, but no money column (unchanged)
--   viewer           read             read (unchanged)
--   marketing        insert, update   read only: no deal, no price, no invoice, no collection,
--                    (not delete)     no commission, no company setting, no activity
--
-- Three pieces, in this order:
--
--   1. The enum value. `alter type ... add value` is allowed inside a transaction from
--      Postgres 12 on, but the new value cannot be *used* in the transaction that adds it.
--      That is why every comparison below is written against `::text`: the invite constraint
--      compares `role::text`, and the guard compares the text that
--      `private.current_member_role()` already returns. Nothing in this file needs the enum
--      label to exist yet, so the whole file applies as one transaction.
--
--   2. The invite constraint. `team_invites.role` carried `check (role in ('admin', 'sales',
--      'support', 'viewer'))`, which is the list of roles an owner may hand out; a marketing
--      member cannot be created until the list grows. Owner is still absent on purpose: only
--      `invite_member` and the owner himself create an owner, never an invitation link.
--
--   3. The write path. The role guard already refuses a viewer everywhere and refuses money
--      columns to the support desk, but it has no notion of a role that may write one table.
--      Marketing gets exactly that: leads, and nothing else. The policies on the other
--      business tables call `private.can_write_business()`, which does not list marketing, so
--      PostgREST refuses those writes before the trigger is even reached; the guard covers the
--      `security definer` RPCs, where no policy runs. `convert_lead_to_contact()` is the one
--      that matters: it inserts a contact, a company and a deal, and today it checks only that
--      a user and a tenant exist.
--
-- What is deliberately *not* here:
--
--   * No change to `private.can_write_business()` or `private.can_write_money()`. Adding
--     marketing to either would hand it contacts, companies, projects, units, activities,
--     deals, invoices and commissions in one line.
--   * No change to the lead-distribution rotation. Its eligible-role list is
--     `('owner', 'admin', 'sales')` in `private.pick_lead_owner()`, `private.next_lead_owner()`,
--     `private.normalise_distribution_rule()`, `public.list_distribution_rules()` and
--     `public.set_distribution_rule()`. Marketing is not in any of them, so a lead marketing
--     enters is never handed to another member by the rotation — it stays unowned until a
--     manager assigns it, which is exactly the queue the marketing screen shows. The lists are
--     left as they are rather than re-written, so nothing about who may receive a lead changes.
--   * No delete for marketing. `leads_delete` keeps calling `can_write_business()`.
--   * No new table, no new column, no dropped-and-recreated table. The only drop is the invite
--     constraint, which has to change its value list.

-- 1. The role -------------------------------------------------------------------------------

alter type public.member_role add value if not exists 'marketing';

-- 2. The invitation list ---------------------------------------------------------------------

alter table public.team_invites drop constraint if exists team_invites_role_check;

alter table public.team_invites
  add constraint team_invites_role_check
  check (role::text in ('admin', 'sales', 'support', 'viewer', 'marketing'));

comment on constraint team_invites_role_check on public.team_invites is
  'The roles an invitation may carry. Owner is not here: an owner is made by invite_member or by creating the company.';

-- 3. Who may write a lead --------------------------------------------------------------------

-- A lead writer: everyone who could already write one, plus the marketing desk. Kept separate
-- from `can_write_business()` so that adding the role here cannot leak into the other tables
-- that share that helper.
create or replace function private.can_write_lead()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.current_member_role() in ('owner', 'admin', 'sales', 'support', 'marketing'), false)
$$;

revoke execute on function private.can_write_lead() from public, anon;
grant  execute on function private.can_write_lead() to authenticated;

-- The same predicate the role-enforcement migration built, with the lead writer in place of the
-- business writer. Insert and update only: deleting a lead stays a manager's and a rep's move,
-- so a lead that was entered by mistake is removed by the person who owns the number.
drop policy if exists leads_insert on public.leads;
create policy leads_insert on public.leads
  for insert to authenticated
  with check (tenant_id = (select private.active_tenant_id())
              and created_by = (select auth.uid())
              and (select private.can_write_lead()));

drop policy if exists leads_update on public.leads;
create policy leads_update on public.leads
  for update to authenticated
  using (tenant_id = (select private.active_tenant_id()) and (select private.can_write_lead()))
  with check (tenant_id = (select private.active_tenant_id()) and (select private.can_write_lead()));

-- 4. The guard, for the paths a policy never sees --------------------------------------------

-- Rewritten whole, because a plpgsql function cannot be patched. Every branch above the
-- marketing one is the code that was already running, character for character; the new branch
-- is the last one, so a marketing member is checked after the viewer and the support rules and
-- cannot change what those two are refused.
--
-- Marketing is allowed one table, and on it not the money. A lead carries `amount_minor` — the
-- value the deal is expected to be worth — and moving that number is a pricing decision, so an
-- update that changes it is refused. An insert is left alone: the importer writes whatever
-- amount the sheet carries, and refusing it there would fail a marketing import row by row on
-- a column the file happened to have.
create or replace function private.enforce_member_role_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_role  text;
  v_kind  text := coalesce(tg_argv[0], 'business');
  v_row   jsonb;
  v_old   jsonb;
  v_money text[];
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

  if v_kind = 'money' and v_role = 'support' then
    raise exception 'support_cannot_change_money' using errcode = '42501';
  end if;

  -- On a business table the support desk may still write the record, but not the money in
  -- it: a unit's price, a lead's amount, a company's revenue.
  if v_kind = 'business' and v_role = 'support' then
    v_row := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
    v_old := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
    v_money := private.money_fields_changed(v_old, v_row);
    if array_length(v_money, 1) > 0 then
      raise exception 'support_cannot_change_money' using errcode = '42501';
    end if;
  end if;

  -- The marketing desk enters leads. It writes no other record anywhere, including through a
  -- `security definer` function such as convert_lead_to_contact(), which reaches contacts,
  -- companies and deals without passing a policy.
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
