import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { PhoneField } from '../../components/ui/PhoneField';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { canManageTenant } from '../../features/auth/permissions';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { CITY_OPTIONS, INDUSTRY_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { isPhoneInput, phoneFromInput, toPhoneInput } from '../../lib/phone';
import { useCompanyQuery } from '../../features/companies/queries';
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
import {
  useCreateCompanyMutation,
  useUpdateCompanyMutation,
} from '../../features/companies/mutations';
import { Button } from '../../components/ui/Button';
import { ImageUploader } from '../../components/ui/ImageUploader';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const companySchema = z.object({
  owner_id: z.string(),
  name: z.string().trim().min(1, t.validation.required).max(160),
  industry: z.string(),
  phone: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  website: z.string().trim(),
  city: z.string(),
  address: z.string().trim(),
  tax_number: z.string().trim(),
  commercial_register: z.string().trim(),
  annual_revenue_egp: z.string().trim(),
  employees_count: z.string().trim(),
  logo_path: z.string().nullable(),
  notes: z.string().trim(),
});

type CompanyFormValues = z.infer<typeof companySchema>;

export function CompanyFormPage({
  tenantId,
  tenantRole,
}: {
  tenantId: string;
  tenantRole: string | null;
}) {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();
  const teamQuery = useTeamQuery();

  const companyQuery = useCompanyQuery(id);
  const createCompany = useCreateCompanyMutation();
  const updateCompany = useUpdateCompanyMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const customFieldsQuery = useCustomFieldsQuery();
  const customValuesQuery = useCustomFieldValuesQuery('company', id ? [id] : []);
  const setCustomValuesRemote = useSetCustomFieldValuesMutation();
  const [customValues, setCustomValues] = useState<CustomFieldValueMap>({});
  const [customErrors, setCustomErrors] = useState<CustomValueErrors>({});

  const customFields = useMemo(
    () => fieldsForEntity(customFieldsQuery.data ?? [], 'company'),
    [customFieldsQuery.data]
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: '',
      industry: '',
      phone: '',
      website: '',
      city: '',
      address: '',
      tax_number: '',
      commercial_register: '',
      annual_revenue_egp: '',
      employees_count: '',
      logo_path: null,
      owner_id: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!companyQuery.data) return;
    const c = companyQuery.data;
    reset({
      name: c.name,
      industry: c.industry ?? '',
      phone: toPhoneInput(c.phone),
      website: c.website ?? '',
      city: c.city ?? '',
      address: c.address ?? '',
      tax_number: c.tax_number ?? '',
      commercial_register: c.commercial_register ?? '',
      annual_revenue_egp: minorToEgpInput(c.annual_revenue_minor),
      employees_count: c.employees_count ? String(c.employees_count) : '',
      logo_path: c.logo_path,
      owner_id: c.owner_id ?? '',
      notes: c.notes ?? '',
    });
  }, [companyQuery.data, reset]);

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

  if (isEdit) {
    if (companyQuery.isLoading) return <LoadingState />;
    if (companyQuery.isError) {
      if (isPermissionError(companyQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(companyQuery.error)}
          onRetry={() => void companyQuery.refetch()}
        />
      );
    }
    if (!companyQuery.data) return <NoPermissionState />;
  }

  async function onSubmit(values: CompanyFormValues) {
    setServerError(null);

    const nextCustomErrors = validateCustomValues(customFields, customValues);
    setCustomErrors(nextCustomErrors);
    if (Object.keys(nextCustomErrors).length > 0) return;
    const emp = values.employees_count ? Number(values.employees_count) : null;
    const payload = {
      name: values.name.trim(),
      industry: values.industry || null,
      phone: phoneFromInput(values.phone),
      website: values.website || null,
      city: values.city || null,
      address: values.address || null,
      tax_number: values.tax_number || null,
      commercial_register: values.commercial_register || null,
      annual_revenue_minor: parseEgpToMinor(values.annual_revenue_egp),
      employees_count: emp && emp >= 1 ? Math.round(emp) : null,
      logo_path: values.logo_path,
      notes: values.notes || null,
      ...(canManageTenant(tenantRole) ? { owner_id: values.owner_id || null } : {}),
    };

    try {
      if (isEdit && id) {
        await updateCompany.mutateAsync({ id, patch: payload });
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'company',
            recordId: id,
            values: customValues,
          });
        }
        notify(t.common.toastSaved);
        navigate(`/companies/${id}`);
      } else {
        const created = await createCompany.mutateAsync(payload);
        if (customFields.length > 0) {
          await setCustomValuesRemote.mutateAsync({
            entity: 'company',
            recordId: created.id,
            values: customValues,
          });
        }
        notify(t.common.toastCreated);
        navigate(`/companies/${created.id}`);
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/companies/${id}` : '/companies'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.companies.backToCompanies}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.companies.editPageTitle : t.companies.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.companies.sectionProfile}
          </h3>
          <ImageUploader
            tenantId={tenantId}
            folder="companies"
            value={watch('logo_path')}
            onChange={(next) => setValue('logo_path', next)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t.companies.nameLabel}
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={t.companies.industryLabel}
              value={watch('industry')}
              onChange={(v) => setValue('industry', v)}
              options={[{ value: '', label: t.common.none }, ...INDUSTRY_OPTIONS]}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.companies.sectionLegal}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label={t.companies.taxNumberLabel} dir="ltr" {...register('tax_number')} />
            <Input
              label={t.companies.commercialRegisterLabel}
              dir="ltr"
              {...register('commercial_register')}
            />
            <Input
              label={t.companies.annualRevenueLabel}
              type="number"
              dir="ltr"
              min="0"
              suffix={t.common.egpUnit}
              {...register('annual_revenue_egp')}
            />
            <Input
              label={t.companies.employeesCountLabel}
              type="number"
              dir="ltr"
              min="1"
              suffix={t.common.employeesUnit}
              {...register('employees_count')}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.companies.sectionLocation}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <PhoneField
              label={t.companies.phoneLabel}
              name="phone"
              value={watch('phone') ?? ''}
              onChange={(value) => setValue('phone', value, { shouldDirty: true })}
              error={errors.phone?.message}
            />
            <Input
              label={t.companies.websiteLabel}
              dir="ltr"
              placeholder="https://"
              {...register('website')}
            />
            <SearchableSelect
              label={t.companies.cityLabel}
              value={watch('city')}
              onChange={(v) => setValue('city', v)}
              options={[{ value: '', label: t.common.none }, ...CITY_OPTIONS]}
            />
          </div>
          <Input label={t.companies.addressLabel} {...register('address')} />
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
          <Textarea label={t.companies.notesLabel} rows={3} {...register('notes')} />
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
            onClick={() => navigate(isEdit && id ? `/companies/${id}` : '/companies')}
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
