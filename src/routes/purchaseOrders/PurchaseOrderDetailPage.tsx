import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatQuantity } from '../../features/invoices/totals';
import {
  usePurchaseOrderLinesQuery,
  usePurchaseOrderQuery,
  useStockItemsQuery,
} from '../../features/inventory/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import {
  useDeletePurchaseOrderMutation,
  usePurchaseOrderStatusMutation,
  useReceivePurchaseOrderMutation,
} from '../../features/inventory/mutations';
import type { PurchaseOrderStatus } from '../../features/inventory/types';
import { PurchaseOrderStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CheckIcon,
  EditIcon,
  PurchaseOrderIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type PendingAction = 'receive' | 'cancel' | 'delete';

export function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const orderQuery = usePurchaseOrderQuery(id);
  const linesQuery = usePurchaseOrderLinesQuery(id);
  const itemsQuery = useStockItemsQuery();
  const companiesQuery = useCompaniesQuery();
  const statusMutation = usePurchaseOrderStatusMutation();
  const receiveMutation = useReceivePurchaseOrderMutation();
  const deleteMutation = useDeletePurchaseOrderMutation();

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const itemsById = useMemo(() => {
    const map = new Map<string, { name: string; code: string; unit: string }>();
    for (const item of itemsQuery.data ?? []) {
      map.set(item.id, { name: item.name, code: item.code, unit: item.unit });
    }
    return map;
  }, [itemsQuery.data]);

  const supplierName = useMemo(() => {
    const order = orderQuery.data;
    if (!order) return '';
    if (order.supplier_company_id) {
      const company = (companiesQuery.data ?? []).find((c) => c.id === order.supplier_company_id);
      return company?.name ?? order.supplier_name;
    }
    return order.supplier_name || ar.purchaseOrders.freeSupplier;
  }, [orderQuery.data, companiesQuery.data]);

  if (orderQuery.isLoading) return <LoadingState />;
  if (orderQuery.isError) {
    if (isPermissionError(orderQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(orderQuery.error)}
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }
  if (!orderQuery.data) return <NoPermissionState />;

  const order = orderQuery.data;
  const lines = linesQuery.data ?? [];
  /** The first ten lines; the rest stay behind the line count, so the totals stay on screen. */
  const PREVIEW_LINES = 10;
  const shownLines = lines.slice(0, PREVIEW_LINES);
  const status = order.status as PurchaseOrderStatus;
  const isClosed = status === 'received' || status === 'cancelled';

  async function setStatus(next: PurchaseOrderStatus) {
    setActionError(null);
    try {
      await statusMutation.mutateAsync({ id: order.id, status: next });
      notify(
        next === 'approved' ? ar.purchaseOrders.toastApproved : ar.purchaseOrders.toastCancelled
      );
      setPending(null);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setPending(null);
    }
  }

  async function receive() {
    setActionError(null);
    try {
      await receiveMutation.mutateAsync(order.id);
      notify(ar.purchaseOrders.toastReceived);
      setPending(null);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setPending(null);
    }
  }

  async function remove() {
    setActionError(null);
    try {
      await deleteMutation.mutateAsync(order.id);
      notify(ar.common.toastDeleted);
      navigate('/purchase-orders');
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setPending(null);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/purchase-orders"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.purchaseOrders.backToOrders}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {status === 'draft' ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/purchase-orders/${order.id}/edit`)}
            >
              <EditIcon />
              {ar.common.edit}
            </Button>
          ) : null}
          {status === 'draft' ? (
            <Button size="sm" onClick={() => void setStatus('approved')}>
              <CheckIcon />
              {ar.purchaseOrders.approveButton}
            </Button>
          ) : null}
          {status === 'approved' ? (
            <Button size="sm" onClick={() => setPending('receive')}>
              <CheckIcon />
              {ar.purchaseOrders.receiveButton}
            </Button>
          ) : null}
          {status === 'draft' || status === 'approved' ? (
            <Button variant="danger" size="sm" onClick={() => setPending('cancel')}>
              {ar.purchaseOrders.cancelButton}
            </Button>
          ) : null}
          {status === 'draft' || status === 'cancelled' ? (
            <Button variant="ghost" size="sm" onClick={() => setPending('delete')}>
              <TrashIcon />
              {ar.common.delete}
            </Button>
          ) : null}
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
              <PurchaseOrderIcon className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 tabular-nums">{order.number}</h2>
                <PurchaseOrderStatusBadge status={order.status} />
              </div>
              <p className="text-xs text-slate-500">
                {ar.purchaseOrders.columns.supplier}: {supplierName}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-end">
            <p className="text-[11px] text-slate-500">{ar.purchaseOrders.subtotalLabel}</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatMoneyEGP(order.subtotal_minor)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-slate-400">{ar.purchaseOrders.orderDateLabel}</p>
            <p className="font-semibold text-slate-800">{formatCairoDate(order.order_date)}</p>
          </div>
          <div>
            <p className="text-slate-400">{ar.purchaseOrders.expectedDateLabel}</p>
            <p className="font-semibold text-slate-800">
              {order.expected_date ? formatCairoDate(order.expected_date) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.purchaseOrders.receivedAtLabel}</p>
            <p className="font-semibold text-slate-800">
              {order.received_at ? formatCairoDateTime(order.received_at) : '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{ar.purchaseOrders.columns.lines}</p>
            <p className="font-semibold text-slate-800 tabular-nums">{lines.length}</p>
          </div>
        </div>

        {order.notes ? <p className="text-xs text-slate-600">{order.notes}</p> : null}

        {isClosed ? (
          <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
            {ar.purchaseOrders.closedHint}
          </p>
        ) : status === 'approved' ? (
          <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
            {ar.purchaseOrders.linesLockedHint}
          </p>
        ) : null}
      </div>

      <div className="crm-card animate-card-rise stagger-1 space-y-3 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900">{ar.purchaseOrders.sectionLines}</h3>

        {linesQuery.isLoading ? (
          <LoadingState />
        ) : linesQuery.isError ? (
          <ErrorState
            message={mapErrorToArabic(linesQuery.error)}
            onRetry={() => void linesQuery.refetch()}
          />
        ) : lines.length === 0 ? (
          <EmptyState message={ar.purchaseOrders.emptyLines} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-semibold text-start">
                    {ar.purchaseOrders.lineItemLabel}
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-start">
                    {ar.purchaseOrders.lineQuantityLabel}
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-start">
                    {ar.purchaseOrders.lineUnitCostLabel}
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-start">
                    {ar.purchaseOrders.lineTotalLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownLines.map((line) => {
                  const item = itemsById.get(line.stock_item_id);
                  return (
                    <tr key={line.id} className="hover:bg-blue-50/30">
                      <td className="px-3 py-2.5">
                        <Link
                          to={`/inventory/${line.stock_item_id}`}
                          className="text-xs font-medium text-slate-800 hover:text-blue-600"
                        >
                          {item?.name ?? ar.purchaseOrders.lineItemLabel}
                        </Link>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {item?.code ?? ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-700 tabular-nums">
                        {formatQuantity(line.quantity_milli)} {item?.unit ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-700 tabular-nums">
                        {formatMoneyEGP(line.unit_cost_minor)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-bold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatMoneyEGP(line.line_total_minor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {lines.length > PREVIEW_LINES ? (
              <p className="border-t border-slate-100 px-3 py-2.5 text-[11px] text-slate-500">
                {fillTemplate(ar.list.previewHidden, { count: lines.length - PREVIEW_LINES })}
              </p>
            ) : null}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pending === 'receive'}
        title={ar.purchaseOrders.receiveConfirmTitle}
        message={ar.purchaseOrders.receiveConfirmMessage}
        confirmLabel={ar.purchaseOrders.receiveButton}
        isPending={receiveMutation.isPending}
        onConfirm={() => void receive()}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={pending === 'cancel'}
        title={ar.purchaseOrders.cancelConfirmTitle}
        message={ar.purchaseOrders.cancelConfirmMessage}
        confirmLabel={ar.purchaseOrders.cancelButton}
        isPending={statusMutation.isPending}
        onConfirm={() => void setStatus('cancelled')}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={pending === 'delete'}
        title={ar.common.delete}
        message={ar.purchaseOrders.cancelConfirmMessage}
        isPending={deleteMutation.isPending}
        onConfirm={() => void remove()}
        onCancel={() => setPending(null)}
      />
    </section>
  );
}
