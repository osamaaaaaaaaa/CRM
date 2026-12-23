import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import {
  CITY_OPTIONS,
  LEAD_STATUS_OPTIONS,
  PRIORITY_OPTIONS,
  SOURCE_OPTIONS,
  UNIT_TYPE_OPTIONS,
} from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { isPhoneInput, phoneFromInput, toPhoneInput } from '../../lib/phone';
import { useLeadQuery } from '../../features/leads/queries';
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
import { useCreateLeadMutation, useUpdateLeadMutation } from '../../features/leads/mutations';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import type { LeadFormPatch } from '../../features/ai/extract';
import { AiConversationImport } from '../../components/ai/AiConversationImport';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';
import { DayField, TimeField } from '../../components/ui/DateField';
import { MoneyField } from '../../components/ui/MoneyField';
import { PhoneField } from '../../components/ui/PhoneField';
import { canManageTenant, canWriteLeads } from '../../features/auth/permissions';
import { DuplicateLeadNotice } from '../../components/leads/DuplicateLeadNotice';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import {
  useMatchCriteriaQuery,
  useSaveMatchCriteriaMutation,
} from '../../features/matching/queries';
import { saveMatchCriteria } from '../../features/matching/api';

/** A list plus the record's own value, so a value that came from an import still reads as itself. */
function withCurrent(options: readonly SelectOption[], value: string): SelectOption[] {
  if (!value || options.some((option) => option.value === value)) return [...options];
  return [{ value, label: value }, ...options];
}

const leadFormSchema = z.object({
  name: z.string().trim().min(1, t.validation.required).max(160),
  company_name: z.string().trim(),
  job_title: z.string().trim(),
  phone: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  whatsapp: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), t.validation.invalidEmail),
  city: z.string(),
  source: z.string(),
  status: z.string(),
  priority: z.string(),
  amount_egp: z
    .string()
    .trim()
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0), {
      message: t.validation.invalidAmount,
    }),
  next_follow_up_date: z.string(),
  next_follow_up_time: z.string(),
  owner_id: z.string(),
  match_district: z.string(),
  match_unit_type: z.string(),
  budget_from_egp: z.string(),
  budget_to_egp: z.string(),
  lost_reason: z.string().trim(),
  notes: z.string().trim(),
});

type LeadFormValues = z.infer<typeof leadFormSchema>;

