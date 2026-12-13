import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '../../lib/zodResolver';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { createTenant } from '../../features/auth/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

const onboardingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, ar.validation.companyNameLength)
    .max(120, ar.validation.companyNameLength),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

export function OnboardingPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
  });

  async function onSubmit(values: OnboardingFormValues) {
    setServerError(null);
    try {
      await createTenant(values.name);
      navigate('/leads', { replace: true });
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-zinc-800 bg-zinc-900 p-6">
        <h1 className="mb-6 text-lg font-semibold text-zinc-100 text-start">
          {ar.onboarding.title}
        </h1>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label={ar.onboarding.companyNameLabel}
            type="text"
            error={errors.name?.message}
            {...register('name')}
          />

          {serverError ? <p className="text-xs text-red-400 text-start">{serverError}</p> : null}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {ar.onboarding.createButton}
          </Button>
        </form>
      </div>
    </main>
  );
}
