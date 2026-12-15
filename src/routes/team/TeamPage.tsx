import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import { useTeamQuery } from '../../features/team/queries';
import { useRemoveMemberMutation } from '../../features/team/mutations';
import { RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import { PlusIcon, TrashIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

interface TeamPageProps {
  currentUserId: string | null;
  tenantRole: string | null;
}

export function TeamPage({ currentUserId, tenantRole }: TeamPageProps) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const teamQuery = useTeamQuery();
  const removeMutation = useRemoveMemberMutation();

  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const canManageTeam = tenantRole === 'owner' || tenantRole === 'admin';
  const members = teamQuery.data ?? [];

  async function handleConfirmRemove() {
    if (!removeTargetId) return;
    setActionError(null);
    try {
      await removeMutation.mutateAsync(removeTargetId);
      setRemoveTargetId(null);
      notify(ar.common.toastDeleted);
    } catch (error) {
      setActionError(mapErrorToArabic(error));
      setRemoveTargetId(null);
    }
  }

  const roleGuideKeys = ['owner', 'admin', 'sales', 'support', 'viewer'] as const;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.team.title}</h2>
          <p className="text-xs text-slate-500">{ar.team.subtitle}</p>
        </div>
        {canManageTeam ? (
          <Button onClick={() => navigate('/team/invite')}>
            <PlusIcon />
            {ar.team.inviteButton}
          </Button>
        ) : null}
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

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
      ) : members.length <= 1 ? (
        <EmptyState
          message={ar.team.empty}
          actionLabel={canManageTeam ? ar.team.inviteButton : undefined}
          onAction={canManageTeam ? () => navigate('/team/invite') : undefined}
        />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.team.emailLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.team.roleLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.team.joinedAtLabel}</th>
                <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => {
                const canRemoveRow =
                  canManageTeam && member.role !== 'owner' && member.user_id !== currentUserId;

                return (
                  <tr key={member.id} className="transition-colors hover:bg-indigo-50/35">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-xs font-bold uppercase text-indigo-600">
                          {(member.email || '?').slice(0, 1)}
                        </span>
                        <span className="text-xs font-semibold text-slate-800" dir="ltr">
                          {member.email}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={member.role} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatCairoDate(member.created_at)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      {canRemoveRow ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setRemoveTargetId(member.id)}
                        >
                          <TrashIcon />
                          {ar.team.removeButton}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Role Permissions Guide */}
      <div className="crm-card animate-card-rise stagger-2 rounded-xl p-6 space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">{ar.team.permissionsGuideTitle}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {roleGuideKeys.map((roleKey) => (
            <div
              key={roleKey}
              className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2 transition-colors hover:bg-white hover:border-indigo-200"
            >
              <RoleBadge role={roleKey} />
              <p className="text-xs leading-relaxed text-slate-600">
                {ar.team.roleDescriptions[roleKey]}
              </p>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(removeTargetId)}
        title={ar.team.removeConfirmTitle}
        message={ar.team.removeConfirmMessage}
        confirmLabel={ar.team.removeButton}
        isPending={removeMutation.isPending}
        onConfirm={() => void handleConfirmRemove()}
        onCancel={() => setRemoveTargetId(null)}
      />
    </section>
  );
}
