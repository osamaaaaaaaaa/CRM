import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { zodResolver } from '../../lib/zodResolver';
import { parseQuantityToMilli, quantityMilliToInput } from '../../features/invoices/totals';
import { useStockItemQuery } from '../../features/inventory/queries';
import {
  useCreateStockItemMutation,
  useUpdateStockItemMutation,
} from '../../features/inventory/mutations';
import type { StockItemInput } from '../../features/inventory/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { MoneyField } from '../../components/ui/MoneyField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const itemSchema = z.object({
  code: z.string().trim().min(1, t.validation.required).max(40),
  name: z.string().trim().min(1, t.validation.required).max(200),
  unit: z.string().trim().min(1, t.validation.required),
  category: z.string().trim().max(80),
  cost_egp: z
    .string()
    .trim()
    .refine((value) => value === '' || parseEgpToMinor(value) !== null, {
      message: t.validation.invalidAmount,
    }),
  sale_egp: z
    .string()
    .trim()
    .refine((value) => value === '' || parseEgpToMinor(value) !== null, {
      message: t.validation.invalidAmount,
    }),
  reorder: z
    .string()
    .trim()
    .refine((value) => value === '' || value === '0' || parseQuantityToMilli(value) !== null, {
      message: t.inventory.errors.invalidQuantity,
    }),
  is_active: z.boolean(),
  notes: z.string().trim(),
});

type ItemFormValues = z.infer<typeof itemSchema>;

function isDuplicateCode(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: string }).code === '23505';
}

export function ItemFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const itemQuery = useStockItemQuery(id);
  const createItem = useCreateStockItemMutation();
  const updateItem = useUpdateStockItemMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const unitOptions = useMemo(
    () => Object.values(t.inventory.units).map((label) => ({ value: label, label })),
    []
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      code: '',
      name: '',
      unit: t.inventory.units.piece,
      category: '',
      cost_egp: '',
      sale_egp: '',
      reorder: '',
      is_active: true,
      notes: '',
    },
  });

  useEffect(() => {
    const item = itemQuery.data;
    if (!item) return;
    reset({
      code: item.code,
      name: item.name,
      unit: item.unit,
      category: item.category ?? '',
      cost_egp: minorToEgpInput(item.cost_price_minor),
      sale_egp: minorToEgpInput(item.sale_price_minor),
      reorder: item.reorder_level_milli > 0 ? quantityMilliToInput(item.reorder_level_milli) : '',
      is_active: item.is_active,
      notes: item.notes ?? '',
    });
  }, [itemQuery.data, reset]);

  const unit = watch('unit');
  const isActive = watch('is_active');

  async function onSubmit(values: ItemFormValues) {
    setServerError(null);
    const payload: StockItemInput = {
      code: values.code.trim(),
      name: values.name.trim(),
      unit: values.unit.trim(),
      category: values.category.trim() || null,
      cost_price_minor: parseEgpToMinor(values.cost_egp) ?? 0,
      sale_price_minor: parseEgpToMinor(values.sale_egp) ?? 0,
      reorder_level_milli:
        values.reorder.trim() === '0' ? 0 : (parseQuantityToMilli(values.reorder) ?? 0),
      is_active: values.is_active,
      notes: values.notes.trim() || null,
    };

    try {
      if (isEdit && id) {
        const saved = await updateItem.mutateAsync({ id, input: payload });
        notify(t.inventory.toastUpdated);
        navigate(`/inventory/${saved.id}`);
        return;
      }
      const created = await createItem.mutateAsync(payload);
      notify(t.inventory.toastCreated);
      navigate(`/inventory/${created.id}`);
    } catch (error) {
      setServerError(
        isDuplicateCode(error) ? t.inventory.errors.codeTaken : t.inventory.errors.save
      );
    }
  }

  if (isEdit) {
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
    if (!itemQuery.data) return <NoPermissionState />;
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/inventory/${id}` : '/inventory'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.inventory.backToItems}</span>
        </Link>
        <h2 className="text-lg font-bold text-slate-900">
          {isEdit ? t.inventory.editPageTitle : t.inventory.newPageTitle}
        </h2>
      </div>

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.inventory.sections.identity}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t.inventory.fields.codeLabel}
              dir="ltr"
              required
              error={errors.code?.message}
              {...register('code')}
            />
            <Input
              label={t.inventory.fields.nameLabel}
              required
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={t.inventory.fields.unitLabel}
              required
              value={unit}
              onChange={(next) => setValue('unit', next)}
              options={unitOptions}
            />
            <Input label={t.inventory.fields.categoryLabel} {...register('category')} />
          </div>
          <p className="text-[11px] text-slate-400">{t.inventory.hints.code}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-1 space-y-4 rounded-xl p-5">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.inventory.sections.prices}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <MoneyField
              label={t.inventory.fields.costLabel}
              value={watch('cost_egp')}
              onChange={(value) => setValue('cost_egp', value, { shouldDirty: true })}
              error={errors.cost_egp?.message}
            />
            <MoneyField
              label={t.inventory.fields.saleLabel}
              value={watch('sale_egp')}
              onChange={(value) => setValue('sale_egp', value, { shouldDirty: true })}
              error={errors.sale_egp?.message}
            />
            <Input
              label={t.inventory.fields.reorderLabel}
              inputMode="decimal"
              suffix={unit}
              error={errors.reorder?.message}
              {...register('reorder')}
            />
          </div>
          <p className="text-[11px] text-slate-400">{t.inventory.hints.prices}</p>
          <p className="text-[11px] text-slate-400">{t.inventory.hints.reorder}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-2 space-y-4 rounded-xl p-5">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.inventory.sections.status}
          </h3>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setValue('is_active', event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
            />
            {t.inventory.fields.activeLabel}
          </label>
          <Textarea label={t.inventory.fields.notesLabel} rows={3} {...register('notes')} />
          <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
            {t.common.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
