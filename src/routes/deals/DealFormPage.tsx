import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { PRIORITY_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { useDealQuery, useStagesQuery } from '../../features/deals/queries';
import {
  useCustomFieldsQuery,
  useCustomFieldValuesQuery,
} from '../../features/customFields/queries';
import { useSetCustomFieldValuesMutation } from '../../features/customFields/mutations';
import {
  customValuesForRecord,
  emptyCustomValues,
  fieldsForEntity,
  validateCustomValues,
} from '../../features/customFields/validate';
import type { CustomFieldValueMap, CustomValueErrors } from '../../features/customFields/types';
import { CustomFieldsSection } from '../../components/customFields/CustomFieldsSection';
import { useCreateDealMutation, useUpdateDealMutation } from '../../features/deals/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { getStageDotClass } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const dealFormSchema = z.object({
  title: z.string().trim().min(1, ar.validation.required).max(180),
  amount_egp: z
    .string()
    .trim()
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0), {
      message: ar.validation.invalidAmount,
    }),
  stage_id: z.string().min(1, ar.validation.required),
  priority: z.string(),
  company_id: z.string(),
  contact_id: z.string(),
  lead_id: z.string(),
  expected_close_date: z.string(),
  lost_reason: z.string().trim(),
  notes: z.string().trim(),
});

type DealFormValues = z.infer<typeof dealFormSchema>;