export function LeadFormPage({ tenantRole }: { tenantRole: string | null }) {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();
  // The marketing desk enters a lead; the number it might be worth is the rep's call.
  const canSetLeadValue = tenantRole !== 'marketing';

  const leadQuery = useLeadQuery(id);
  const createMutation = useCreateLeadMutation();
  const { run: runAutomations } = useAutomationRunner();
  const updateMutation = useUpdateLeadMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const teamQuery = useTeamQuery();
  const criteriaQuery = useMatchCriteriaQuery('lead', id ?? '');
  const saveCriteria = useSaveMatchCriteriaMutation('lead', id ?? '');

  const customFieldsQuery = useCustomFieldsQuery();
  const customValuesQuery = useCustomFieldValuesQuery('lead', id ? [id] : []);
  const setCustomValuesRemote = useSetCustomFieldValuesMutation();
  const [customValues, setCustomValues] = useState<CustomFieldValueMap>({});
  const [customErrors, setCustomErrors] = useState<CustomValueErrors>({});

  const customFields = useMemo(
    () => fieldsForEntity(customFieldsQuery.data ?? [], 'lead'),
    [customFieldsQuery.data]
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      name: '',
      company_name: '',
      job_title: '',
      phone: '',
      whatsapp: '',
      email: '',
      city: '',
      source: 'whatsapp',
      status: 'new',
      priority: 'medium',
      amount_egp: '',
      next_follow_up_date: '',
      next_follow_up_time: '',
      owner_id: '',
      match_district: '',
      match_unit_type: '',
      budget_from_egp: '',
      budget_to_egp: '',
      lost_reason: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!leadQuery.data) return;
    const l = leadQuery.data;
    reset({
      name: l.name,
      company_name: l.company_name ?? '',
      job_title: l.job_title ?? '',
      phone: toPhoneInput(l.phone),
      whatsapp: toPhoneInput(l.whatsapp),
      email: l.email ?? '',
      city: l.city ?? '',
      source: l.source ?? '',
      status: l.status,
      priority: l.priority,
      amount_egp: minorToEgpInput(l.amount_minor),
      next_follow_up_date: l.next_follow_up_at ? l.next_follow_up_at.slice(0, 10) : '',
      next_follow_up_time: l.next_follow_up_at ? l.next_follow_up_at.slice(11, 16) : '',
      owner_id: l.owner_id ?? '',
      lost_reason: l.lost_reason ?? '',
      notes: l.notes ?? '',
    });
  }, [leadQuery.data, reset]);

  useEffect(() => {
    const criteria = criteriaQuery.data;
    if (!criteria) return;
    reset((previous) => ({
      ...previous,
      match_district: criteria.district ?? '',
      match_unit_type: criteria.unit_type ?? '',
      budget_from_egp: minorToEgpInput(criteria.budget_from_minor),
      budget_to_egp: minorToEgpInput(criteria.budget_to_minor),
    }));
  }, [criteriaQuery.data, reset]);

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

  if (!canWriteLeads(tenantRole)) return <NoPermissionState />;

  if (isEdit) {
    if (leadQuery.isLoading) return <LoadingState />;
    if (leadQuery.isError) {
      if (isPermissionError(leadQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(leadQuery.error)}
          onRetry={() => void leadQuery.refetch()}
        />
      );
    }
    if (!leadQuery.data) return <NoPermissionState />;
  }

  function applyExtraction(patch: LeadFormPatch) {
    for (const key of Object.keys(patch) as Array<keyof LeadFormPatch>) {
      const value = patch[key];
      if (value === undefined) continue;
      setValue(key, value, { shouldDirty: true, shouldValidate: false });
    }
  }

  const cityVal = watch('city');
  const sourceVal = watch('source');
  const statusVal = watch('status');
  const priorityVal = watch('priority');
  const notesVal = watch('notes');

  async function onSubmit(values: LeadFormValues) {
    setServerError(null);

    const nextCustomErrors = validateCustomValues(customFields, customValues);
    setCustomErrors(nextCustomErrors);
    if (Object.keys(nextCustomErrors).length > 0) return;
    const payload = {
      name: values.name.trim(),
      company_name: values.company_name || null,
      job_title: values.job_title || null,
      phone: phoneFromInput(values.phone),
      whatsapp: phoneFromInput(values.whatsapp),
      email: values.email || null,
      city: values.city || null,
      source: values.source || null,
      status: values.status || 'new',
      priority: values.priority || 'medium',
      amount_minor: parseEgpToMinor(values.amount_egp),
      // The hour is the person's now, not a fixed 10:00. A day without an hour still saves at
      // 10:00 Cairo, which is what every existing follow-up already means.
      next_follow_up_at: values.next_follow_up_date
        ? new Date(
            `${values.next_follow_up_date}T${values.next_follow_up_time || '10:00'}:00+02:00`
          ).toISOString()
        : null,
      lost_reason: values.status === 'lost' ? values.lost_reason || null : null,
      notes: values.notes || null,
      // Only a manager may hand a record over; for everyone else the column is left out of the
      // patch entirely, so editing a lead cannot silently clear its owner.
      ...(canManageTenant(tenantRole) ? { owner_id: values.owner_id || null } : {}),
    };

    const criteriaInput = {
      projectId: null,
      district: values.match_district || null,
      unitType: values.match_unit_type || null,
      budgetFromMinor: parseEgpToMinor(values.budget_from_egp),
      budgetToMinor: parseEgpToMinor(values.budget_to_egp),
      rooms: null,
      note: null,
    };
    const hasCriteria =
      criteriaInput.district !== null ||
      criteriaInput.unitType !== null ||
      criteriaInput.budgetFromMinor !== null ||
      criteriaInput.budgetToMinor !== null;

    try {
      if (isEdit && id) {
        await updateMutation.mutateAsync({ id, patch: payload });
        if (hasCriteria) {
          await saveCriteria.mutateAsync(criteriaInput);
        }
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'lead',
            recordId: id,
            values: customValues,
          });
        }
        notify(t.common.toastSaved);
        navigate(`/leads/${id}`);
      } else {
        const created = await createMutation.mutateAsync(payload);
        if (hasCriteria) {
          await saveMatchCriteria('lead', created.id, criteriaInput);
        }
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'lead',
            recordId: created.id,
            values: customValues,
          });
        }
        notify(t.common.toastCreated);
        // A new lead is the event a lead rule waits for.
        void runAutomations();
        navigate('/leads');
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/leads/${id}` : '/leads'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.leads.backToList}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.leads.editPageTitle : t.leads.newPageTitle}
        </h2>
      </div>

      <AiConversationImport currentNotes={notesVal} onApply={applyExtraction} />

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.leads.sectionBasic}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label={t.leads.nameLabel}
              required
              error={errors.name?.message}
              {...register('name')}
            />
            <Input label={t.leads.companyNameLabel} {...register('company_name')} />
            <Input label={t.leads.jobTitleLabel} {...register('job_title')} />
            {canManageTenant(tenantRole) ? (
              <SearchableSelect
                label={t.leads.ownerLabel}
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
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.leads.sectionContact}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <PhoneField
              label={t.leads.phoneLabel}
              name="phone"
              value={watch('phone') ?? ''}
              onChange={(value) => setValue('phone', value, { shouldDirty: true })}
              error={errors.phone?.message}
            />
            <PhoneField
              label={t.leads.whatsappLabel}
              name="whatsapp"
              value={watch('whatsapp') ?? ''}
              onChange={(value) => setValue('whatsapp', value, { shouldDirty: true })}
              error={errors.whatsapp?.message}
            />
            <Input
              label={t.leads.emailLabel}
              type="email"
              dir="ltr"
              error={errors.email?.message}
              {...register('email')}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <DuplicateLeadNotice
                phone={watch('phone') ?? ''}
                email={watch('email') ?? ''}
                leadId={id}
                canManage={canManageTenant(tenantRole)}
              />
            </div>
            <SearchableSelect
              label={t.leads.cityLabel}
              value={cityVal}
              onChange={(v) => setValue('city', v)}
              options={withCurrent([{ value: '', label: t.common.none }, ...CITY_OPTIONS], cityVal)}
            />
            <SearchableSelect
              label={t.leads.sourceLabel}
              value={sourceVal}
              onChange={(v) => setValue('source', v)}
              options={withCurrent(
                [{ value: '', label: t.common.none }, ...SOURCE_OPTIONS],
                sourceVal
              )}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.leads.sectionQualification}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SearchableSelect
              label={t.leads.statusLabel}
              value={statusVal}
              onChange={(v) => setValue('status', v)}
              options={LEAD_STATUS_OPTIONS}
              required
            />
            <SearchableSelect
              label={t.leads.priorityLabel}
              value={priorityVal}
              onChange={(v) => setValue('priority', v)}
              options={PRIORITY_OPTIONS}
              required
            />
            {/* The expected value of a lead is a pricing decision, and the marketing desk does
                not make it: the database refuses the change, so the field is not drawn for him
                rather than offered and then rejected. The value still travels in the form
                untouched, so editing a lead cannot wipe an amount somebody else set. */}
            {canSetLeadValue ? (
              <MoneyField
                label={t.leads.expectedAmountLabel}
                name="amount_egp"
                value={watch('amount_egp') ?? ''}
                onChange={(value) => setValue('amount_egp', value, { shouldDirty: true })}
                error={errors.amount_egp?.message}
              />
            ) : null}
            <DayField
              label={t.leads.nextFollowUpLabel}
              name="next_follow_up_date"
              value={watch('next_follow_up_date') ?? ''}
              onChange={(day) => setValue('next_follow_up_date', day, { shouldDirty: true })}
            />
            <TimeField
              label={t.leads.followUpTimeLabel}
              name="next_follow_up_time"
              value={watch('next_follow_up_time') ?? ''}
              onChange={(time) => setValue('next_follow_up_time', time, { shouldDirty: true })}
            />
          </div>

          {statusVal === 'lost' ? (
            <Input
              label={t.leads.lostReasonLabel}
              required
              error={errors.lost_reason?.message}
              {...register('lost_reason')}
            />
          ) : null}

          <div className="space-y-4">
            <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
              {t.form.criteriaSection}
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SearchableSelect
                label={t.leads.cityLabel}
                value={watch('match_district') ?? ''}
                onChange={(value) => setValue('match_district', value, { shouldDirty: true })}
                options={withCurrent(
                  [{ value: '', label: t.common.none }, ...CITY_OPTIONS],
                  watch('match_district') ?? ''
                )}
              />
              <SearchableSelect
                label={t.units.typeLabel}
                value={watch('match_unit_type') ?? ''}
                onChange={(value) => setValue('match_unit_type', value, { shouldDirty: true })}
                options={withCurrent(
                  [{ value: '', label: t.common.none }, ...UNIT_TYPE_OPTIONS],
                  watch('match_unit_type') ?? ''
                )}
              />
              <MoneyField
                label={t.leads.budgetFromLabel}
                name="budget_from_egp"
                value={watch('budget_from_egp') ?? ''}
                onChange={(value) => setValue('budget_from_egp', value, { shouldDirty: true })}
              />
              <MoneyField
                label={t.leads.budgetToLabel}
                name="budget_to_egp"
                value={watch('budget_to_egp') ?? ''}
                onChange={(value) => setValue('budget_to_egp', value, { shouldDirty: true })}
              />
            </div>
          </div>

          <Textarea label={t.leads.notesLabel} rows={3} {...register('notes')} />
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
            onClick={() => navigate(isEdit && id ? `/leads/${id}` : '/leads')}
          >
            {t.leads.cancelButton}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.common.saving : t.leads.saveButton}
          </Button>
        </div>
      </form>
    </section>
  );
}
