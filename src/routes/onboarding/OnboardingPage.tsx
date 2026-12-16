import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { BUSINESS_TYPE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { createTenant } from '../../features/auth/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const onboardingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, ar.validation.companyNameLength)
    .max(120, ar.validation.companyNameLength),
  businessType: z.string().min(1, ar.validation.businessTypeRequired),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

export function OnboardingPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { name: '', businessType: '' },
  });

  async function onSubmit(values: OnboardingFormValues) {
    setServerError(null);
    try {
      await createTenant(values.name, values.businessType);
      navigate('/overview', { replace: true });
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <main className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4">
      <div className="animate-page-enter w-full max-w-md space-y-6">
        <div className="flex items-center gap-3.5">
          <img src="/logo.png" alt={ar.app.title} className="h-10 w-10 rounded-xl shadow-xs" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">{ar.onboarding.title}</h1>
            <p className="text-xs text-slate-500">{ar.onboarding.subtitle}</p>
          </div>
        </div>

        <div className="crm-card rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-blue-600 border-b border-slate-100 pb-3 text-start">
            {ar.onboarding.sectionTitle}
          </h2>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label={ar.onboarding.companyNameLabel}
              type="text"
              error={errors.name?.message}
              {...register('name')}
            />

            <div className="space-y-1.5">
              <SearchableSelect
                label={ar.modules.businessTypeLabel}
                value={watch('businessType')}
                onChange={(next) => setValue('businessType', next, { shouldValidate: true })}
                options={BUSINESS_TYPE_OPTIONS}
                placeholder={ar.modules.businessTypePlaceholder}
                error={errors.businessType?.message}
              />
              <p className="text-[11px] leading-relaxed text-slate-500">
                {ar.onboarding.businessTypeHint}
              </p>
            </div>

            {serverError ? <p className="text-xs text-rose-600 text-start">{serverError}</p> : null}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {ar.onboarding.createButton}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
