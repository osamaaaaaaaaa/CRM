-- ---------------------------------------------------------------------------------------
-- inventory_totals() and purchase_order_totals(): the tiles on the two inventory screens.
--
-- Both screens added their tiles up in the browser from a capped list (500 rows), which
-- prints a wrong stock value once a tenant has more items than the cap. The quantity on hand
-- is the ledger sum from stock_items_with_stock, so the stock value here is the same figure
-- the item rows show, multiplied out in the database.
--
-- Read-only: counts and sums, no data change.
-- ---------------------------------------------------------------------------------------

create or replace function public.inventory_totals()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select
      i.is_active,
      i.cost_price_minor,
      i.on_hand_milli,
      i.reorder_level_milli
    from public.stock_items_with_stock i
  ),
  counted as (
    select
      count(*)::bigint as item_count,
      count(*) filter (where is_active)::bigint as active_count,
      count(*) filter (where on_hand_milli > 0 and on_hand_milli <= reorder_level_milli)::bigint
        as low_count,
      count(*) filter (where on_hand_milli <= 0)::bigint as out_count,
      coalesce(sum(cost_price_minor::numeric * on_hand_milli::numeric), 0)::bigint
        as stock_value_minor
    from scoped
  )
  select jsonb_build_object(
    'itemCount', c.item_count,
    'activeCount', c.active_count,
    'lowCount', c.low_count,
    'outCount', c.out_count,
    'stockValueMinor', c.stock_value_minor
  )
  from counted c;
$$;

revoke all on function public.inventory_totals() from public, anon;
grant execute on function public.inventory_totals() to authenticated;

create or replace function public.purchase_order_totals()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with counted as (
    select
      count(*)::bigint as total,
      count(*) filter (where po.status = 'draft')::bigint as draft_count,
      count(*) filter (where po.status = 'approved')::bigint as approved_count,
      count(*) filter (where po.status = 'received')::bigint as received_count,
      count(*) filter (where po.status = 'cancelled')::bigint as cancelled_count,
      coalesce(sum(po.subtotal_minor) filter (where po.status = 'received'), 0)::bigint
        as received_value_minor,
      coalesce(sum(po.subtotal_minor) filter (where po.status in ('draft', 'approved')), 0)::bigint
        as pending_value_minor
    from public.purchase_orders po
  )
  select jsonb_build_object(
    'total', c.total,
    'draftCount', c.draft_count,
    'approvedCount', c.approved_count,
    'receivedCount', c.received_count,
    'cancelledCount', c.cancelled_count,
    'receivedValueMinor', c.received_value_minor,
    'pendingValueMinor', c.pending_value_minor
  )
  from counted c;
$$;

revoke all on function public.purchase_order_totals() from public, anon;
grant execute on function public.purchase_order_totals() to authenticated;
