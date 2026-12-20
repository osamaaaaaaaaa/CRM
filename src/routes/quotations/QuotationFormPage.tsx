import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { zodResolver } from '../../lib/zodResolver';
import { useActiveTenantQuery } from '../../features/settings/api';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitsQuery } from '../../features/units/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { useQuotationLinesQuery, useQuotationQuery } from '../../features/quotations/queries';
import {
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
} from '../../features/quotations/mutations';
import {
  DEFAULT_VAT_RATE_BP,
  computeInvoiceTotals,
  lineTotalMinor,
  parseQuantityToMilli,
  quantityMilliToInput,
} from '../../features/invoices/totals';
import { todayInCairo } from '../../features/invoices/status';
import type { QuotationInput, QuotationLineInput } from '../../features/quotations/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const quotationFormSchema = z.object({
  company_id: z.string(),
  contact_id: z.string(),
  deal_id: z.string().min(1, ar.quotations.dealRequired),
  buyer_name: z.string().trim().min(1, ar.quotations.errorBuyer).max(200),
  buyer_tax_number: z.string().trim(),
  buyer_address: z.string().trim(),
  seller_name: z.string().trim().max(200),
  seller_tax_number: z.string().trim(),
  seller_address: z.string().trim(),
  issue_date: z.string().min(1, ar.quotations.errorIssueDate),
  valid_until: z.string(),
  discount_egp: z
    .string()
    .trim()
    .refine((value) => value === '' || parseEgpToMinor(value) !== null, {
      message: ar.validation.invalidAmount,
    }),
  notes: z.string().trim(),
});

type QuotationFormValues = z.infer<typeof quotationFormSchema>;

interface LineDraft {
  key: number;
  description: string;
  itemCode: string;
  quantity: string;
  unitPrice: string;
}

function emptyLine(key: number): LineDraft {
  return { key, description: '', itemCode: '', quantity: '1', unitPrice: '' };
}

