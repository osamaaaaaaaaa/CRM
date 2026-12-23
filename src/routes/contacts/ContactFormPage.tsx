import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { PhoneField } from '../../components/ui/PhoneField';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { canManageTenant } from '../../features/auth/permissions';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { CITY_OPTIONS, SOURCE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { isPhoneInput, phoneFromInput, toPhoneInput } from '../../lib/phone';
import { useContactQuery } from '../../features/contacts/queries';
import {
  useCreateContactMutation,
  useUpdateContactMutation,
} from '../../features/contacts/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const contactSchema = z.object({
  owner_id: z.string(),
  name: z.string().trim().min(1, t.validation.required).max(160),
  company_id: z.string(),
  job_title: z.string().trim(),
  phone: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  whatsapp: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), t.validation.invalidEmail),
  city: z.string(),
  source: z.string(),
  notes: z.string().trim(),
});

type ContactFormValues = z.infer<typeof contactSchema>;

export function ContactFormPage({ tenantRole }: { tenantRole: string | null }) {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();
  const teamQuery = useTeamQuery();

  const contactQuery = useContactQuery(id);
  const companiesQuery = useCompaniesQuery();
  const createContact = useCreateContactMutation();
  const updateContact = useUpdateContactMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: '',
      company_id: searchParams.get('companyId') ?? '',
      job_title: '',
      phone: '',
      whatsapp: '',
      email: '',
      city: '',
      source: '',
      notes: '',
      owner_id: '',
    },
  });

  useEffect(() => {
    if (!contactQuery.data) return;
    const c = contactQuery.data;
    reset({
      name: c.name,
      company_id: c.company_id ?? '',
      job_title: c.job_title ?? '',
      phone: toPhoneInput(c.phone),
      whatsapp: toPhoneInput(c.whatsapp),
      email: c.email ?? '',
      city: c.city ?? '',
      source: c.source ?? '',
      notes: c.notes ?? '',
      owner_id: c.owner_id ?? '',
    });
  }, [contactQuery.data, reset]);

  if (isEdit) {
    if (contactQuery.isLoading) return <LoadingState />;
    if (contactQuery.isError) {
      if (isPermissionError(contactQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(contactQuery.error)}
          onRetry={() => void contactQuery.refetch()}
        />
      );
    }
    if (!contactQuery.data) return <NoPermissionState />;
  }

  const companyOptions = [
    { value: '', label: t.common.none },
    ...(companiesQuery.data ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];

  async function onSubmit(values: ContactFormValues) {
    setServerError(null);
    const payload = {
      name: values.name.trim(),
      company_id: values.company_id || null,
      job_title: values.job_title || null,
      phone: phoneFromInput(values.phone),
      whatsapp: phoneFromInput(values.whatsapp),
      email: values.email || null,
      city: values.city || null,
      source: values.source || null,
      notes: values.notes || null,
      ...(canManageTenant(tenantRole) ? { owner_id: values.owner_id || null } : {}),
    };

    try {
      if (isEdit && id) {
        await updateContact.mutateAsync({ id, patch: payload });
        notify(t.common.toastSaved);
        navigate(`/contacts/${id}`);
      } else {
        const created = await createContact.mutateAsync(payload);
        notify(t.common.toastCreated);
        navigate(`/contacts/${created.id}`);
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/contacts/${id}` : '/contacts'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.contacts.backToContacts}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.contacts.editPageTitle : t.contacts.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.contacts.sectionIdentity}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label={t.contacts.nameLabel}
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={t.contacts.companyLabel}
              value={watch('company_id')}
              onChange={(v) => setValue('company_id', v)}
              options={companyOptions}
            />
            <Input label={t.contacts.jobTitleLabel} {...register('job_title')} />
            {canManageTenant(tenantRole) ? (
              <SearchableSelect
                label={t.form.ownerLabel}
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
            {t.contacts.sectionChannels}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <PhoneField
              label={t.contacts.phoneLabel}
              name="phone"
              value={watch('phone') ?? ''}
              onChange={(value) => setValue('phone', value, { shouldDirty: true })}
              error={errors.phone?.message}
            />
            <PhoneField
              label={t.contacts.whatsappLabel}
              name="whatsapp"
              value={watch('whatsapp') ?? ''}
              onChange={(value) => setValue('whatsapp', value, { shouldDirty: true })}
              error={errors.whatsapp?.message}
            />
            <Input
              label={t.contacts.emailLabel}
              type="email"
              dir="ltr"
              error={errors.email?.message}
              {...register('email')}
            />
            <SearchableSelect
              label={t.contacts.cityLabel}
              value={watch('city')}
              onChange={(v) => setValue('city', v)}
              options={[{ value: '', label: t.common.none }, ...CITY_OPTIONS]}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.contacts.sectionNotes}
          </h3>
          <SearchableSelect
            label={t.contacts.sourceLabel}
            value={watch('source')}
            onChange={(v) => setValue('source', v)}
            options={[{ value: '', label: t.common.none }, ...SOURCE_OPTIONS]}
          />
          <Textarea label={t.contacts.notesLabel} rows={3} {...register('notes')} />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button
            variant="secondary"
            onClick={() => navigate(isEdit && id ? `/contacts/${id}` : '/contacts')}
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
