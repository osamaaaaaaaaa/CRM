import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { CITY_OPTIONS, INDUSTRY_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { useActiveTenantQuery, useUpdateTenantMutation } from '../../features/settings/api';
import { ModulesSection } from './ModulesSection';
import { Button } from '../../components/ui/Button';
import { ImageUploader } from '../../components/ui/ImageUploader';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const phoneRegex = /^\+[1-9][0-9]{7,14}$/;

const settingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, ar.validation.companyNameLength)
    .max(120, ar.validation.companyNameLength),
  industry: z.string(),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || phoneRegex.test(v), ar.validation.invalidPhone),
  city: z.string(),
  address: z.string().trim(),
  tax_number: z.string().trim(),
  commercial_register: z.string().trim(),
  logo_path: z.string().nullable(),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

export function SettingsPage({
  tenantId,
  tenantRole,
}: {
  tenantId: string;
  tenantRole: string | null;
}) {
  const { notify } = useToast();
  const tenantQuery = useActiveTenantQuery();
  const updateTenant = useUpdateTenantMutation();

  const [serverError, setServerError] = useState<string | null>(null);
  const canEdit = tenantRole === 'owner' || tenantRole === 'admin';

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: '',
      industry: '',
      phone: '',
      city: '',
      address: '',
      tax_number: '',
      commercial_register: '',
      logo_path: null,
    },
  });

  useEffect(() => {
    if (!tenantQuery.data) return;
    const t = tenantQuery.data;
    reset({
      name: t.name,
      industry: t.industry ?? '',
      phone: t.phone ?? '',
      city: t.city ?? '',
      address: t.address ?? '',
      tax_number: t.tax_number ?? '',
      commercial_register: t.commercial_register ?? '',
      logo_path: t.logo_path,
    });
  }, [tenantQuery.data, reset]);

  if (tenantQuery.isLoading) return <LoadingState />;
  if (tenantQuery.isError) {
    if (isPermissionError(tenantQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(tenantQuery.error)}
        onRetry={() => void tenantQuery.refetch()}
      />
    );
  }
  if (!tenantQuery.data) return <NoPermissionState />;

  async function onSubmit(values: SettingsFormValues) {
    if (!tenantQuery.data || !canEdit) return;
    setServerError(null);
    try {
      await updateTenant.mutateAsync({
        id: tenantQuery.data.id,
        patch: {
          name: values.name.trim(),
          industry: values.industry || null,
          phone: values.phone || null,
          city: values.city || null,
          address: values.address || null,
          tax_number: values.tax_number || null,
          commercial_register: values.commercial_register || null,
          logo_path: values.logo_path,
        },
      });
      notify(ar.settings.savedSuccess);
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.settings.title}</h2>
        <p className="text-xs text-slate-500">{ar.settings.subtitle}</p>
      </div>

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {ar.settings.readOnlyNotice}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.settings.sectionIdentity}
          </h3>
          <ImageUploader
            tenantId={tenantId}
            folder="workspace"
            value={watch('logo_path')}
            onChange={(next) => setValue('logo_path', next)}
            disabled={!canEdit}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={ar.settings.companyNameLabel}
              disabled={!canEdit}
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={ar.settings.industryLabel}
              value={watch('industry')}
              disabled={!canEdit}
              onChange={(v) => setValue('industry', v)}
              options={[{ value: '', label: ar.common.none }, ...INDUSTRY_OPTIONS]}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.settings.sectionTax}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={ar.settings.taxNumberLabel}
              dir="ltr"
              disabled={!canEdit}
              {...register('tax_number')}
            />
            <Input
              label={ar.settings.commercialRegisterLabel}
              dir="ltr"
              disabled={!canEdit}
              {...register('commercial_register')}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {ar.settings.sectionContact}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={ar.settings.phoneLabel}
              type="tel"
              dir="ltr"
              placeholder="+201001234567"
              disabled={!canEdit}
              error={errors.phone?.message}
              {...register('phone')}
            />
            <SearchableSelect
              label={ar.settings.cityLabel}
              value={watch('city')}
              disabled={!canEdit}
              onChange={(v) => setValue('city', v)}
              options={[{ value: '', label: ar.common.none }, ...CITY_OPTIONS]}
            />
          </div>
          <Input label={ar.settings.addressLabel} disabled={!canEdit} {...register('address')} />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        {canEdit ? (
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button type="submit" disabled={isSubmitting}>
              {ar.common.save}
            </Button>
          </div>
        ) : null}
      </form>

      <ModulesSection
        key={`${tenantQuery.data.id}:${tenantQuery.data.business_type}:${tenantQuery.data.enabled_modules.join(',')}`}
        tenant={tenantQuery.data}
        canEdit={canEdit}
      />
    </section>
  );
}
