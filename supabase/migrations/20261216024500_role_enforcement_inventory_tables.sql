-- Role enforcement for the inventory slice's tables.
--
-- `purchase_orders`, `purchase_order_lines`, `stock_items` and `stock_movements` landed from
-- another slice with the same shape every table had before `20261216021600`: the tenant and
-- nothing else. So a viewer could raise a purchase order, and the support desk could rewrite
-- an item's cost price. This migration puts them on the same footing as the rest, with the
-- same two layers:
--
--   1. the role predicate inside the insert/update/delete policy, and
--   2. `private.enforce_member_role_write()`, which also covers the `security definer` RPCs
--      that write stock movements when an invoice is issued.
--
-- The classification:
--   purchase_orders, purchase_order_lines   money   owner, admin, sales
--   stock_items                             money   owner, admin, sales (cost and sale price)
--   stock_movements                         business owner, admin, sales, support
--
-- A stock movement is an inventory fact, not a price: issuing an invoice has to take stock
-- out, so sales keeps writing movements. The support desk may record a movement too, but the
-- money-column rule in the guard refuses one that carries a `unit_cost_minor`, so support can
-- never set a cost anywhere in this slice.
--
-- Every table is looked up with `to_regclass` first: this migration is a no-op in a database
-- that does not carry the inventory slice yet, which is what lets the rest of the tree run
-- its tests without it.

do $$
declare
  spec record;
  v_roles text;
begin
  for spec in
    select * from (values
      ('purchase_orders',      'money',    true),
      ('purchase_order_lines', 'money',    true),
      ('stock_items',          'money',    true),
      ('stock_movements',      'business', false)
    ) as v(tbl, kind, has_writes)
  loop
    if to_regclass('public.' || spec.tbl) is null then
      continue;
    end if;

    v_roles := case spec.kind
      when 'money' then '(select private.can_write_money())'
      else '(select private.can_write_business())'
    end;

    execute format('drop policy if exists %I on public.%I', spec.tbl || '_insert', spec.tbl);
    execute format($f$
      create policy %I on public.%I
        for insert to authenticated
        with check (tenant_id = (select private.active_tenant_id())
                    and created_by = (select auth.uid())
                    and %s)
    $f$, spec.tbl || '_insert', spec.tbl, v_roles);

    if spec.has_writes then
      execute format('drop policy if exists %I on public.%I', spec.tbl || '_update', spec.tbl);
      execute format($f$
        create policy %I on public.%I
          for update to authenticated
          using (tenant_id = (select private.active_tenant_id()) and %s)
          with check (tenant_id = (select private.active_tenant_id()) and %s)
      $f$, spec.tbl || '_update', spec.tbl, v_roles, v_roles);

      execute format('drop policy if exists %I on public.%I', spec.tbl || '_delete', spec.tbl);
      execute format($f$
        create policy %I on public.%I
          for delete to authenticated
          using (tenant_id = (select private.active_tenant_id()) and %s)
      $f$, spec.tbl || '_delete', spec.tbl, v_roles);
    end if;

    execute format('drop trigger if exists %I on public.%I', spec.tbl || '_role_guard', spec.tbl);
    execute format(
      'create trigger %I before insert or update or delete on public.%I
         for each row execute function private.enforce_member_role_write(%L)',
      spec.tbl || '_role_guard', spec.tbl, spec.kind
    );
  end loop;
end $$;
