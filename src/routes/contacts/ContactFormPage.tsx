import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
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
  name: z.string().trim().min(1, ar.validation.required).max(160),
  company_id: z.string(),
  job_title: z.string().trim(),
  phone: z.string().trim().refine(isPhoneInput, ar.validation.invalidPhone),
  whatsapp: z.string().trim().refine(isPhoneInput, ar.validation.invalidPhone),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), ar.validation.invalidEmail),
  city: z.string(),
  source: z.string(),
  notes: z.string().trim(),
});

type ContactFormValues = z.infer<typeof contactSchema>;

export function ContactFormPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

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
    { value: '', label: ar.common.none },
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
    };

    try {
      if (isEdit && id) {
        await updateContact.mutateAsync({ id, patch: payload });
        notify(ar.common.toastSaved);
        navigate(`/contacts/${id}`);
      } else {
        const created = await createContact.mutateAsync(payload);
        notify(ar.common.toastCreated);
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
          <span>{ar.contacts.backToContacts}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? ar.contacts.editPageTitle : ar.contacts.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.contacts.sectionIdentity}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label={ar.contacts.nameLabel}
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={ar.contacts.companyLabel}
              value={watch('company_id')}
              onChange={(v) => setValue('company_id', v)}
              options={companyOptions}
            />
            <Input label={ar.contacts.jobTitleLabel} {...register('job_title')} />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.contacts.sectionChannels}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={ar.contacts.phoneLabel}
              type="tel"
              dir="ltr"
              placeholder="01012345678"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Input
              label={ar.contacts.whatsappLabel}
              type="tel"
              dir="ltr"
              placeholder="01012345678"
              error={errors.whatsapp?.message}
              {...register('whatsapp')}
            />
            <Input
              label={ar.contacts.emailLabel}
              type="email"
              dir="ltr"
              error={errors.email?.message}
              {...register('email')}
            />
            <SearchableSelect
              label={ar.contacts.cityLabel}
              value={watch('city')}
              onChange={(v) => setValue('city', v)}
              options={[{ value: '', label: ar.common.none }, ...CITY_OPTIONS]}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.contacts.sectionNotes}
          </h3>
          <SearchableSelect
            label={ar.contacts.sourceLabel}
            value={watch('source')}
            onChange={(v) => setValue('source', v)}
            options={[{ value: '', label: ar.common.none }, ...SOURCE_OPTIONS]}
          />
          <Textarea label={ar.contacts.notesLabel} rows={3} {...register('notes')} />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button
            variant="secondary"
            onClick={() => navigate(isEdit && id ? `/contacts/${id}` : '/contacts')}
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
