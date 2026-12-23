import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { PhoneField } from '../../components/ui/PhoneField';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { CITY_OPTIONS, INDUSTRY_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { isPhoneInput, phoneFromInput, toPhoneInput } from '../../lib/phone';
import { useActiveTenantQuery, useUpdateTenantMutation } from '../../features/settings/api';
import { canManageTenant } from '../../features/auth/permissions';
import { ModulesSection } from './ModulesSection';
import { Button } from '../../components/ui/Button';
import { ImageUploader } from '../../components/ui/ImageUploader';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const settingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, t.validation.companyNameLength)
    .max(120, t.validation.companyNameLength),
  industry: z.string(),
  phone: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  city: z.string(),
  address: z.string().trim(),
  tax_number: z.string().trim(),
  vat_rate_percent: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === '' ||
        (/^\d{1,3}([.,]\d{1,2})?$/.test(value) && Number(value.replace(',', '.')) <= 100),
      {
        message: t.settings.vatRateError,
      }
    ),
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
  const canEdit = canManageTenant(tenantRole);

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
      vat_rate_percent: '',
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
      phone: toPhoneInput(t.phone),
      city: t.city ?? '',
      address: t.address ?? '',
      tax_number: t.tax_number ?? '',
      vat_rate_percent: String((t.vat_rate_bp ?? 1400) / 100),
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
  // Company settings are the owner's and the admin's, the same answer the database gives
  // when the write arrives. A viewer gets the refusal the activity log shows, not a form
  // that would only be turned down at save.
  if (!canManageTenant(tenantRole)) return <NoPermissionState />;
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
          phone: phoneFromInput(values.phone),
          city: values.city || null,
          address: values.address || null,
          tax_number: values.tax_number || null,
          vat_rate_bp: Math.round(
            Number((values.vat_rate_percent || '14').replace(',', '.')) * 100
          ),
          commercial_register: values.commercial_register || null,
          logo_path: values.logo_path,
        },
      });
      notify(t.settings.savedSuccess);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-3xl mx-auto space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t.settings.title}</h2>
        <p className="text-xs text-slate-500">{t.settings.subtitle}</p>
      </div>

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {t.settings.readOnlyNotice}
        </div>
      ) : null}
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.settings.sectionIdentity}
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
              label={t.settings.companyNameLabel}
              disabled={!canEdit}
              error={errors.name?.message}
              {...register('name')}
            />
            <SearchableSelect
              label={t.settings.industryLabel}
              value={watch('industry')}
              disabled={!canEdit}
              onChange={(v) => setValue('industry', v)}
              options={[{ value: '', label: t.common.none }, ...INDUSTRY_OPTIONS]}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.settings.sectionTax}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t.settings.taxNumberLabel}
              dir="ltr"
              disabled={!canEdit}
              {...register('tax_number')}
            />
            <Input
              label={t.settings.commercialRegisterLabel}
              dir="ltr"
              disabled={!canEdit}
              {...register('commercial_register')}
            />
            <Input
              label={t.settings.vatRateLabel}
              inputMode="decimal"
              suffix={t.settings.vatRateSuffix}
              error={errors.vat_rate_percent?.message}
              disabled={!canEdit}
              {...register('vat_rate_percent')}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.settings.sectionContact}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <PhoneField
              label={t.settings.phoneLabel}
              name="phone"
              value={watch('phone') ?? ''}
              onChange={(value) => setValue('phone', value, { shouldDirty: true })}
              disabled={!canEdit}
              error={errors.phone?.message}
            />
            <SearchableSelect
              label={t.settings.cityLabel}
              value={watch('city')}
              disabled={!canEdit}
              onChange={(v) => setValue('city', v)}
              options={[{ value: '', label: t.common.none }, ...CITY_OPTIONS]}
            />
          </div>
          <Input label={t.settings.addressLabel} disabled={!canEdit} {...register('address')} />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        {canEdit ? (
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-slate-400">{t.settings.saveScopeHint}</p>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t.common.saving : t.settings.saveCompanyButton}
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
