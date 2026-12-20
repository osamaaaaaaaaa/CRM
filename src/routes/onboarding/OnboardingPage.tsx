import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP } from '../../lib/format';
import { mapErrorToArabic } from '../../lib/errors';
import { BUSINESS_TYPE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { createTenant } from '../../features/auth/api';
import { usePlansQuery } from '../../features/subscription/queries';
import { planName, planTagline } from '../../features/subscription/labels';
import { isPlanCode } from '../../features/subscription/types';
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
  planCode: z.string().refine((value) => isPlanCode(value), ar.onboarding.planRequired),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

export function OnboardingPage() {
  const navigate = useNavigate();
  const plansQuery = usePlansQuery();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { name: '', businessType: '', planCode: 'growth' },
  });

  const plans = (plansQuery.data ?? []).filter((plan) => plan.is_active);
  const selectedPlan = plans.find((plan) => plan.code === watch('planCode')) ?? null;

  async function onSubmit(values: OnboardingFormValues) {
    setServerError(null);
    try {
      await createTenant(values.name, values.businessType, values.planCode);
      navigate('/overview', { replace: true });
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <main className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4">
      <div className="animate-page-enter w-full max-w-3xl space-y-6">
        <div className="flex items-center gap-3.5">
          <img src="/logo.png" alt={ar.app.title} className="h-10 w-10 rounded-xl shadow-xs" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">{ar.onboarding.title}</h1>
            <p className="text-xs text-slate-500">{ar.onboarding.subtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="crm-card rounded-xl p-6 space-y-5">
            <h2 className="text-sm font-semibold text-blue-600 border-b border-slate-100 pb-3 text-start">
              {ar.onboarding.sectionTitle}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            </div>
          </div>

          <div className="crm-card rounded-xl p-6 space-y-4">
            <div className="space-y-1 border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-blue-600 text-start">
                {ar.onboarding.plansTitle}
              </h2>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {fillTemplate(ar.onboarding.plansHint, { days: selectedPlan?.trial_days ?? 14 })}
              </p>
            </div>

            {plansQuery.isLoading ? (
              <p className="text-xs text-slate-400">{ar.app.loading}</p>
            ) : plansQuery.isError ? (
              <p className="text-xs font-medium text-rose-600">
                {mapErrorToArabic(plansQuery.error)}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {plans.map((plan) => {
                  const selected = watch('planCode') === plan.code;
                  return (
                    <button
                      key={plan.code}
                      type="button"
                      onClick={() => {
                        if (isPlanCode(plan.code)) {
                          setValue('planCode', plan.code, { shouldValidate: true });
                        }
                      }}
                      className={`rounded-xl border p-4 text-start transition-all duration-200 ${
                        selected
                          ? 'border-blue-300 bg-blue-50/60 ring-2 ring-blue-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">{planName(plan.code)}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        {planTagline(plan.code)}
                      </p>
                      <p className="mt-2 text-sm font-bold tabular-nums text-slate-900">
                        {formatMoneyEGP(plan.price_month_minor)}
                        <span className="ms-1 text-[11px] font-medium text-slate-500">
                          / {ar.subscription.perMonth}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {plan.max_users === null
                          ? ar.plans.usersUnlimited
                          : fillTemplate(ar.plans.usersLimit, { count: plan.max_users })}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {errors.planCode?.message ? (
              <p className="text-xs text-rose-600 text-start">{errors.planCode.message}</p>
            ) : null}
          </div>

          {serverError ? (
            <p className="text-xs font-medium text-rose-600 text-start">{serverError}</p>
          ) : null}

          <Button type="submit" className="w-full" disabled={isSubmitting || plans.length === 0}>
            {ar.onboarding.createButton}
          </Button>
        </form>
      </div>
    </main>
  );
}
