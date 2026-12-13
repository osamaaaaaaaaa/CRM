import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '../../lib/zodResolver';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useTeamQuery } from '../../features/team/queries';
import { useInviteMemberMutation } from '../../features/team/mutations';
import type { MemberRole } from '../../features/team/types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Dialog } from '../../components/ui/Dialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const inviteSchema = z.object({
  email: z.string().email(ar.validation.invalidEmail),
  role: z.enum(['admin', 'sales', 'support', 'viewer']),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

const dateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  timeZone: 'Africa/Cairo',
  dateStyle: 'medium',
});

function formatRole(role: MemberRole): string {
  return ar.team.roles[role];
}

export function TeamPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const teamQuery = useTeamQuery();
  const inviteMutation = useInviteMemberMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'sales' },
  });

  async function onInvite(values: InviteFormValues) {
    setServerError(null);
    try {
      await inviteMutation.mutateAsync({
        email: values.email,
        role: values.role,
      });
      reset();
      setDialogOpen(false);
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold text-zinc-100">{ar.team.title}</h1>
        <Button
          onClick={() => {
            setServerError(null);
            setDialogOpen(true);
          }}
        >
          {ar.team.inviteButton}
        </Button>
      </div>

      {teamQuery.isLoading ? (
        <LoadingState />
      ) : teamQuery.isError ? (
        isPermissionError(teamQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(teamQuery.error)}
            onRetry={() => void teamQuery.refetch()}
          />
        )
      ) : !teamQuery.data || teamQuery.data.length <= 1 ? (
        <EmptyState
          message={ar.team.empty}
          actionLabel={ar.team.inviteButton}
          onAction={() => setDialogOpen(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-zinc-800 text-xs text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium text-start">{ar.team.roleLabel}</th>
                <th className="px-4 py-3 font-medium text-start">{ar.leads.createdAtLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {teamQuery.data.map((member) => (
                <tr key={member.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-medium text-zinc-100">{formatRole(member.role)}</td>
                  <td className="px-4 py-3 text-zinc-400">
                    {dateFormatter.format(new Date(member.created_at))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={dialogOpen}
        title={ar.team.dialogTitle}
        onClose={() => {
          setDialogOpen(false);
          reset();
        }}
      >
        <form onSubmit={handleSubmit(onInvite)} className="space-y-4" noValidate>
          <Input
            label={ar.team.emailLabel}
            type="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="invite-role"
              className="block text-sm font-medium text-zinc-200 text-start"
            >
              {ar.team.roleLabel}
            </label>
            <select
              id="invite-role"
              className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
              {...register('role')}
            >
              <option value="admin">{ar.team.roles.admin}</option>
              <option value="sales">{ar.team.roles.sales}</option>
              <option value="support">{ar.team.roles.support}</option>
              <option value="viewer">{ar.team.roles.viewer}</option>
            </select>
          </div>

          {serverError ? <p className="text-xs text-red-400 text-start">{serverError}</p> : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                reset();
              }}
            >
              {ar.team.cancelButton}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {ar.team.saveButton}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