export function DealFormPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const stagesQuery = useStagesQuery();
  const dealQuery = useDealQuery(id);
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const leadsQuery = useLeadsQuery();
  const createDeal = useCreateDealMutation();
  const updateDeal = useUpdateDealMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const customFieldsQuery = useCustomFieldsQuery();
  const customValuesQuery = useCustomFieldValuesQuery('deal', id ? [id] : []);
  const setCustomValuesRemote = useSetCustomFieldValuesMutation();
  const [customValues, setCustomValues] = useState<CustomFieldValueMap>({});
  const [customErrors, setCustomErrors] = useState<CustomValueErrors>({});

  const customFields = useMemo(
    () => fieldsForEntity(customFieldsQuery.data ?? [], 'deal'),
    [customFieldsQuery.data]
  );

  const stages = useMemo(() => stagesQuery.data ?? [], [stagesQuery.data]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DealFormValues>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: {
      title: '',
      amount_egp: '',
      stage_id: searchParams.get('stageId') ?? '',
      priority: 'medium',
      company_id: searchParams.get('companyId') ?? '',
      contact_id: searchParams.get('contactId') ?? '',
      lead_id: searchParams.get('leadId') ?? '',
      expected_close_date: '',
      lost_reason: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!isEdit && stages.length > 0 && !watch('stage_id')) {
      const firstStage = stages[0];
      if (firstStage) setValue('stage_id', firstStage.id);
    }
  }, [isEdit, stages, setValue, watch]);

  useEffect(() => {
    if (!dealQuery.data) return;
    const d = dealQuery.data;
    reset({
      title: d.title,
      amount_egp: minorToEgpInput(d.amount_minor),
      stage_id: d.stage_id,
      priority: d.priority,
      company_id: d.company_id ?? '',
      contact_id: d.contact_id ?? '',
      lead_id: d.lead_id ?? '',
      expected_close_date: d.expected_close_date ?? '',
      lost_reason: d.lost_reason ?? '',
      notes: d.notes ?? '',
    });
  }, [dealQuery.data, reset]);

  useEffect(() => {
    if (customFields.length === 0) return;

    if (isEdit && id) {
      if (!customValuesQuery.data) return;
      setCustomValues(customValuesForRecord(customFields, customValuesQuery.data, id));
      return;
    }

    setCustomValues((prev) =>
      Object.keys(prev).length > 0 ? prev : emptyCustomValues(customFields)
    );
  }, [customFields, customValuesQuery.data, id, isEdit]);

  if (stagesQuery.isLoading || (isEdit && dealQuery.isLoading)) return <LoadingState />;
  if (isEdit) {
    if (dealQuery.isError) {
      if (isPermissionError(dealQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(dealQuery.error)}
          onRetry={() => void dealQuery.refetch()}
        />
      );
    }
    if (!dealQuery.data) return <NoPermissionState />;
  }

  const stageVal = watch('stage_id');
  const priorityVal = watch('priority');
  const companyVal = watch('company_id');
  const contactVal = watch('contact_id');
  const leadVal = watch('lead_id');
  const selectedStage = stages.find((s) => s.id === stageVal);

  const stageOptions = stages.map((s) => ({
    value: s.id,
    label: s.name,
    sublabel: `${s.probability}%`,
    dotClass: getStageDotClass(s.color),
  }));

  const companyOptions = [
    { value: '', label: ar.common.none },
    ...(companiesQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const contactOptions = [
    { value: '', label: ar.common.none },
    ...(contactsQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const leadOptions = [
    { value: '', label: ar.common.none },
    ...(leadsQuery.data ?? []).map((l) => ({ value: l.id, label: l.name })),
  ];

  async function onSubmit(values: DealFormValues) {
    setServerError(null);

    const nextCustomErrors = validateCustomValues(customFields, customValues);
    setCustomErrors(nextCustomErrors);
    if (Object.keys(nextCustomErrors).length > 0) return;
    const payload = {
      title: values.title.trim(),
      amount_minor: parseEgpToMinor(values.amount_egp) ?? 0,
      stage_id: values.stage_id,
      priority: values.priority || 'medium',
      company_id: values.company_id || null,
      contact_id: values.contact_id || null,
      lead_id: values.lead_id || null,
      expected_close_date: values.expected_close_date || null,
      lost_reason: selectedStage?.is_lost ? values.lost_reason || null : null,
      notes: values.notes || null,
    };

    try {
      if (isEdit && id) {
        await updateDeal.mutateAsync({ id, patch: payload });
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'deal',
            recordId: id,
            values: customValues,
          });
        }
        notify(ar.common.toastSaved);
        navigate(`/deals/${id}`);
      } else {
        const created = await createDeal.mutateAsync(payload);
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'deal',
            recordId: created.id,
            values: customValues,
          });
        }
        notify(ar.common.toastCreated);
        navigate(`/deals/${created.id}`);
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/deals/${id}` : '/deals'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.deals.backToDeals}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? ar.deals.editPageTitle : ar.deals.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.deals.sectionCore}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label={ar.deals.titleLabel}
                error={errors.title?.message}
                {...register('title')}
              />
            </div>
            <Input
              label={ar.deals.amountLabel}
              type="number"
              dir="ltr"
              min="0"
              step="0.01"
              suffix={ar.common.egpUnit}
              error={errors.amount_egp?.message}
              {...register('amount_egp')}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.deals.sectionLinks}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableSelect
              label={ar.deals.stageLabel}
              value={stageVal}
              onChange={(v) => setValue('stage_id', v)}
              options={stageOptions}
              error={errors.stage_id?.message}
            />
            <SearchableSelect
              label={ar.deals.priorityLabel}
              value={priorityVal}
              onChange={(v) => setValue('priority', v)}
              options={PRIORITY_OPTIONS}
            />
            <SearchableSelect
              label={ar.deals.companyLabel}
              value={companyVal}
              onChange={(v) => setValue('company_id', v)}
              options={companyOptions}
            />
            <SearchableSelect
              label={ar.deals.contactLabel}
              value={contactVal}
              onChange={(v) => setValue('contact_id', v)}
              options={contactOptions}
            />
            <SearchableSelect
              label={ar.deals.leadLabel}
              value={leadVal}
              onChange={(v) => setValue('lead_id', v)}
              options={leadOptions}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.deals.sectionSchedule}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DateField
              label={ar.deals.expectedCloseLabel}
              value={watch('expected_close_date') ?? ''}
              onChange={(day) => setValue('expected_close_date', day, { shouldDirty: true })}
            />
            {selectedStage?.is_lost ? (
              <Input label={ar.deals.lostReasonLabel} {...register('lost_reason')} />
            ) : null}
          </div>
          <Textarea label={ar.deals.notesLabel} rows={3} {...register('notes')} />
        </div>

        <CustomFieldsSection
          fields={customFields}
          values={customValues}
          errors={customErrors}
          onChange={(fieldId, value) => {
            setCustomValues((prev) => ({ ...prev, [fieldId]: value }));
            setCustomErrors((prev) => {
              const next = { ...prev };
              delete next[fieldId];
              return next;
            });
          }}
        />

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button
            variant="secondary"
            onClick={() => navigate(isEdit && id ? `/deals/${id}` : '/deals')}
          >
            {ar.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? ar.common.saving : ar.common.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
