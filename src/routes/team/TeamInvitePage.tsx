import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { mapErrorToArabic } from '../../lib/errors';
import { INVITE_ROLE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { useInviteMemberMutation } from '../../features/team/mutations';

import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';

const inviteSchema = z.object({
  email: z.string().email(t.validation.invalidEmail),
  role: z.enum(['admin', 'sales', 'support', 'viewer', 'marketing']),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

export function TeamInvitePage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const inviteMutation = useInviteMemberMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'sales' },
  });

  const selectedRole = watch('role');

  async function onSubmit(values: InviteFormValues) {
    setServerError(null);
    try {
      await inviteMutation.mutateAsync({
        email: values.email.trim(),
        // Validated against the invite list by the Zod enum, and the generated types now know
        // the marketing role, so no cast is needed here.
        role: values.role,
      });
      notify(t.common.toastCreated);
      navigate('/team');
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/team"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.team.backToTeam}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">{t.team.invitePageTitle}</h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise rounded-xl p-6 space-y-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.team.sectionAccount}
          </h3>
          <Input
            label={t.team.emailLabel}
            type="email"
            dir="ltr"
            error={errors.email?.message}
            {...register('email')}
          />
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.team.sectionRole}
          </h3>
          <SearchableSelect
            label={t.team.roleLabel}
            value={selectedRole}
            onChange={(next) => {
              if (
                next === 'admin' ||
                next === 'sales' ||
                next === 'support' ||
                next === 'viewer' ||
                next === 'marketing'
              ) {
                setValue('role', next);
              }
            }}
            options={INVITE_ROLE_OPTIONS}
          />
          <p className="text-xs text-slate-500">{t.team.roleDescriptions[selectedRole]}</p>
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => navigate('/team')}>
            {t.team.cancelButton}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t.common.saving : t.team.saveButton}
          </Button>
        </div>
      </form>
    </section>
  );
}
