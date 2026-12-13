import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '../../lib/zodResolver';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { signInWithPassword, signUpWithPassword } from '../../features/auth/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

const authSchema = z.object({
  email: z.string().email(ar.validation.invalidEmail),
  password: z.string().min(6, ar.validation.minPassword),
});

type AuthFormValues = z.infer<typeof authSchema>;

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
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
          setSignUpNotice(ar.auth.signUpSuccess);
        }
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-zinc-800 bg-zinc-900 p-6">
        <h1 className="mb-6 text-lg font-semibold text-zinc-100 text-start">
          {mode === 'signin' ? ar.auth.signInTitle : ar.auth.signUpTitle}
        </h1>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label={ar.auth.emailLabel}
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label={ar.auth.passwordLabel}
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            error={errors.password?.message}
            {...register('password')}
          />

          {serverError ? <p className="text-xs text-red-400 text-start">{serverError}</p> : null}
          {signUpNotice ? (
            <p className="text-xs text-emerald-400 text-start">{signUpNotice}</p>
          ) : null}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {mode === 'signin' ? ar.auth.signInButton : ar.auth.signUpButton}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setServerError(null);
            setSignUpNotice(null);
          }}
          className="mt-4 block w-full text-center text-xs text-zinc-400 hover:text-zinc-200"
        >
          {mode === 'signin' ? ar.auth.switchToSignUp : ar.auth.switchToSignIn}
        </button>
      </div>
    </main>
  );
}
