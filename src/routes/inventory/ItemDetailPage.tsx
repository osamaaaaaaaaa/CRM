import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import {
  formatQuantity,
  lineTotalMinor,
  parseQuantityToMilli,
} from '../../features/invoices/totals';
import { movementBalances, stockLevel } from '../../features/inventory/levels';
import {
  usePurchaseOrdersQuery,
  useStockItemQuery,
  useStockMovementsQuery,
} from '../../features/inventory/queries';
import { useInvoicesQuery } from '../../features/invoices/queries';
import {
  useAdjustStockMutation,
  useUpdateStockItemMutation,
} from '../../features/inventory/mutations';
import type { StockMovement, StockMovementKind } from '../../features/inventory/types';
import { StockLevelBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import {
  AdjustIcon,
  ArrowBackIcon,
  EditIcon,
  InventoryIcon,
  PurchaseOrderIcon,
} from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type Direction = 'add' | 'remove';

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const itemQuery = useStockItemQuery(id);
  const movementsQuery = useStockMovementsQuery(id);
  const ordersQuery = usePurchaseOrdersQuery();
  const invoicesQuery = useInvoicesQuery();
  const adjustStock = useAdjustStockMutation();
  const updateItem = useUpdateStockItemMutation();

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [direction, setDirection] = useState<Direction>('add');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const orderNumbers = useMemo(() => {
    const map = new Map<string, string>();
    for (const order of ordersQuery.data ?? []) map.set(order.id, order.number);
    return map;
  }, [ordersQuery.data]);

  const invoiceNumbers = useMemo(() => {
    const map = new Map<string, string>();
    for (const invoice of invoicesQuery.data ?? []) map.set(invoice.id, invoice.number);
    return map;
  }, [invoicesQuery.data]);

  const movements = useMemo(() => movementsQuery.data ?? [], [movementsQuery.data]);
  /**
   * The ledger arrives newest-first. The page draws the twenty most recent movements and the
   * count of the rest, so an item with three hundred movements does not bury its own numbers.
   * The balances stay right because they are computed from the on-hand figure downwards.
   */
  const [showAllMovements, setShowAllMovements] = useState(false);
  const MOVEMENT_PREVIEW = 20;
  const visibleMovements = showAllMovements ? movements : movements.slice(0, MOVEMENT_PREVIEW);
  const item = itemQuery.data;

  const balances = useMemo(
    () => movementBalances(movements, item?.on_hand_milli ?? 0),
    [movements, item?.on_hand_milli]
  );

  const kindLabel = ar.inventory.kinds as Record<StockMovementKind, string>;

  if (itemQuery.isLoading) return <LoadingState />;
  if (itemQuery.isError) {
    if (isPermissionError(itemQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(itemQuery.error)}
        onRetry={() => void itemQuery.refetch()}
      />
    );
  }
  if (!item) return <NoPermissionState />;

  // Declared after the guard so the handlers below keep the narrowed type.
  const currentItem = item;
  const level = stockLevel(item);
  const stockValueMinor = lineTotalMinor(item.cost_price_minor, item.on_hand_milli);

  function reference(movement: StockMovement) {
    if (movement.purchase_order_id) {
      const number = orderNumbers.get(movement.purchase_order_id);
      return (
        <Link
          to={`/purchase-orders/${movement.purchase_order_id}`}
          className="inline-flex items-center gap-1 text-blue-600 tabular-nums hover:underline"
        >
          <PurchaseOrderIcon className="h-3.5 w-3.5" />
          {number ?? ar.purchaseOrders.viewButton}
        </Link>
      );
    }
    if (movement.invoice_id) {
      const number = invoiceNumbers.get(movement.invoice_id);
      return (
        <Link
          to={`/invoices/${movement.invoice_id}`}
          className="inline-flex items-center gap-1 text-blue-600 tabular-nums hover:underline"
        >
          {number ?? ar.invoices.viewButton}
        </Link>
      );
    }
    return <span className="text-slate-500">{movement.reason ?? '—'}</span>;
  }

  async function submitAdjustment() {
    setFormError(null);
    const parsed = parseQuantityToMilli(quantity);
    if (parsed === null) {
      setFormError(ar.inventory.errors.invalidQuantity);
      return;
    }
    if (reason.trim().length < 3) {
      setFormError(ar.inventory.errors.invalidReason);
      return;
    }

    try {
      await adjustStock.mutateAsync({
        stock_item_id: currentItem.id,
        quantity_milli: direction === 'add' ? parsed : -parsed,
        reason,
      });
      notify(ar.inventory.toastAdjusted);
      setAdjustOpen(false);
      setQuantity('');
      setReason('');
      setDirection('add');
    } catch (error) {
      setFormError(mapErrorToArabic(error, 'save'));
    }
  }

  async function toggleActive() {
    setActionError(null);
    try {
      await updateItem.mutateAsync({
        id: currentItem.id,
        input: {
          code: currentItem.code,
          name: currentItem.name,
          unit: currentItem.unit,
          category: currentItem.category,
          cost_price_minor: currentItem.cost_price_minor,
          sale_price_minor: currentItem.sale_price_minor,
          reorder_level_milli: currentItem.reorder_level_milli,
          is_active: !currentItem.is_active,
          notes: currentItem.notes,
        },
      });
      notify(currentItem.is_active ? ar.inventory.toastDeactivated : ar.inventory.toastActivated);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/inventory"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.inventory.backToItems}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAdjustOpen((open) => !open)}>
            <AdjustIcon />
            {ar.inventory.adjustButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/inventory/${item.id}/edit`)}
          >
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void toggleActive()}>
            {item.is_active ? ar.inventory.deactivateButton : ar.inventory.activateButton}
          </Button>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <InventoryIcon className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{item.name}</h2>
                <StockLevelBadge status={level} />
                {!item.is_active ? (
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                    {ar.inventory.inactiveBadge}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                {item.code}
                {item.category ? ` • ${item.category}` : ''}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-end">
            <p className="text-[11px] text-slate-500">{ar.inventory.quantityOnHand}</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatQuantity(item.on_hand_milli)}
              <span className="ms-1 text-sm font-medium text-slate-500">{item.unit}</span>
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {formatMoneyEGP(stockValueMinor)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-400">{ar.inventory.fields.costLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(item.cost_price_minor)}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.inventory.fields.saleLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(item.sale_price_minor)}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.inventory.fields.reorderLabel}</p>
            <p className="font-semibold text-slate-800 tabular-nums">
              {formatQuantity(item.reorder_level_milli)} {item.unit}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.inventory.fields.unitLabel}</p>
            <p className="font-semibold text-slate-800">{item.unit}</p>
          </div>
        </div>

        <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
          {ar.inventory.quantityHint}
        </p>
        {item.notes ? <p className="text-xs text-slate-600">{item.notes}</p> : null}
      </div>

      {adjustOpen ? (
        <div className="crm-card animate-card-rise space-y-4 rounded-xl border-blue-200 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{ar.inventory.adjustTitle}</h3>
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
            >
              {ar.inventory.adjustClose}
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700">{ar.inventory.adjustDirection}</p>
            <div className="flex items-center gap-1.5">
              {(['add', 'remove'] as Direction[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDirection(value)}
                  className={`inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-xs transition-all ${
                    direction === value
                      ? 'border-blue-600 bg-blue-600 font-semibold text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  {value === 'add' ? ar.inventory.adjustAdd : ar.inventory.adjustRemove}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label={ar.inventory.adjustQuantityLabel}
              inputMode="decimal"
              suffix={item.unit}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
            <div className="sm:col-span-2">
              <Input
                label={ar.inventory.adjustReasonLabel}
                placeholder={ar.inventory.adjustReasonPlaceholder}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          </div>

          {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
          <p className="text-[11px] text-slate-400">{ar.inventory.adjustHint}</p>

          <Button
            size="sm"
            onClick={() => void submitAdjustment()}
            disabled={adjustStock.isPending}
          >
            {ar.inventory.adjustSubmit}
          </Button>
        </div>
      ) : null}

      <div className="crm-card animate-card-rise stagger-1 space-y-3 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{ar.inventory.movementsTitle}</h3>
          <p className="text-[11px] text-slate-400">{ar.inventory.movementsHint}</p>
        </div>

        {movementsQuery.isLoading ? (
          <LoadingState />
        ) : movementsQuery.isError ? (
          isPermissionError(movementsQuery.error) ? (
            <NoPermissionState />
          ) : (
            <ErrorState
              message={mapErrorToArabic(movementsQuery.error)}
              onRetry={() => void movementsQuery.refetch()}
            />
          )
        ) : movements.length === 0 ? (
          <EmptyState message={ar.inventory.movementsEmpty} />
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {visibleMovements.map((movement, index) => (
                <div
                  key={movement.id}
                  className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-slate-700">
                      {kindLabel[movement.kind as StockMovementKind] ?? movement.kind}
                    </p>
                    <p
                      className={`text-xs font-bold whitespace-nowrap tabular-nums ${
                        movement.quantity_milli > 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {movement.quantity_milli > 0 ? '+' : '−'}
                        {formatQuantity(Math.abs(movement.quantity_milli))}
                      </span>{' '}
                      {item.unit}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatCairoDateTime(movement.occurred_at)}</span>
                    <span className="tabular-nums">
                      {ar.inventory.movementColumns.balance}: {formatQuantity(balances[index] ?? 0)}
                    </span>
                  </div>
                  <div className="text-[11px]">{reference(movement)}</div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold text-start">
                      {ar.inventory.movementColumns.date}
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-start">
                      {ar.inventory.movementColumns.kind}
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-start">
                      {ar.inventory.movementColumns.quantity}
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-start">
                      {ar.inventory.movementColumns.balance}
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-start">
                      {ar.inventory.movementColumns.reference}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleMovements.map((movement, index) => (
                    <tr key={movement.id} className="hover:bg-blue-50/30">
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-500">
                        {formatCairoDateTime(movement.occurred_at)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-medium text-slate-700">
                        {kindLabel[movement.kind as StockMovementKind] ?? movement.kind}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-xs font-bold whitespace-nowrap tabular-nums ${
                          movement.quantity_milli > 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        <span dir="ltr" className="inline-block">
                          {movement.quantity_milli > 0 ? '+' : '−'}
                          {formatQuantity(Math.abs(movement.quantity_milli))}
                        </span>{' '}
                        {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatQuantity(balances[index] ?? 0)}
                      </td>
                      <td className="px-3 py-2.5 text-xs">{reference(movement)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {movements.length > MOVEMENT_PREVIEW ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <p className="text-[11px] text-slate-500">
                  {showAllMovements
                    ? fillTemplate(ar.list.recordCount, { count: movements.length })
                    : fillTemplate(ar.list.previewHidden, {
                        count: movements.length - MOVEMENT_PREVIEW,
                      })}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAllMovements((open) => !open)}
                >
                  {showAllMovements ? ar.list.showLess : ar.list.showAll}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
