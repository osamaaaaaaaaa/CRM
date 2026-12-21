import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { mapAuthErrorToArabic } from '../../lib/errors';
import { zodResolver } from '../../lib/zodResolver';
import { signInWithPassword, signUpWithPassword } from '../../features/auth/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { CheckIcon } from '../../components/ui/Icons';
import { LanguageSwitch } from '../../components/ui/LanguageSwitch';

const authSchema = z.object({
  email: z.string().email(t.validation.invalidEmail),
  password: z.string().min(6, t.validation.minPassword),
});

type AuthFormValues = z.infer<typeof authSchema>;

export function LoginPage() {
  // The landing page links here with ?mode=signup, so its call to action opens the right tab
  // instead of asking the visitor to find the switch.
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<'signin' | 'signup'>(
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin'
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [signUpNotice, setSignUpNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
  });

  async function onSubmit(values: AuthFormValues) {
    setServerError(null);
    setSignUpNotice(null);
    try {
      if (mode === 'signin') {
        await signInWithPassword(values.email, values.password);
      } else {
        const result = await signUpWithPassword(values.email, values.password);
        if (!result.session) {
          setSignUpNotice(t.auth.signUpSuccess);
        }
      }
    } catch (error) {
      // A refused password is not a broken page: the auth mapper says which it is.
      setServerError(mapAuthErrorToArabic(error));
    }
  }

  const pillars = [t.auth.featurePipeline, t.auth.featureFollowup, t.auth.featureIsolation];

  return (
    <main className="min-h-dvh bg-[#F6F8FB] flex flex-col lg:flex-row">
      {/* Architectural Indigo Showcase Side */}
      <div className="hidden lg:flex lg:w-1/2 bg-blue-950 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="flex items-center gap-3 relative z-10">
          <img src="/logo.png" alt={t.app.title} className="h-10 w-10 rounded-xl shadow-md" />
          <div>
            <p className="text-xl font-bold tracking-tight text-white">{t.app.title}</p>
            <p className="text-xs text-blue-300">{t.app.subtitle}</p>
          </div>
        </div>

        <div className="max-w-lg space-y-6 relative z-10 animate-card-rise">
          <h2 className="text-2xl font-bold leading-relaxed text-white">{t.auth.brandTagline}</h2>
          <ul className="space-y-4">
            {pillars.map((text, idx) => (
              <li
                key={text}
                className={`animate-card-rise stagger-${idx + 1} flex items-start gap-3 text-sm text-blue-100`}
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                  <CheckIcon className="h-3 w-3" />
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-blue-900/80 pt-4 text-xs text-blue-300 relative z-10">
          {t.app.title} — {t.app.subtitle}
        </div>
      </div>

      {/* Daylight Form Side */}
      <div className="flex-1 flex items-center justify-center p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="animate-page-enter w-full max-w-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex lg:hidden items-center gap-3">
              <img src="/logo.png" alt={t.app.title} className="h-9 w-9 rounded-lg shadow-xs" />
              <div>
                <p className="text-base font-bold text-slate-900">{t.app.title}</p>
                <p className="text-xs text-blue-600">{t.app.subtitle}</p>
              </div>
            </div>
            {/* the button carries its own dir, so the logical margin goes on a wrapper */}
            <div className="ms-auto shrink-0">
              <LanguageSwitch className="h-8 px-3 text-xs" />
            </div>
          </div>

          <div className="crm-card rounded-xl p-7">
            <h1 className="text-lg font-bold text-slate-900 text-start">
              {mode === 'signin' ? t.auth.signInTitle : t.auth.signUpTitle}
            </h1>
            {mode === 'signup' ? (
              <p className="mb-5 mt-1.5 text-[11px] leading-relaxed text-slate-500 text-start">
                {t.auth.trialNote}
              </p>
            ) : (
              <div className="mb-5" />
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Input
                label={t.auth.emailLabel}
                type="email"
                dir="ltr"
                autoComplete="email"
                error={errors.email?.message}
                {...register('email')}
              />

              <Input
                label={t.auth.passwordLabel}
                type="password"
                dir="ltr"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                error={errors.password?.message}
                {...register('password')}
              />

              {serverError ? (
                <p className="text-xs font-medium text-rose-600 text-start">{serverError}</p>
              ) : null}
              {signUpNotice ? (
                <p className="text-xs font-medium text-emerald-600 text-start">{signUpNotice}</p>
              ) : null}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {mode === 'signin' ? t.auth.signInButton : t.auth.signUpButton}
              </Button>
            </form>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setServerError(null);
                setSignUpNotice(null);
              }}
              className="mt-5 block w-full text-center text-xs font-medium text-slate-500 transition-colors hover:text-blue-600 cursor-pointer"
            >
              {mode === 'signin' ? t.auth.switchToSignUp : t.auth.switchToSignIn}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
