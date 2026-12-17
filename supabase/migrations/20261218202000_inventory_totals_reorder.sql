-- inventory_totals, matching the chain's rule: the low count is the reorder list, empty shelves
-- included. The first body counted only items still above zero, so the tile disagreed with the
-- list's "low" tab once the chain changed that tab's meaning.
--
-- Read-only.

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
      count(*) filter (where on_hand_milli <= reorder_level_milli)::bigint as low_count,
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
