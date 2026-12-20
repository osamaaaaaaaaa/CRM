import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  useLeadDistributionQuery,
  useRotationMembersQuery,
} from '../../features/distribution/queries';
import { useSaveLeadDistributionMutation } from '../../features/distribution/mutations';
import { nextInRotation, rotationQueue } from '../../features/distribution/rotation';
import { useTeamQuery } from '../../features/team/queries';
import { emailLocalPart, nameIndex } from '../../features/team/names';
import type { RotationMember } from '../../features/distribution/types';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function roleLabel(member: RotationMember): string {
  return ar.team.roles[member.role] ?? member.role;
}

export function DistributionPage({ tenantRole }: { tenantRole: string | null }) {
  const { notify } = useToast();
  const settingsQuery = useLeadDistributionQuery();
  const rotationQuery = useRotationMembersQuery();
  const teamQuery = useTeamQuery();
  const saveSettings = useSaveLeadDistributionMutation();

  const canEdit = tenantRole === 'owner' || tenantRole === 'admin';

  if (settingsQuery.isLoading || rotationQuery.isLoading) return <LoadingState />;

  if (settingsQuery.isError) {
    if (isPermissionError(settingsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(settingsQuery.error)}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  if (rotationQuery.isError) {
    if (isPermissionError(rotationQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(rotationQuery.error)}
        onRetry={() => void rotationQuery.refetch()}
      />
    );
  }

  const settings = settingsQuery.data ?? null;
  const enabled = settings?.enabled ?? false;
  const members = rotationQuery.data ?? [];
  const lastAssignedId = settings?.last_assigned_user_id ?? null;
  const queue = rotationQueue(members, lastAssignedId);
  const next = nextInRotation(members, lastAssignedId);
  const lastAssigned = members.find((member) => member.user_id === lastAssignedId) ?? null;
  // The rotation rows carry an address and nothing else, so the name comes from the
  // tenant's member list, and an address only ever contributes its handle.
  const names = nameIndex(teamQuery.data ?? []);
  const nameOf = (member: RotationMember): string =>
    names.get(member.user_id) ?? emailLocalPart(member.email);

  async function toggle() {
    try {
      await saveSettings.mutateAsync(!enabled);
      notify(enabled ? ar.distribution.toastDisabled : ar.distribution.toastEnabled);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.distribution.title}</h2>
        <p className="text-xs text-slate-500">{ar.distribution.subtitle}</p>
      </div>

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {ar.distribution.readOnlyNotice}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">{ar.distribution.enabledLabel}</p>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              {enabled ? ar.distribution.enabledHint : ar.distribution.disabledHint}
            </p>
          </div>

          {canEdit ? (
            <Button
              variant={enabled ? 'secondary' : 'primary'}
              onClick={() => void toggle()}
              disabled={saveSettings.isPending}
            >
              {enabled ? ar.distribution.disableButton : ar.distribution.enableButton}
            </Button>
          ) : (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                enabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {enabled ? ar.customFields.yes : ar.customFields.no}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs text-slate-400">{ar.distribution.lastAssignedLabel}</p>
            <p className="text-sm font-semibold text-slate-800">
              {lastAssigned ? nameOf(lastAssigned) : ar.distribution.nobodyLabel}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">{ar.distribution.assignedCountLabel}</p>
            <p className="text-sm font-semibold text-slate-800 tabular-nums">
              {settings?.assigned_count ?? 0}
            </p>
          </div>
        </div>
      </div>

      <div className="crm-card animate-card-rise space-y-3 rounded-xl p-5">
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-900">{ar.distribution.orderTitle}</p>
          <p className="text-xs text-slate-500">{ar.distribution.orderHint}</p>
        </div>

        {queue.length === 0 ? (
          <EmptyState message={ar.distribution.emptyRotation} />
        ) : (
          <ol className="space-y-2">
            {queue.map((member) => {
              const isNext = enabled && next?.user_id === member.user_id;

              return (
                <li
                  key={member.user_id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${
                    isNext ? 'border-blue-200 bg-blue-50/60' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 tabular-nums">
                      {member.rotation_position}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-800">
                      {nameOf(member)}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      {roleLabel(member)}
                    </span>
                  </div>
                  {isNext ? (
                    <span className="rounded-full border border-blue-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                      {ar.distribution.nextLabel}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="text-xs font-semibold text-slate-700">{ar.distribution.noteTitle}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{ar.distribution.noteBody}</p>
      </div>
    </section>
  );
}