function addDays(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** A quotation is usually open for a month; the invoice editor's payment term is 14 days. */
const QUOTATION_VALIDITY_DAYS = 30;

export function QuotationFormPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const tenantQuery = useActiveTenantQuery();
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const dealsQuery = useDealsQuery();
  const unitsQuery = useUnitsQuery();
  const leadsQuery = useLeadsQuery();
  const projectsQuery = useProjectsQuery();
  const quotationQuery = useQuotationQuery(id);
  const linesQuery = useQuotationLinesQuery(id);
  const createQuotation = useCreateQuotationMutation();
  const updateQuotation = useUpdateQuotationMutation();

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
  } = useForm<QuotationFormValues>({
    resolver: zodResolver(quotationFormSchema),
    defaultValues: {
      company_id: searchParams.get('companyId') ?? '',
      contact_id: searchParams.get('contactId') ?? '',
      deal_id: searchParams.get('dealId') ?? '',
      buyer_name: '',
      buyer_tax_number: '',
      buyer_address: '',
      seller_name: '',
      seller_tax_number: '',
      seller_address: '',
      issue_date: todayInCairo(),
      valid_until: addDays(todayInCairo(), QUOTATION_VALIDITY_DAYS),
      discount_egp: '',
      notes: '',
    },
  });

  // A new quotation starts with the company's own details as the seller.
  useEffect(() => {
    if (isEdit) return;
    const tenant = tenantQuery.data;
    if (!tenant) return;
    setValue('seller_name', tenant.name);
    setValue('seller_tax_number', tenant.tax_number ?? '');
    setValue(
      'seller_address',
      [tenant.address, tenant.city].filter(Boolean).join(ar.common.listSeparator)
    );
  }, [isEdit, tenantQuery.data, setValue]);

  // A quotation opened from a lead carries that lead's person and company through: the match
  // sheet passes `leadId`, and the buyer fields were staying empty because only companyId and
  // contactId were read.
  useEffect(() => {
    if (isEdit) return;
    const leadId = searchParams.get('leadId');
    if (!leadId) return;
    const lead = (leadsQuery.data ?? []).find((row) => row.id === leadId);
    if (!lead) return;
    const buyer = lead.company_name?.trim() || lead.name;
    setValue('buyer_name', buyer);
    if (lead.converted_contact_id) setValue('contact_id', lead.converted_contact_id);

    // A lead carries a company name and a phone or an email, not record ids. Match what the
    // records already hold so the company and the contact are filled rather than «بدون تحديد».
    const wanted = buyer.trim().toLowerCase();
    const company = (companiesQuery.data ?? []).find(
      (row) => row.name.trim().toLowerCase() === wanted
    );
    if (company) setValue('company_id', company.id);
    const digits = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '').slice(-9);
    const email = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();
    const contact = (contactsQuery.data ?? []).find(
      (row) =>
        (digits(lead.phone) !== '' && digits(row.phone) === digits(lead.phone)) ||
        (digits(lead.whatsapp) !== '' && digits(row.phone) === digits(lead.whatsapp)) ||
        (email(lead.email) !== '' && email(row.email) === email(lead.email))
    );
    if (contact) setValue('contact_id', contact.id);
  }, [isEdit, searchParams, leadsQuery.data, companiesQuery.data, contactsQuery.data, setValue]);

  // A quotation opened from a company starts on that company.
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

  // A quotation started from a matched unit opens on that unit's code and price.
  const unitPrefilled = useRef(false);
  useEffect(() => {
    if (isEdit || unitPrefilled.current) return;
    const unitId = searchParams.get('unitId');
    if (!unitId) return;
    const unit = (unitsQuery.data ?? []).find((item) => item.id === unitId);
    if (!unit) return;
    const project = (projectsQuery.data ?? []).find((item) => item.id === unit.project_id);
    unitPrefilled.current = true;
    setLines([
      {
        key: 1,
        description: fillTemplate(ar.matching.quotationLine, {
          code: unit.code,
          project: project?.name ?? '—',
        }),
        itemCode: unit.code,
        quantity: '1',
        unitPrice: String(unit.price_minor / 100),
      },
    ]);
  }, [isEdit, searchParams, unitsQuery.data, projectsQuery.data]);

  // A quotation opened from a deal starts on the deal's company and contact.
  useEffect(() => {
    if (isEdit) return;
    const dealId = searchParams.get('dealId');
    const deal = (dealsQuery.data ?? []).find((item) => item.id === dealId);
    if (!deal) return;
    if (deal.contact_id) setValue('contact_id', deal.contact_id);
    if (!deal.company_id) return;
    const company = (companiesQuery.data ?? []).find((item) => item.id === deal.company_id);
    setValue('company_id', deal.company_id);
    setValue('buyer_name', company?.name ?? '');
    setValue('buyer_tax_number', company?.tax_number ?? '');
    setValue('buyer_address', company?.address ?? '');
  }, [isEdit, searchParams, dealsQuery.data, companiesQuery.data, setValue]);

  useEffect(() => {
    const quotation = quotationQuery.data;
    if (!quotation || !linesQuery.data) return;
    reset({
      company_id: quotation.company_id ?? '',
      contact_id: quotation.contact_id ?? '',
      deal_id: quotation.deal_id ?? '',
      buyer_name: quotation.buyer_name,
      buyer_tax_number: quotation.buyer_tax_number ?? '',
      buyer_address: quotation.buyer_address ?? '',
      seller_name: quotation.seller_name,
      seller_tax_number: quotation.seller_tax_number ?? '',
      seller_address: quotation.seller_address ?? '',
      issue_date: quotation.issue_date,
      valid_until: quotation.valid_until ?? '',
      discount_egp: minorToEgpInput(quotation.discount_minor),
      notes: quotation.notes ?? '',
    });
    setLines(
      linesQuery.data.length === 0
        ? [emptyLine(nextKey.current++)]
        : linesQuery.data.map((line) => ({
            key: nextKey.current++,
            description: line.description,
            itemCode: line.item_code ?? '',
            quantity: quantityMilliToInput(line.quantity_milli),
            unitPrice: minorToEgpInput(line.unit_price_minor),
          }))
    );
  }, [quotationQuery.data, linesQuery.data, reset]);

  const tenantVatRateBp = tenantQuery.data?.vat_rate_bp ?? DEFAULT_VAT_RATE_BP;
  const companyId = watch('company_id');
  const contactId = watch('contact_id');
  const dealId = watch('deal_id');
  const issueDate = watch('issue_date');
  const validUntil = watch('valid_until');
  const discountInput = watch('discount_egp');

  const dealOptions = useMemo(
    () =>
      (dealsQuery.data ?? []).map((deal) => ({
        value: deal.id,
        label: deal.title,
        sublabel: deal.amount_minor ? formatMoneyEGP(deal.amount_minor) : undefined,
      })),
    [dealsQuery.data]
  );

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

  const contactOptions = useMemo(
    () => [
      { value: '', label: ar.common.none },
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
    () =>
      computeInvoiceTotals(
        parsedLines,
        parseEgpToMinor(discountInput ?? '') ?? 0,
        DEFAULT_VAT_RATE_BP
      ),
    [parsedLines, discountInput]
  );

  /** Picking the deal fills the customer from it; the quotation is written for that deal. */
  function handleDealChange(value: string) {
    setValue('deal_id', value, { shouldValidate: true });
    const deal = (dealsQuery.data ?? []).find((item) => item.id === value);
    if (!deal) return;
    if (deal.contact_id) setValue('contact_id', deal.contact_id);
    if (deal.company_id) {
      const company = (companiesQuery.data ?? []).find((item) => item.id === deal.company_id);
      setValue('company_id', deal.company_id);
      if (company) {
        setValue('buyer_name', company.name);
        setValue('buyer_tax_number', company.tax_number ?? '');
        setValue('buyer_address', company.address ?? '');
      }
    } else if (!watch('buyer_name')) {
      setValue('buyer_name', deal.title);
    }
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

  function updateLine(key: number, patch: Partial<LineDraft>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: number) {
    setLines((current) => (current.length === 1 ? current : current.filter((l) => l.key !== key)));
  }

  async function onSubmit(values: QuotationFormValues) {
    setServerError(null);
    setLineError(null);

    const prepared: QuotationLineInput[] = [];
    for (const line of lines) {
      if (!line.description.trim()) continue;
      const quantity = parseQuantityToMilli(line.quantity);
      if (quantity === null) {
        setLineError(ar.quotations.errorQuantity);
        return;
      }
      const price = parseEgpToMinor(line.unitPrice);
      if (price === null) {
        setLineError(ar.quotations.errorPrice);
        return;
      }
      prepared.push({
        description: line.description.trim(),
        item_code: line.itemCode.trim() || null,
        quantity_milli: quantity,
        unit_price_minor: price,
      });
    }

    if (prepared.length === 0 || prepared.every((line) => line.unit_price_minor === 0)) {
      setLineError(ar.quotations.errorLines);
      return;
    }

    const discountMinor = parseEgpToMinor(values.discount_egp) ?? 0;
    const subtotalMinor = prepared.reduce(
      (sum, line) => sum + lineTotalMinor(line.unit_price_minor, line.quantity_milli),
      0
    );
    if (discountMinor > subtotalMinor) {
      setLineError(ar.quotations.errorDiscount);
      return;
    }

    if (values.valid_until && values.valid_until < values.issue_date) {
      setLineError(ar.quotations.errorValidUntil);
      return;
    }

    const payload: QuotationInput = {
      buyer_name: values.buyer_name,
      buyer_tax_number: values.buyer_tax_number || null,
      buyer_address: values.buyer_address || null,
      seller_name: values.seller_name,
      seller_tax_number: values.seller_tax_number || null,
      seller_address: values.seller_address || null,
      company_id: values.company_id || null,
      contact_id: values.contact_id || null,
      deal_id: values.deal_id || quotationQuery.data?.deal_id || null,
      issue_date: values.issue_date,
      valid_until: values.valid_until || null,
      discount_minor: discountMinor,
      vat_rate_bp: quotationQuery.data?.vat_rate_bp ?? tenantVatRateBp,
      notes: values.notes || null,
      lines: prepared,
    };

    try {
      if (isEdit && id) {
        const saved = await updateQuotation.mutateAsync({ id, input: payload });
        notify(ar.quotations.toastUpdated);
        navigate(`/quotations/${saved.id}`);
        return;
      }
      const created = await createQuotation.mutateAsync(payload);
      notify(ar.quotations.toastCreated);
      navigate(`/quotations/${created.id}`);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  if (isEdit) {
    if (quotationQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
    if (quotationQuery.isError) {
      if (isPermissionError(quotationQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(quotationQuery.error)}
          onRetry={() => void quotationQuery.refetch()}
        />
      );
    }
    if (!quotationQuery.data) return <NoPermissionState />;
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/quotations/${id}` : '/quotations'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.quotations.backToQuotations}</span>
        </Link>
        <h2 className="text-lg font-bold text-slate-900">
          {isEdit ? ar.quotations.editPageTitle : ar.quotations.newPageTitle}
        </h2>
      </div>

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{ar.quotations.sectionCustomer}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect
              label={ar.quotations.dealLabel}
              value={dealId}
              onChange={handleDealChange}
              options={dealOptions}
              placeholder={ar.quotations.dealPlaceholder}
              error={errors.deal_id?.message}
            />
            <SearchableSelect
              label={ar.quotations.companyLabel}
              value={companyId}
              onChange={handleCompanyChange}
              options={companyOptions}
            />
            <SearchableSelect
              label={ar.quotations.contactLabel}
              value={contactId}
              onChange={handleContactChange}
              options={contactOptions}
            />
            <Input
              label={ar.quotations.buyerNameLabel}
              error={errors.buyer_name?.message}
              {...register('buyer_name')}
            />
            <Input
              label={ar.quotations.buyerTaxLabel}
              dir="ltr"
              {...register('buyer_tax_number')}
            />
          </div>
          <Input label={ar.quotations.buyerAddressLabel} {...register('buyer_address')} />
          <p className="text-[11px] text-slate-400">
            {watch('buyer_name').trim() === '' ? ar.quotations.customerHint : null}
          </p>
        </div>

        <div className="crm-card animate-card-rise stagger-1 space-y-4 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900">{ar.quotations.sectionDetails}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label={ar.quotations.issueDateLabel}
              value={issueDate ?? ''}
              onChange={(day) => setValue('issue_date', day, { shouldDirty: true })}
              error={errors.issue_date?.message}
            />
            <DateField
              label={ar.quotations.validUntilLabel}
              value={validUntil ?? ''}
              onChange={(day) => setValue('valid_until', day, { shouldDirty: true })}
              error={
                errors.valid_until?.message ??
                (validUntil && issueDate && validUntil < issueDate
                  ? ar.quotations.errorValidUntil
                  : undefined)
              }
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label={ar.quotations.sellerNameLabel} {...register('seller_name')} />
            <Input
              label={ar.quotations.sellerTaxLabel}
              dir="ltr"
              {...register('seller_tax_number')}
            />
            <Input label={ar.quotations.sellerAddressLabel} {...register('seller_address')} />
          </div>
          <p className="text-[11px] text-slate-400">{ar.quotations.sellerHint}</p>
        </div>

        <div className="crm-card animate-card-rise stagger-2 space-y-4 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{ar.quotations.sectionLines}</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLines((current) => [...current, emptyLine(nextKey.current++)])}
            >
              <PlusIcon />
              {ar.quotations.addLineButton}
            </Button>
          </div>

          {lines.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">{ar.quotations.emptyLines}</p>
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
                        {fillTemplate(ar.quotations.lineNumber, { index: index + 1 })}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={ar.quotations.removeLineAria}
                        disabled={lines.length === 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <Input
                          id={`line-description-${line.key}`}
                          label={ar.quotations.lineDescriptionLabel}
                          placeholder={ar.quotations.lineDescriptionPlaceholder}
                          value={line.description}
                          onChange={(event) =>
                            updateLine(line.key, { description: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          id={`line-quantity-${line.key}`}
                          label={ar.quotations.lineQuantityLabel}
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.key, { quantity: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          id={`line-unit-price-${line.key}`}
                          label={ar.quotations.lineUnitPriceLabel}
                          inputMode="decimal"
                          suffix={ar.common.egpUnit}
                          value={line.unitPrice}
                          onChange={(event) =>
                            updateLine(line.key, { unitPrice: event.target.value })
                          }
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          id={`line-item-code-${line.key}`}
                          label={ar.quotations.lineItemCodeLabel}
                          dir="ltr"
                          value={line.itemCode}
                          onChange={(event) =>
                            updateLine(line.key, { itemCode: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs">
                      <span className="text-slate-500">{ar.quotations.lineTotalLabel}</span>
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
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="crm-card animate-card-rise stagger-3 space-y-4 rounded-xl p-5 lg:col-span-2">
            <h3 className="text-sm font-bold text-slate-900">{ar.quotations.sectionTotals}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={ar.quotations.discountLabel}
                inputMode="decimal"
                suffix={ar.common.egpUnit}
                error={errors.discount_egp?.message}
                {...register('discount_egp')}
              />
            </div>
            <Textarea label={ar.quotations.notesLabel} rows={3} {...register('notes')} />
            <p className="text-[11px] text-slate-400">{ar.quotations.vatHint}</p>
          </div>

          <div className="crm-card animate-card-rise stagger-3 space-y-3 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">{ar.quotations.totalsTitle}</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{ar.quotations.subtotalLabel}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.subtotalMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{ar.quotations.discountLabel}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.discountMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{ar.quotations.vatLabel}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(totals.vatMinor)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <dt className="font-bold text-slate-900">{ar.quotations.totalLabel}</dt>
                <dd className="text-base font-bold text-blue-600 tabular-nums">
                  {formatMoneyEGP(totals.totalMinor)}
                </dd>
              </div>
            </dl>
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? ar.common.saving : ar.quotations.saveButton}
            </Button>
            <p className="text-[11px] text-slate-400">{ar.quotations.saveHint}</p>
          </div>
        </div>
      </form>
    </section>
  );
}
