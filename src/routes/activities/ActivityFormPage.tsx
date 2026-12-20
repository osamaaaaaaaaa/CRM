import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { MomentField } from '../../components/ui/DateField';
import { canWriteBusiness } from '../../features/auth/permissions';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { ACTIVITY_KIND_OPTIONS, PRIORITY_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { useActivityQuery } from '../../features/activities/queries';
import {
  useCreateActivityMutation,
  useUpdateActivityMutation,
} from '../../features/activities/mutations';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const activitySchema = z.object({
  kind: z.string(),
  subject: z.string().trim().min(1, ar.validation.required).max(200),
  description: z.string().trim(),
  due_datetime: z.string(),
  priority: z.string(),
  is_completed: z.boolean(),
  lead_id: z.string(),
  deal_id: z.string(),
  contact_id: z.string(),
  company_id: z.string(),
});

type ActivityFormValues = z.infer<typeof activitySchema>;

export function ActivityFormPage({ tenantRole }: { tenantRole: string | null }) {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const activityQuery = useActivityQuery(id);
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();

  const createActivity = useCreateActivityMutation();
  const updateActivity = useUpdateActivityMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      kind: 'call',
      subject: '',
      description: '',
      due_datetime: '',
      priority: 'medium',
      is_completed: false,
      lead_id: searchParams.get('leadId') ?? '',
      deal_id: searchParams.get('dealId') ?? '',
      contact_id: searchParams.get('contactId') ?? '',
      company_id: searchParams.get('companyId') ?? '',
    },
  });

  useEffect(() => {
    if (!activityQuery.data) return;
    const a = activityQuery.data;
    reset({
      kind: a.kind,
      subject: a.subject,
      description: a.description ?? '',
      due_datetime: a.due_at ?? '',
      priority: a.priority,
      is_completed: Boolean(a.completed_at),
      lead_id: a.lead_id ?? '',
      deal_id: a.deal_id ?? '',
      contact_id: a.contact_id ?? '',
      company_id: a.company_id ?? '',
    });
  }, [activityQuery.data, reset]);

  if (!canWriteBusiness(tenantRole)) return <NoPermissionState />;

  if (isEdit) {
    if (activityQuery.isLoading) return <LoadingState />;
    if (activityQuery.isError) {
      if (isPermissionError(activityQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(activityQuery.error)}
          onRetry={() => void activityQuery.refetch()}
        />
      );
    }
    if (!activityQuery.data) return <NoPermissionState />;
  }

  const dueAtIso = watch('due_datetime');

  const leadOptions = [
    { value: '', label: ar.common.none },
    ...(leadsQuery.data ?? []).map((l) => ({ value: l.id, label: l.name })),
  ];
  const dealOptions = [
    { value: '', label: ar.common.none },
    ...(dealsQuery.data ?? []).map((d) => ({ value: d.id, label: d.title })),
  ];
  const contactOptions = [
    { value: '', label: ar.common.none },
    ...(contactsQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  const companyOptions = [
    { value: '', label: ar.common.none },
    ...(companiesQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];

  async function onSubmit(values: ActivityFormValues) {
    setServerError(null);
    const payload = {
      kind: values.kind || 'task',
      subject: values.subject.trim(),
      description: values.description || null,
      due_at: values.due_datetime || null,
      priority: values.priority || 'medium',
      completed_at: values.is_completed ? new Date().toISOString() : null,
      lead_id: values.lead_id || null,
      deal_id: values.deal_id || null,
      contact_id: values.contact_id || null,
      company_id: values.company_id || null,
    };

    try {
      if (isEdit && id) {
        await updateActivity.mutateAsync({ id, patch: payload });
        notify(ar.common.toastSaved);
      } else {
        await createActivity.mutateAsync(payload);
        notify(ar.common.toastCreated);
      }
      navigate(-1);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/activities"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.activities.backToActivities}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? ar.activities.editPageTitle : ar.activities.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.activities.sectionDetails}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SearchableSelect
              label={ar.activities.kindLabel}
              value={watch('kind')}
              onChange={(v) => setValue('kind', v)}
              options={ACTIVITY_KIND_OPTIONS}
            />
            <div className="sm:col-span-2">
              <Input
                label={ar.activities.subjectLabel}
                error={errors.subject?.message}
                {...register('subject')}
              />
            </div>
          </div>
          <Textarea label={ar.activities.descriptionLabel} rows={3} {...register('description')} />
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.activities.sectionSchedule}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <MomentField
              label={ar.activities.dueAtLabel}
              value={dueAtIso}
              onChange={(iso) => setValue('due_datetime', iso, { shouldDirty: true })}
            />
            <SearchableSelect
              label={ar.activities.priorityLabel}
              value={watch('priority')}
              onChange={(v) => setValue('priority', v)}
              options={PRIORITY_OPTIONS}
            />
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              {...register('is_completed')}
              className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white checked:border-emerald-600 checked:bg-emerald-600"
            />
            <span>{ar.activities.markCompletedLabel}</span>
          </label>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.activities.sectionLinks}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableSelect
              label={ar.activities.dealLabel}
              value={watch('deal_id')}
              onChange={(v) => setValue('deal_id', v)}
              options={dealOptions}
            />
            <SearchableSelect
              label={ar.activities.leadLabel}
              value={watch('lead_id')}
              onChange={(v) => setValue('lead_id', v)}
              options={leadOptions}
            />
            <SearchableSelect
              label={ar.activities.contactLabel}
              value={watch('contact_id')}
              onChange={(v) => setValue('contact_id', v)}
              options={contactOptions}
            />
            <SearchableSelect
              label={ar.activities.companyLabel}
              value={watch('company_id')}
              onChange={(v) => setValue('company_id', v)}
              options={companyOptions}
            />
          </div>
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => navigate('/activities')}>
            {ar.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {ar.common.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
