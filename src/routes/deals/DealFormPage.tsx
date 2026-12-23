import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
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
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitsQuery } from '../../features/units/queries';
import { useBrokersQuery } from '../../features/brokers/queries';
import { brokerCommissionDefaults } from '../../features/brokers/commission';
import { usePaymentPlanQuery } from '../../features/paymentPlans/queries';
import { useDealCommissionQuery } from '../../features/commissions/queries';
import {
  useCreateCommissionMutation,
  useSaveCommissionSharesMutation,
} from '../../features/commissions/mutations';
import {
  bpToPercent,
  expectedCommissionMinor,
  percentToBp,
} from '../../features/commissions/split';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { getStageDotClass } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { DayField } from '../../components/ui/DateField';
import { MoneyField } from '../../components/ui/MoneyField';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/** A list plus the record's own value, so a value the list does not know still reads as itself. */
function withCurrent(options: readonly SelectOption[], value: string): SelectOption[] {
  if (!value || options.some((option) => option.value === value)) return [...options];
  return [{ value, label: value }, ...options];
}

const dealFormSchema = z.object({
  title: z.string().trim().min(1, t.validation.required).max(180),
  // A deal worth nothing is not a deal: it lands in the forecast, the pipeline total and the
  // commission maths as a real number. The field refuses an empty value instead of writing 0.
  amount_egp: z
    .string()
    .trim()
    .min(1, t.validation.required)
    .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, {
      message: t.validation.invalidAmount,
    }),
  unit_id: z.string(),
  broker_id: z.string(),
  broker_commission_type: z.string(),
  broker_commission_percent: z.string(),
  broker_commission_egp: z.string(),
  stage_id: z.string().min(1, t.validation.required),
  priority: z.string(),
  company_id: z.string(),
  contact_id: z.string(),
  lead_id: z.string(),
  expected_close_date: z.string(),
  lost_reason: z.string().trim(),
  notes: z.string().trim(),
});

type DealFormValues = z.infer<typeof dealFormSchema>;

