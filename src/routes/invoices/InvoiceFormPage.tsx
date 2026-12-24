import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { zodResolver } from '../../lib/zodResolver';
import { useActiveTenantQuery } from '../../features/settings/api';
import { canManageTenant } from '../../features/auth/permissions';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useInvoiceLinesQuery, useInvoiceQuery } from '../../features/invoices/queries';
import { useStockItemsQuery } from '../../features/inventory/queries';
import {
  useCreateInvoiceMutation,
  useUpdateInvoiceMutation,
} from '../../features/invoices/mutations';
import {
  DEFAULT_VAT_RATE_BP,
  computeInvoiceTotals,
  lineTotalMinor,
  parseQuantityToMilli,
  quantityMilliToInput,
} from '../../features/invoices/totals';
import { todayInCairo } from '../../features/invoices/status';
import type { InvoiceInput, InvoiceLineInput } from '../../features/invoices/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { MoneyField } from '../../components/ui/MoneyField';
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const invoiceFormSchema = z.object({
  company_id: z.string(),
  contact_id: z.string(),
  deal_id: z.string(),
  owner_id: z.string(),
  buyer_name: z.string().trim().min(1, t.invoices.errorBuyer).max(200),
  buyer_tax_number: z.string().trim(),
  buyer_address: z.string().trim(),
  seller_name: z.string().trim().max(200),
  seller_tax_number: z.string().trim(),
  seller_address: z.string().trim(),
  issue_date: z.string().min(1, t.invoices.errorIssueDate),
  due_date: z.string().min(1, t.invoices.dueDateRequired),
  discount_egp: z
    .string()
    .trim()
    .refine((value) => value === '' || parseEgpToMinor(value) !== null, {
      message: t.validation.invalidAmount,
    }),
  notes: z.string().trim(),
});

type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

interface LineDraft {
  key: number;
  stockItemId: string;
  description: string;
  itemCode: string;
  quantity: string;
  unitPrice: string;
}

function emptyLine(key: number): LineDraft {
  return { key, stockItemId: '', description: '', itemCode: '', quantity: '1', unitPrice: '' };
}

