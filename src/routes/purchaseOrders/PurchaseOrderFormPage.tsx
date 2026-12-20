import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { zodResolver } from '../../lib/zodResolver';
import {
  lineTotalMinor,
  parseQuantityToMilli,
  quantityMilliToInput,
} from '../../features/invoices/totals';
import { todayInCairo } from '../../features/invoices/status';
import { useCompaniesQuery } from '../../features/companies/queries';
import {
  usePurchaseOrderLinesQuery,
  usePurchaseOrderQuery,
  useStockItemsQuery,
} from '../../features/inventory/queries';
import {
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
} from '../../features/inventory/mutations';
import type { PurchaseOrderInput, PurchaseOrderLineInput } from '../../features/inventory/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const orderSchema = z.object({
  supplier_company_id: z.string(),
  supplier_name: z.string().trim().max(200),
  order_date: z.string().min(1, ar.validation.required),
  expected_date: z.string(),
  notes: z.string().trim(),
});

type OrderFormValues = z.infer<typeof orderSchema>;

interface LineDraft {
  key: number;
  stockItemId: string;
  quantity: string;
  unitCost: string;
}

function emptyLine(key: number): LineDraft {
  return { key, stockItemId: '', quantity: '1', unitCost: '' };
}

function addDays(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function PurchaseOrderFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const companiesQuery = useCompaniesQuery();
  const itemsQuery = useStockItemsQuery();
  const orderQuery = usePurchaseOrderQuery(id);
  const linesQuery = usePurchaseOrderLinesQuery(id);
  const createOrder = useCreatePurchaseOrderMutation();
  const updateOrder = useUpdatePurchaseOrderMutation();

  const [serverError, setServerError] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const nextKey = useRef(2);
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine(1)]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OrderFormValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      supplier_company_id: '',
      supplier_name: '',
      order_date: todayInCairo(),
      expected_date: addDays(todayInCairo(), 7),
      notes: '',
    },
  });

  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);

  const companyOptions = useMemo(
    () => [
      { value: '', label: ar.common.none },
      ...(companiesQuery.data ?? []).map((company) => ({
        value: company.id,
        label: company.name,
        sublabel: company.tax_number ?? undefined,
      })),
    ],
    [companiesQuery.data]
  );

  const itemOptions = useMemo(
    () => [
      { value: '', label: ar.common.selectPlaceholder },
      ...items.map((item) => ({
        value: item.id,
        label: `${item.name} (${item.code})`,
        sublabel: `${item.unit}`,
      })),
    ],
    [items]
  );

  useEffect(() => {
    const order = orderQuery.data;
    if (!order || !linesQuery.data) return;
    reset({
      supplier_company_id: order.supplier_company_id ?? '',
      supplier_name: order.supplier_name,
      order_date: order.order_date,
      expected_date: order.expected_date ?? '',
      notes: order.notes ?? '',
    });
    setLines(
      linesQuery.data.length === 0
        ? [emptyLine(nextKey.current++)]
        : linesQuery.data.map((line) => ({
            key: nextKey.current++,
            stockItemId: line.stock_item_id,
            quantity: quantityMilliToInput(line.quantity_milli),
            unitCost: minorToEgpInput(line.unit_cost_minor),
          }))
    );
  }, [orderQuery.data, linesQuery.data, reset]);

  const supplierCompanyId = watch('supplier_company_id');
  const orderDate = watch('order_date');
  const expectedDate = watch('expected_date');

  const subtotalMinor = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const quantity = parseQuantityToMilli(line.quantity) ?? 0;
        const cost = parseEgpToMinor(line.unitCost) ?? 0;
        return sum + lineTotalMinor(cost, quantity);
      }, 0),
    [lines]
  );

  function updateLine(key: number, patch: Partial<LineDraft>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  /** Picking an item fills the line's cost from the item, unless a cost was already typed. */
  function handleItemChange(key: number, itemId: string) {
    const item = items.find((candidate) => candidate.id === itemId);
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        const typedCost = line.unitCost.trim().length > 0;
        return {
          ...line,
          stockItemId: itemId,
          unitCost: typedCost ? line.unitCost : item ? minorToEgpInput(item.cost_price_minor) : '',
        };
      })
    );
  }

  function removeLine(key: number) {
    setLines((current) => (current.length === 1 ? current : current.filter((l) => l.key !== key)));
  }

  async function onSubmit(values: OrderFormValues) {
    setServerError(null);
    setLineError(null);

    if (!values.supplier_company_id && !values.supplier_name.trim()) {
      setServerError(ar.purchaseOrders.errors.errorSupplier);
      return;
    }

    const prepared: PurchaseOrderLineInput[] = [];
    for (const line of lines) {
      if (!line.stockItemId) continue;
      const quantity = parseQuantityToMilli(line.quantity);
      if (quantity === null) {
        setLineError(ar.purchaseOrders.errors.errorQuantity);
        return;
      }
      const cost = parseEgpToMinor(line.unitCost);
      if (cost === null) {
        setLineError(ar.purchaseOrders.errors.errorPrice);
        return;
      }
      prepared.push({
        stock_item_id: line.stockItemId,
        quantity_milli: quantity,
        unit_cost_minor: cost,
      });
    }

    if (prepared.length === 0) {
      setLineError(ar.purchaseOrders.errors.errorLines);
      return;
    }

    const payload: PurchaseOrderInput = {
      supplier_company_id: values.supplier_company_id || null,
      supplier_name: values.supplier_name,
      order_date: values.order_date,
      expected_date: values.expected_date || null,
      notes: values.notes || null,
      lines: prepared,
    };

    try {
      if (isEdit && id) {
        const saved = await updateOrder.mutateAsync({ id, input: payload });
        notify(ar.purchaseOrders.toastUpdated);
        navigate(`/purchase-orders/${saved.id}`);
        return;
      }
      const created = await createOrder.mutateAsync(payload);
      notify(ar.purchaseOrders.toastCreated);
      navigate(`/purchase-orders/${created.id}`);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  if (isEdit) {
    if (orderQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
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
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/purchase-orders/${id}` : '/purchase-orders'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.purchaseOrders.backToOrders}</span>
        </Link>
        <h2 className="text-lg font-bold text-slate-900">
          {isEdit ? ar.purchaseOrders.editPageTitle : ar.purchaseOrders.newPageTitle}
        </h2>
      </div>

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{ar.purchaseOrders.sectionSupplier}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect
              label={ar.purchaseOrders.supplierCompanyLabel}
              value={supplierCompanyId}
              onChange={(next) => setValue('supplier_company_id', next)}
              options={companyOptions}
            />
            <Input
              label={ar.purchaseOrders.supplierNameLabel}
              disabled={Boolean(supplierCompanyId)}
              {...register('supplier_name')}
            />
          </div>
          <p className="text-[11px] text-slate-400">{ar.purchaseOrders.supplierHint}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-1 space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{ar.purchaseOrders.sectionDetails}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label={ar.purchaseOrders.orderDateLabel}
              value={orderDate}
              onChange={(day) => setValue('order_date', day, { shouldDirty: true })}
              error={errors.order_date?.message}
            />
            <DateField
              label={ar.purchaseOrders.expectedDateLabel}
              value={expectedDate}
              onChange={(day) => setValue('expected_date', day, { shouldDirty: true })}
              error={
                errors.expected_date?.message ??
                (expectedDate && orderDate && expectedDate < orderDate
                  ? ar.purchaseOrders.errors.errorDate
                  : undefined)
              }
            />
          </div>
          <Textarea label={ar.purchaseOrders.notesLabel} rows={2} {...register('notes')} />
        </div>

        <div className="crm-card animate-card-rise stagger-2 space-y-4 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{ar.purchaseOrders.sectionLines}</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLines((current) => [...current, emptyLine(nextKey.current++)])}
            >
              <PlusIcon />
              {ar.purchaseOrders.addLineButton}
            </Button>
          </div>

          {lines.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">{ar.purchaseOrders.emptyLines}</p>
          ) : (
            <div className="space-y-3">
              {lines.map((line, index) => {
                const quantity = parseQuantityToMilli(line.quantity) ?? 0;
                const cost = parseEgpToMinor(line.unitCost) ?? 0;
                return (
                  <div
                    key={line.key}
                    className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {fillTemplate(ar.purchaseOrders.lineNumber, { index: index + 1 })}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={ar.purchaseOrders.removeLineAria}
                        disabled={lines.length === 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <SearchableSelect
                          label={ar.purchaseOrders.lineItemLabel}
                          value={line.stockItemId}
                          onChange={(next) => handleItemChange(line.key, next)}
                          options={itemOptions}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          id={`po-line-quantity-${line.key}`}
                          label={ar.purchaseOrders.lineQuantityLabel}
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.key, { quantity: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          id={`po-line-cost-${line.key}`}
                          label={ar.purchaseOrders.lineUnitCostLabel}
                          inputMode="decimal"
                          suffix={ar.common.egpUnit}
                          value={line.unitCost}
                          onChange={(event) =>
                            updateLine(line.key, { unitCost: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs">
                      <span className="text-slate-500">{ar.purchaseOrders.lineTotalLabel}</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatMoneyEGP(lineTotalMinor(cost, quantity))}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {lineError ? <p className="text-xs text-rose-600">{lineError}</p> : null}
        </div>

        <div className="crm-card animate-card-rise stagger-3 space-y-3 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-900">
              {ar.purchaseOrders.subtotalLabel}
            </span>
            <span className="text-base font-bold text-blue-600 tabular-nums">
              {formatMoneyEGP(subtotalMinor)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">{ar.purchaseOrders.totalHint}</p>
          <Button type="submit" disabled={isSubmitting}>
            {ar.purchaseOrders.saveButton}
          </Button>
          <p className="text-[11px] text-slate-400">{ar.purchaseOrders.saveHint}</p>
        </div>
      </form>
    </section>
  );
}