export function DealFormPage({ currentUserId }: { currentUserId: string | null }) {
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
  const projectsQuery = useProjectsQuery();
  const teamQuery = useTeamQuery();
  const commissionQuery = useDealCommissionQuery(id);
  const unitsQuery = useUnitsQuery();
  const brokersQuery = useBrokersQuery();
  const paymentPlanQuery = usePaymentPlanQuery(id);
  const createCommission = useCreateCommissionMutation();
  const saveCommissionShares = useSaveCommissionSharesMutation();
  const [commissionProject, setCommissionProject] = useState('');
  const [commissionRate, setCommissionRate] = useState('2.5');
  const [commissionRateEdited, setCommissionRateEdited] = useState(false);
  const [commissionAgent, setCommissionAgent] = useState(currentUserId ?? '');
  // True once a person has typed the broker's cut themselves: the broker's default stops
  // applying to that field, because a value someone typed is theirs to keep.
  const [brokerCommissionEdited, setBrokerCommissionEdited] = useState(false);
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
      unit_id: searchParams.get('unitId') ?? '',
      broker_id: '',
      broker_commission_type: 'percent',
      broker_commission_percent: '',
      broker_commission_egp: '',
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
      unit_id: d.unit_id ?? '',
      broker_id: d.broker_id ?? '',
      broker_commission_type: d.broker_commission_type ?? 'percent',
      broker_commission_percent:
        d.broker_commission_percent === null || d.broker_commission_percent === undefined
          ? ''
          : String(d.broker_commission_percent),
      broker_commission_egp: minorToEgpInput(d.broker_commission_minor),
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
  const unitVal = watch('unit_id') ?? '';
  const brokerVal = watch('broker_id') ?? '';
  const brokerTypeVal = watch('broker_commission_type') ?? 'percent';
  const unitProjectName =
    (projectsQuery.data ?? []).find(
      (project) =>
        project.id === (unitsQuery.data ?? []).find((unit) => unit.id === unitVal)?.project_id
    )?.name ?? '';
  const selectedStage = stages.find((s) => s.id === stageVal);

  const stageOptions = stages.map((s) => ({
    value: s.id,
    label: s.name,
    sublabel: `${s.probability}%`,
    dotClass: getStageDotClass(s.color),
  }));

  const companyOptions = [
    { value: '', label: t.common.none },
    ...(companiesQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const contactOptions = [
    { value: '', label: t.common.none },
    ...(contactsQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const unitOptions = [
    { value: '', label: t.common.none },
    ...(unitsQuery.data ?? []).map((unit) => ({
      value: unit.id,
      label: unit.code,
      sublabel:
        (projectsQuery.data ?? []).find((project) => project.id === unit.project_id)?.name ?? '',
    })),
  ];
  const brokerOptions = [
    { value: '', label: t.common.none },
    ...(brokersQuery.data ?? []).map((broker) => ({
      value: broker.id,
      label: broker.name,
      sublabel: broker.company_name ?? '',
    })),
  ];

  // Picking a broker writes the broker's own default cut into the same two fields a person
  // types into, so the save path cannot tell the two apart. It never replaces a value the
  // person already typed over.
  function applyBrokerCommission(brokerId: string) {
    if (brokerCommissionEdited) return;
    const broker = (brokersQuery.data ?? []).find((row) => row.id === brokerId);
    const defaults = brokerCommissionDefaults(broker);
    setValue('broker_commission_type', defaults.type, { shouldDirty: true });
    setValue('broker_commission_percent', defaults.percent, { shouldDirty: true });
    setValue('broker_commission_egp', defaults.amountEgp, { shouldDirty: true });
  }
  const leadOptions = [
    { value: '', label: t.common.none },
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
      unit_id: values.unit_id || null,
      broker_id: values.broker_id || null,
      broker_commission_type: values.broker_id ? values.broker_commission_type : null,
      broker_commission_percent:
        values.broker_id && values.broker_commission_type === 'percent'
          ? Number(values.broker_commission_percent) || null
          : null,
      broker_commission_minor:
        values.broker_id && values.broker_commission_type === 'amount'
          ? parseEgpToMinor(values.broker_commission_egp)
          : null,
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
      let targetDealId = id ?? '';
      if (isEdit && id) {
        await updateDeal.mutateAsync({ id, patch: payload });
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'deal',
            recordId: id,
            values: customValues,
          });
        }
      } else {
        const created = await createDeal.mutateAsync(payload);
        targetDealId = created.id;
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'deal',
            recordId: created.id,
            values: customValues,
          });
        }
      }

      // The split belongs on the deal: when a broker closes it, the agent and the rate are
      // part of the same save. Splitting between two agents stays on the commissions screen.
      //
      // The condition is what the section shows, not whether a field was touched: the form
      // previews an amount from the default 2.5% and the signed-in agent, and a preview the
      // save does not write is a promise the app breaks (that is how a deal came back with no
      // commission and /commissions stayed empty).
      const commissionBp = percentToBp(commissionRate);
      if (commissionAgent && commissionBp !== null && targetDealId && !commissionQuery.data) {
        const commission = await createCommission.mutateAsync({
          deal_id: targetDealId,
          project_id: commissionProject || null,
          rate_bp: commissionBp,
        });
        await saveCommissionShares.mutateAsync({
          commissionId: commission.id,
          shares: [{ agentId: commissionAgent, shareBp: 10000 }],
        });
      }

      notify(isEdit ? t.common.toastSaved : t.common.toastCreated);
      navigate(`/deals/${targetDealId}`);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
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
          <span>{t.deals.backToDeals}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.deals.editPageTitle : t.deals.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.sectionCore}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label={t.deals.titleLabel}
                required
                error={errors.title?.message}
                {...register('title')}
              />
            </div>
            <MoneyField
              label={t.deals.amountLabel}
              name="amount_egp"
              value={watch('amount_egp') ?? ''}
              onChange={(value) => setValue('amount_egp', value, { shouldDirty: true })}
              error={errors.amount_egp?.message}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.sectionLinks}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableSelect
              label={t.deals.stageLabel}
              value={stageVal}
              onChange={(v) => setValue('stage_id', v)}
              options={withCurrent(stageOptions, stageVal)}
              error={errors.stage_id?.message}
              required
            />
            <SearchableSelect
              label={t.deals.priorityLabel}
              value={priorityVal}
              onChange={(v) => setValue('priority', v)}
              options={PRIORITY_OPTIONS}
              required
            />
            <SearchableSelect
              label={t.deals.companyLabel}
              value={companyVal}
              onChange={(v) => setValue('company_id', v)}
              options={withCurrent(companyOptions, companyVal)}
            />
            <SearchableSelect
              label={t.deals.contactLabel}
              value={contactVal}
              onChange={(v) => setValue('contact_id', v)}
              options={withCurrent(contactOptions, contactVal)}
            />
            <SearchableSelect
              label={t.deals.leadLabel}
              value={leadVal}
              onChange={(v) => setValue('lead_id', v)}
              options={withCurrent(leadOptions, leadVal)}
            />
            <SearchableSelect
              label={t.deals.unitLabel}
              value={unitVal}
              onChange={(v) => setValue('unit_id', v, { shouldDirty: true })}
              options={withCurrent(unitOptions, unitVal)}
              help={
                unitProjectName ? `${t.deals.projectOfUnitLabel}: ${unitProjectName}` : undefined
              }
            />
            <Input
              label={t.deals.probabilityLabel}
              dir="ltr"
              readOnly
              value={selectedStage ? String(selectedStage.probability) : ''}
              suffix={t.common.percentUnit}
              help={t.deals.stageLabel}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.sectionSchedule}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DayField
              label={t.deals.expectedCloseLabel}
              name="expected_close_date"
              value={watch('expected_close_date') ?? ''}
              onChange={(day) => setValue('expected_close_date', day, { shouldDirty: true })}
            />
            {selectedStage?.is_lost ? (
              <Input
                label={t.deals.lostReasonLabel}
                required
                error={errors.lost_reason?.message}
                {...register('lost_reason')}
              />
            ) : null}
          </div>
          <Textarea label={t.deals.notesLabel} rows={3} {...register('notes')} />
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.brokerLabel}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SearchableSelect
              label={t.deals.brokerLabel}
              value={brokerVal}
              onChange={(v) => {
                setValue('broker_id', v, { shouldDirty: true });
                applyBrokerCommission(v);
              }}
              options={withCurrent(brokerOptions, brokerVal)}
            />
            <SearchableSelect
              label={t.deals.brokerCommissionTypeLabel}
              value={brokerTypeVal}
              onChange={(v) => {
                setBrokerCommissionEdited(true);
                setValue('broker_commission_type', v, { shouldDirty: true });
              }}
              options={[
                { value: 'percent', label: t.common.percentUnit },
                { value: 'amount', label: t.common.egpUnit },
              ]}
              disabled={!brokerVal}
            />
            {brokerTypeVal === 'amount' ? (
              <MoneyField
                label={t.deals.brokerCommissionAmountLabel}
                name="broker_commission_egp"
                value={watch('broker_commission_egp') ?? ''}
                onChange={(value) => {
                  setBrokerCommissionEdited(true);
                  setValue('broker_commission_egp', value, { shouldDirty: true });
                }}
                disabled={!brokerVal}
              />
            ) : (
              <Input
                label={t.deals.brokerCommissionPercentLabel}
                dir="ltr"
                type="text"
                inputMode="decimal"
                suffix={t.common.percentUnit}
                value={watch('broker_commission_percent') ?? ''}
                onChange={(event) => {
                  setBrokerCommissionEdited(true);
                  setValue('broker_commission_percent', event.target.value, {
                    shouldDirty: true,
                  });
                }}
                disabled={!brokerVal}
              />
            )}
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.paymentPlanLabel}
          </h3>
          {paymentPlanQuery.data ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
              <p className="text-xs font-semibold text-slate-900">
                {formatMoneyEGP(paymentPlanQuery.data.total_minor)} —{' '}
                {paymentPlanQuery.data.installments_count}
              </p>
              {isEdit && id ? (
                <Link
                  to={`/deals/${id}/payment-plan`}
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  {t.deals.paymentPlanOpen}
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">{t.deals.paymentPlanNone}</p>
              {isEdit && id ? (
                <Link
                  to={`/deals/${id}/payment-plan`}
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  {t.deals.paymentPlanOpen}
                </Link>
              ) : null}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.deals.commissionSection}
          </h3>
          {commissionQuery.data ? (
            <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3">
              <p className="text-xs font-semibold text-slate-900">
                {formatMoneyEGP(commissionQuery.data.expected_minor)}
              </p>
              <p className="text-[11px] text-slate-500">{t.deals.commissionHint}</p>
              <Link
                to="/commissions"
                className="mt-1 inline-block text-[11px] font-medium text-blue-700 hover:underline"
              >
                {t.commissions.sheetEditTitle}
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <SearchableSelect
                  label={t.deals.commissionProject}
                  value={commissionProject}
                  onChange={(value) => {
                    setCommissionProject(value);
                    if (!commissionRateEdited) {
                      const project = (projectsQuery.data ?? []).find((row) => row.id === value);
                      if (project) setCommissionRate(bpToPercent(project.commission_rate_bp));
                    }
                  }}
                  options={[
                    { value: '', label: t.deals.commissionNoProject },
                    ...(projectsQuery.data ?? []).map((project) => ({
                      value: project.id,
                      label: project.name,
                    })),
                  ]}
                />
                <Input
                  label={t.deals.commissionRate}
                  value={commissionRate}
                  inputMode="decimal"
                  suffix="%"
                  onChange={(event) => {
                    setCommissionRate(event.target.value);
                    setCommissionRateEdited(true);
                  }}
                />
                <SearchableSelect
                  label={t.deals.commissionAgent}
                  value={commissionAgent}
                  onChange={(value) => {
                    setCommissionAgent(value);
                  }}
                  options={(teamQuery.data ?? [])
                    .filter((member) => member.status === 'active')
                    .map((member) => ({
                      value: member.user_id,
                      label: personName(member) || t.commissions.agentLabel,
                    }))}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-xs">
                <span className="text-slate-500">{t.commissions.expectedLabel}</span>
                <span className="font-bold text-blue-700 tabular-nums">
                  {formatMoneyEGP(
                    expectedCommissionMinor(
                      parseEgpToMinor(watch('amount_egp') ?? '') ?? 0,
                      percentToBp(commissionRate) ?? 0
                    )
                  )}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{t.deals.commissionAgentHint}</p>
            </>
          )}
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
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.common.saving : t.common.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