function addDays(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function InvoiceFormPage({ tenantRole }: { tenantRole: string | null }) {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const tenantQuery = useActiveTenantQuery();
  const teamQuery = useTeamQuery();
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const dealsQuery = useDealsQuery();
  const stockItemsQuery = useStockItemsQuery();
  const invoiceQuery = useInvoiceQuery(id);
  const linesQuery = useInvoiceLinesQuery(id);
  const createInvoice = useCreateInvoiceMutation();
  const updateInvoice = useUpdateInvoiceMutation();

  const [serverError, setServerError] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  // Zero VAT is a decision, so the editor asks for it: the invoice starts on the tenant's rate
  // and this switch is what turns the tax off.
  const [vatExempt, setVatExempt] = useState(false);
  const nextKey = useRef(2);
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine(1)]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      company_id: searchParams.get('companyId') ?? '',
      contact_id: searchParams.get('contactId') ?? '',
      deal_id: searchParams.get('dealId') ?? '',
      owner_id: '',
      buyer_name: '',
      buyer_tax_number: '',
      buyer_address: '',
      seller_name: '',
      seller_tax_number: '',
      seller_address: '',
      issue_date: todayInCairo(),
      due_date: addDays(todayInCairo(), 14),
      discount_egp: '',
      notes: '',
    },
  });

  // A new invoice starts with the company's own details as the seller.
  useEffect(() => {
    if (isEdit) return;
    const tenant = tenantQuery.data;
    if (!tenant) return;
    setValue('seller_name', tenant.name);
    setValue('seller_tax_number', tenant.tax_number ?? '');
    setValue(
      'seller_address',
      [tenant.address, tenant.city].filter(Boolean).join(t.common.listSeparator)
    );
  }, [isEdit, tenantQuery.data, setValue]);

  // An invoice opened from a deal starts on that deal's company.
  useEffect(() => {
    if (isEdit) return;
    const companyId = searchParams.get('companyId');
    const company = (companiesQuery.data ?? []).find((c) => c.id === companyId);
    if (!company) return;
    setValue('company_id', company.id);
    setValue('buyer_name', company.name);
    setValue('buyer_tax_number', company.tax_number ?? '');
    setValue('buyer_address', company.address ?? '');
  }, [isEdit, searchParams, companiesQuery.data, setValue]);

  useEffect(() => {
    const invoice = invoiceQuery.data;
    if (!invoice || !linesQuery.data) return;
    reset({
      company_id: invoice.company_id ?? '',
      contact_id: invoice.contact_id ?? '',
      deal_id: invoice.deal_id ?? '',
      owner_id: invoice.owner_id ?? '',
      buyer_name: invoice.buyer_name,
      buyer_tax_number: invoice.buyer_tax_number ?? '',
      buyer_address: invoice.buyer_address ?? '',
      seller_name: invoice.seller_name,
      seller_tax_number: invoice.seller_tax_number ?? '',
      seller_address: invoice.seller_address ?? '',
      issue_date: invoice.issue_date,
      due_date: invoice.due_date ?? '',
      discount_egp: minorToEgpInput(invoice.discount_minor),
      notes: invoice.notes ?? '',
    });
    setVatExempt(invoice.vat_rate_bp === 0);
    setLines(
      linesQuery.data.length === 0
        ? [emptyLine(nextKey.current++)]
        : linesQuery.data.map((line) => ({
            key: nextKey.current++,
            stockItemId: line.stock_item_id ?? '',
            description: line.description,
            itemCode: line.item_code ?? '',
            quantity: quantityMilliToInput(line.quantity_milli),
            unitPrice: minorToEgpInput(line.unit_price_minor),
          }))
    );
  }, [invoiceQuery.data, linesQuery.data, reset]);

  const companyId = watch('company_id');
  const contactId = watch('contact_id');
  const dealId = watch('deal_id');
  const issueDate = watch('issue_date');
  const dueDate = watch('due_date');
  const discountInput = watch('discount_egp');

  /** The rate the invoice is written on: the company's own, unless the user turned VAT off. */
  const tenantRateBp = tenantQuery.data?.vat_rate_bp ?? DEFAULT_VAT_RATE_BP;
  const vatRateBp = vatExempt ? 0 : tenantRateBp;

  const dealOptions = useMemo(
    () => [
      { value: '', label: t.common.none },
      ...(dealsQuery.data ?? []).map((deal) => ({
        value: deal.id,
        label: deal.title,
      })),
    ],
    [dealsQuery.data]
  );

  const companyOptions = useMemo(
    () => [
      { value: '', label: t.common.none },
      ...(companiesQuery.data ?? []).map((company) => ({
        value: company.id,
        label: company.name,
        sublabel: company.tax_number ?? undefined,
      })),
    ],
    [companiesQuery.data]
  );

  const stockItemOptions = useMemo(
    () => [
      { value: '', label: t.invoices.lineStockItemNone },
      ...(stockItemsQuery.data ?? [])
        .filter((item) => item.is_active)
        .map((item) => ({
          value: item.id,
          label: `${item.name} (${item.code})`,
          sublabel: item.unit,
        })),
    ],
    [stockItemsQuery.data]
  );

  const contactOptions = useMemo(
    () => [
      { value: '', label: t.common.none },
      ...(contactsQuery.data ?? []).map((contact) => ({
        value: contact.id,
        label: contact.name,
        sublabel: contact.phone ?? undefined,
      })),
    ],
    [contactsQuery.data]
  );

  const parsedLines = useMemo(
    () =>
      lines
        .filter((line) => line.description.trim().length > 0)
        .map((line) => ({
          quantity_milli: parseQuantityToMilli(line.quantity) ?? 0,
          unit_price_minor: parseEgpToMinor(line.unitPrice) ?? 0,
        }))
        .filter((line) => line.quantity_milli > 0),
    [lines]
  );

  const totals = useMemo(
    () => computeInvoiceTotals(parsedLines, parseEgpToMinor(discountInput ?? '') ?? 0, vatRateBp),
    [parsedLines, discountInput, vatRateBp]
  );

  /** A deal carries the customer and the price it was negotiated on. */
  function handleDealChange(value: string) {
    setValue('deal_id', value);
    const deal = (dealsQuery.data ?? []).find((item) => item.id === value);
    if (!deal) return;
    if (deal.company_id) {
      const company = (companiesQuery.data ?? []).find((item) => item.id === deal.company_id);
      setValue('company_id', deal.company_id);
      if (company) {
        setValue('buyer_name', company.name);
        setValue('buyer_tax_number', company.tax_number ?? '');
        setValue('buyer_address', company.address ?? '');
      }
    }
    if (deal.contact_id) setValue('contact_id', deal.contact_id);
    if (!deal.company_id) setValue('buyer_name', deal.title);
  }

  function handleCompanyChange(value: string) {
    setValue('company_id', value);
    setValue('contact_id', '');
    const company = (companiesQuery.data ?? []).find((item) => item.id === value);
    if (!company) return;
    setValue('buyer_name', company.name);
    setValue('buyer_tax_number', company.tax_number ?? '');
    setValue('buyer_address', company.address ?? '');
  }

  function handleContactChange(value: string) {
    setValue('contact_id', value);
    const contact = (contactsQuery.data ?? []).find((item) => item.id === value);
    if (!contact) return;
    if (contact.name && !watch('buyer_name')) setValue('buyer_name', contact.name);
    if (contact.company_id && !watch('company_id')) setValue('company_id', contact.company_id);
  }

  /** Picking an item fills the line from the item; a free line keeps whatever was typed. */
  function handleLineItemChange(key: number, stockItemId: string) {
    const item = (stockItemsQuery.data ?? []).find((candidate) => candidate.id === stockItemId);
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line;
        if (!item) return { ...line, stockItemId };
        return {
          ...line,
          stockItemId,
          description: line.description.trim() ? line.description : item.name,
          itemCode: line.itemCode.trim() ? line.itemCode : item.code,
          unitPrice: line.unitPrice.trim()
            ? line.unitPrice
            : minorToEgpInput(item.sale_price_minor),
        };
      })
    );
  }

  function updateLine(key: number, patch: Partial<LineDraft>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: number) {
    setLines((current) => (current.length === 1 ? current : current.filter((l) => l.key !== key)));
  }

  async function onSubmit(values: InvoiceFormValues) {
    setServerError(null);
    setLineError(null);

    const prepared: InvoiceLineInput[] = [];
    for (const line of lines) {
      if (!line.description.trim()) continue;
      const quantity = parseQuantityToMilli(line.quantity);
      if (quantity === null) {
        setLineError(t.invoices.errorQuantity);
        return;
      }
      const price = parseEgpToMinor(line.unitPrice);
      if (price === null) {
        setLineError(t.invoices.errorPrice);
        return;
      }
      prepared.push({
        description: line.description.trim(),
        item_code: line.itemCode.trim() || null,
        stock_item_id: line.stockItemId || null,
        quantity_milli: quantity,
        unit_price_minor: price,
      });
    }

    if (prepared.length === 0 || prepared.every((line) => line.unit_price_minor === 0)) {
      setLineError(t.invoices.errorLines);
      return;
    }

    const discountMinor = parseEgpToMinor(values.discount_egp) ?? 0;
    const subtotalMinor = prepared.reduce(
      (sum, line) => sum + lineTotalMinor(line.unit_price_minor, line.quantity_milli),
      0
    );
    if (discountMinor > subtotalMinor) {
      setLineError(t.invoices.errorDiscount);
      return;
    }

    const payload: InvoiceInput = {
      buyer_name: values.buyer_name,
      buyer_tax_number: values.buyer_tax_number || null,
      buyer_address: values.buyer_address || null,
      seller_name: values.seller_name,
      seller_tax_number: values.seller_tax_number || null,
      seller_address: values.seller_address || null,
      company_id: values.company_id || null,
      contact_id: values.contact_id || null,
      deal_id: values.deal_id || invoiceQuery.data?.deal_id || searchParams.get('dealId') || null,
      quotation_id: invoiceQuery.data?.quotation_id ?? searchParams.get('quotationId') ?? null,
      owner_id: canManageTenant(tenantRole)
        ? values.owner_id || null
        : (invoiceQuery.data?.owner_id ?? null),
      issue_date: values.issue_date,
      due_date: values.due_date || null,
      discount_minor: discountMinor,
      vat_rate_bp: vatRateBp,
      notes: values.notes || null,
      lines: prepared,
    };

    try {
      if (isEdit && id) {
        const saved = await updateInvoice.mutateAsync({ id, input: payload });
        notify(t.invoices.toastUpdated);
        navigate(`/invoices/${saved.id}`);
        return;
      }
      const created = await createInvoice.mutateAsync(payload);
      notify(t.invoices.toastCreated);
      navigate(`/invoices/${created.id}`);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  if (isEdit) {
    if (invoiceQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
    if (invoiceQuery.isError) {
      if (isPermissionError(invoiceQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(invoiceQuery.error)}
          onRetry={() => void invoiceQuery.refetch()}
        />
      );
    }
    if (!invoiceQuery.data) return <NoPermissionState />;
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/invoices/${id}` : '/invoices'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.invoices.backToInvoices}</span>
        </Link>
        <h2 className="text-lg font-bold text-slate-900">
          {isEdit ? t.invoices.editPageTitle : t.invoices.newPageTitle}
        </h2>
      </div>

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{t.invoices.sectionCustomer}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect
              label={t.invoices.dealLabel}
              value={dealId}
              onChange={handleDealChange}
              options={dealOptions}
            />
            <SearchableSelect
              label={t.invoices.companyLabel}
              value={companyId}
              onChange={handleCompanyChange}
              options={companyOptions}
            />
            <SearchableSelect
              label={t.invoices.contactLabel}
              value={contactId}
              onChange={handleContactChange}
              options={contactOptions}
            />
            <Input
              label={t.invoices.buyerNameLabel}
              required
              error={errors.buyer_name?.message}
              {...register('buyer_name')}
            />
            <Input label={t.invoices.buyerTaxLabel} dir="ltr" {...register('buyer_tax_number')} />
            {canManageTenant(tenantRole) ? (
              <SearchableSelect
                label={t.invoices.ownerLabel}
                value={watch('owner_id') ?? ''}
                onChange={(value) => setValue('owner_id', value, { shouldDirty: true })}
                help={t.form.helpOwner}
                options={[
                  { value: '', label: t.common.none },
                  ...(teamQuery.data ?? []).map((member) => ({
                    value: member.user_id,
                    label: personName(member),
                  })),
                ]}
              />
            ) : null}
          </div>
          <Input label={t.invoices.buyerAddressLabel} {...register('buyer_address')} />
          <p className="text-[11px] text-slate-400">{t.invoices.customerHint}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-1 space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{t.invoices.sectionDetails}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label={t.invoices.issueDateLabel}
              required
              value={issueDate ?? ''}
              onChange={(day) => setValue('issue_date', day, { shouldDirty: true })}
              error={errors.issue_date?.message}
            />
            <DateField
              label={t.invoices.dueDateLabel}
              required
              value={dueDate ?? ''}
              onChange={(day) => setValue('due_date', day, { shouldDirty: true })}
              error={
                errors.due_date?.message ??
                (dueDate && issueDate && dueDate < issueDate ? t.invoices.errorDueDate : undefined)
              }
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label={t.invoices.sellerNameLabel} {...register('seller_name')} />
            <Input label={t.invoices.sellerTaxLabel} dir="ltr" {...register('seller_tax_number')} />
            <Input label={t.invoices.sellerAddressLabel} {...register('seller_address')} />
          </div>
          <p className="text-[11px] text-slate-400">{t.invoices.sellerHint}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-2 space-y-4 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{t.invoices.sectionLines}</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLines((current) => [...current, emptyLine(nextKey.current++)])}
            >
              <PlusIcon />
              {t.invoices.addLineButton}
            </Button>
          </div>

          {lines.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">{t.invoices.emptyLines}</p>
          ) : (
            <div className="space-y-3">
              {lines.map((line, index) => {
                const quantity = parseQuantityToMilli(line.quantity) ?? 0;
                const price = parseEgpToMinor(line.unitPrice) ?? 0;
                const lineTotal = lineTotalMinor(price, quantity);
                return (
                  <div
                    key={line.key}
                    className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {fillTemplate(t.invoices.lineNumber, { index: index + 1 })}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={t.invoices.removeLineAria}
                        disabled={lines.length === 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-12">
                        <SearchableSelect
                          label={t.invoices.lineStockItemLabel}
                          value={line.stockItemId}
                          onChange={(next) => handleLineItemChange(line.key, next)}
                          options={stockItemOptions}
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <Input
                          id={`line-description-${line.key}`}
                          label={t.invoices.lineDescriptionLabel}
                          placeholder={t.invoices.lineDescriptionPlaceholder}
                          value={line.description}
                          onChange={(event) =>
                            updateLine(line.key, { description: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          id={`line-quantity-${line.key}`}
                          label={t.invoices.lineQuantityLabel}
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.key, { quantity: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <MoneyField
                          id={`line-unit-price-${line.key}`}
                          label={t.invoices.lineUnitPriceLabel}
                          value={line.unitPrice}
                          onChange={(value) => updateLine(line.key, { unitPrice: value })}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          id={`line-item-code-${line.key}`}
                          label={t.invoices.lineItemCodeLabel}
                          dir="ltr"
                          value={line.itemCode}
                          onChange={(event) =>
                            updateLine(line.key, { itemCode: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs">
                      <span className="text-slate-500">{t.invoices.lineTotalLabel}</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatMoneyEGP(lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {lineError ? <p className="text-xs text-rose-600">{lineError}</p> : null}
          <p className="text-[11px] text-slate-400">{t.invoices.lineStockItemHint}</p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="crm-card animate-card-rise stagger-3 space-y-4 rounded-xl p-5 lg:col-span-2">
            <h3 className="text-sm font-bold text-slate-900">{t.invoices.sectionTotals}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <MoneyField
                label={t.invoices.discountLabel}
                value={watch('discount_egp') ?? ''}
                onChange={(value) => setValue('discount_egp', value, { shouldDirty: true })}
                error={errors.discount_egp?.message}
              />
              <div className="space-y-1.5">
                <p className="block text-xs font-medium text-slate-700 text-start">
                  {t.invoices.vatChoiceLabel}
                </p>
                <div className="flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-slate-50/60 p-1">
                  <button
                    type="button"
                    onClick={() => setVatExempt(false)}
                    className={`h-7 flex-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      vatExempt
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'bg-white text-blue-700 shadow-2xs'
                    }`}
                  >
                    {fillTemplate(t.invoices.vatWithRate, { rate: tenantRateBp / 100 })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVatExempt(true)}
                    className={`h-7 flex-1 rounded text-xs font-medium transition-all cursor-pointer ${
                      vatExempt
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.invoices.vatNone}
                  </button>
                </div>
              </div>
            </div>
            <Textarea label={t.invoices.notesLabel} rows={3} {...register('notes')} />
            <p className="text-[11px] text-slate-400">{t.invoices.vatChosenHint}</p>
          </div>

          <div className="crm-card animate-card-rise stagger-3 space-y-3 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">{t.invoices.totalsTitle}</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.invoices.subtotalLabel}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.subtotalMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{t.invoices.discountLabel}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.discountMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">
                  {vatExempt
                    ? t.invoices.vatNone
                    : fillTemplate(t.invoices.vatWithRate, { rate: vatRateBp / 100 })}
                </dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.vatMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <dt className="font-bold text-slate-900">{t.invoices.totalLabel}</dt>
                <dd className="text-base font-bold text-blue-600 tabular-nums">
                  {formatMoneyEGP(totals.totalMinor)}
                </dd>
              </div>
            </dl>
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? t.common.saving : t.invoices.saveButton}
            </Button>
            <p className="text-[11px] text-slate-400">{t.invoices.saveHint}</p>
          </div>
        </div>
      </form>
    </section>
  );
}
