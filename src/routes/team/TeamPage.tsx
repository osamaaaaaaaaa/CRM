import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import { useTeamQuery } from '../../features/team/queries';
import {
  useRemoveMemberMutation,
  useSetMemberDisplayNameMutation,
} from '../../features/team/mutations';
import { initialOf } from '../../features/activities/authors';
import { personName } from '../../features/team/names';
import { canWriteFollowUp } from '../../features/activities/permissions';
import type { TeamMember } from '../../features/team/types';
import { RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { InviteMemberSheet } from '../../components/team/InviteMemberSheet';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import { EditIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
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
  const { notify } = useToast();
  const teamQuery = useTeamQuery();
  const removeMutation = useRemoveMemberMutation();
  const setNameMutation = useSetMemberDisplayNameMutation();

  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nameEditId, setNameEditId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const canManageTeam = tenantRole === 'owner' || tenantRole === 'admin';
  const members = teamQuery.data ?? [];
  const state = useTableState({ defaultSort: 'joined', defaultDir: 'desc' });

  /**
   * The team list is the plan's user limit, so the whole list arrives at once and the paging
   * happens here. That is the one place a client-side page is right: the set is bounded by the
   * subscription, not by what the browser happened to load.
   */
  const sorted = [...members].sort((a, b) => {
    const direction = state.dir === 'asc' ? 1 : -1;
    if (state.sort === 'member') {
      return (a.display_name || a.email).localeCompare(b.display_name || b.email) * direction;
    }
    if (state.sort === 'role') return a.role.localeCompare(b.role) * direction;
    return a.created_at.localeCompare(b.created_at) * direction;
  });
  const total = sorted.length;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, teamQuery.isSuccess);
  const pageRows = sorted.slice((page - 1) * state.pageSize, page * state.pageSize);

  /** The owner and the admin rename anybody; a member who can write renames themselves. */
  function canEditName(member: TeamMember): boolean {
    if (canManageTeam) return true;
    return member.user_id === currentUserId && canWriteFollowUp(tenantRole);
  }

  async function handleConfirmRemove() {
    if (!removeTargetId) return;
    setActionError(null);
    try {
      await removeMutation.mutateAsync(removeTargetId);
      setRemoveTargetId(null);
      notify(ar.common.toastDeleted);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setRemoveTargetId(null);
    }
  }

  function startNameEdit(member: TeamMember) {
    setActionError(null);
    setNameDraft(member.display_name ?? '');
    setNameEditId(member.id);
  }

  async function saveName(member: TeamMember) {
    setActionError(null);
    try {
      await setNameMutation.mutateAsync({ membershipId: member.id, name: nameDraft });
      setNameEditId(null);
      notify(nameDraft.trim() ? ar.team.displayNameSaved : ar.team.displayNameCleared);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  function memberCell(member: TeamMember) {
    // The chain's naming rule: membership name, then the account's full name, then the local
    // part of the address. The address itself is never printed where a person is shown.
    const name = (member.display_name ?? '').trim();
    const shown = personName(member, ar.team.displayNameEmpty);
    const editing = nameEditId === member.id;
    if (editing) {
      return (
        <div className="space-y-2">
          <input
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            maxLength={60}
            autoFocus
            aria-label={ar.team.displayNameLabel}
            placeholder={ar.team.displayNamePlaceholder}
            className="h-8 w-full min-w-40 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              disabled={setNameMutation.isPending}
              onClick={() => void saveName(member)}
            >
              {ar.team.saveButton}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setNameEditId(null)}>
              {ar.team.cancelButton}
            </Button>
          </div>
          <p className="text-xs text-slate-400">{ar.team.displayNameHint}</p>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600">
          {initialOf(shown)}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-slate-800">{shown}</span>
            {canEditName(member) ? (
              <button
                type="button"
                onClick={() => startNameEdit(member)}
                aria-label={ar.team.displayNameEdit}
                title={ar.team.displayNameEdit}
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <EditIcon className="h-3 w-3" />
              </button>
            ) : null}
          </div>
          {name ? (
            <p className="truncate text-xs text-slate-400" dir="ltr">
              {member.email}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  function removeCell(member: TeamMember) {
    const canRemoveRow =
      canManageTeam && member.role !== 'owner' && member.user_id !== currentUserId;
    if (!canRemoveRow) return <span className="text-xs text-slate-400">—</span>;
    return (
      <Button variant="danger" size="sm" onClick={() => setRemoveTargetId(member.id)}>
        <TrashIcon />
        {ar.team.removeButton}
      </Button>
    );
  }

  function renderMemberCard(member: TeamMember) {
    return (
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          {memberCell(member)}
          <RoleBadge role={member.role} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <span className="text-[11px] text-slate-500 tabular-nums">
            {formatCairoDate(member.created_at)}
          </span>
          {removeCell(member)}
        </div>
      </div>
    );
  }

  const columns: Array<Column<TeamMember>> = [
    { key: 'member', header: ar.team.memberLabel, sortKey: 'member', cell: memberCell },
    {
      key: 'role',
      header: ar.team.roleLabel,
      sortKey: 'role',
      cell: (member) => <RoleBadge role={member.role} />,
    },
    {
      key: 'joined',
      header: ar.team.joinedAtLabel,
      sortKey: 'joined',
      hideBelow: 'sm',
      cell: (member) => (
        <span className="text-xs text-slate-500 tabular-nums">
          {formatCairoDate(member.created_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: removeCell,
    },
  ];

  const roleGuideKeys = ['owner', 'admin', 'sales', 'support', 'viewer'] as const;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.team.title}</h2>
          <p className="text-xs text-slate-500">{ar.team.subtitle}</p>
        </div>
        {canManageTeam ? (
          <Button onClick={() => setInviteOpen(true)}>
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
          onAction={canManageTeam ? () => setInviteOpen(true) : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={pageRows}
          total={total}
          isLoading={false}
          isFetching={false}
          isFiltered={false}
          emptyMessage={ar.team.empty}
          rowKey={(member) => member.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          renderCard={(member) => renderMemberCard(member)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
            />
          }
        />
      )}

      {/* Role Permissions Guide */}
      <div className="crm-card animate-card-rise stagger-2 rounded-xl p-6 space-y-3.5">
        <h3 className="text-sm font-bold text-slate-900">{ar.team.permissionsGuideTitle}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {roleGuideKeys.map((roleKey) => (
            <div
              key={roleKey}
              className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2 transition-colors hover:bg-white hover:border-blue-200"
            >
              <RoleBadge role={roleKey} />
              <p className="text-xs leading-relaxed text-slate-600">
                {ar.team.roleDescriptions[roleKey]}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Inviting happens over the list: the person already in it never loses his place. */}
      <Sheet
        open={inviteOpen}
        title={ar.team.inviteButton}
        subtitle={ar.team.inviteSheetSubtitle}
        onClose={() => setInviteOpen(false)}
      >
        <InviteMemberSheet onDone={() => setInviteOpen(false)} />
      </Sheet>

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
