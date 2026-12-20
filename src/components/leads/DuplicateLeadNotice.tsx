import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatCairoDate } from '../../lib/format';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { useLeadDuplicatesQuery, useReassignLeadMutation } from '../../features/leads/duplicates';
import { Button } from '../ui/Button';
import { useToast } from '../ui/useToast';

interface DuplicateLeadNoticeProps {
  phone: string;
  email: string;
  /** The lead being edited, so it does not match itself. */
  leadId?: string;
  /** The owner this lead would hand over to, when the record already exists. */
  thisLeadOwnerId?: string | null;
  canManage: boolean;
}

/**
 * «العميل ده موجود بالفعل»: the same phone or email already in this company. It never
 * blocks the save; it names the lead, its owner and when it came in, and gives an owner or
 * admin the two reassignments that stop two agents working one customer.
 */
export function DuplicateLeadNotice({
  phone,
  email,
  leadId,
  thisLeadOwnerId,
  canManage,
}: DuplicateLeadNoticeProps) {
  const { notify } = useToast();
  const duplicatesQuery = useLeadDuplicatesQuery(phone, email, leadId);
  const teamQuery = useTeamQuery();
  const reassign = useReassignLeadMutation();
  const names = nameIndex(teamQuery.data ?? []);

  const duplicate = duplicatesQuery.data?.[0] ?? null;
  if (!duplicate) return null;

  async function assignThisLead() {
    if (!duplicate || !leadId) return;
    try {
      await reassign.mutateAsync({ id: leadId, ownerId: duplicate.owner_id ?? '' });
      notify(ar.duplicates.done);
    } catch {
      // The mapErrorToArabic copy belongs to the caller's screen; this card stays quiet.
    }
  }

  async function moveExistingLead() {
    if (!duplicate || !thisLeadOwnerId) return;
    try {
      await reassign.mutateAsync({ id: duplicate.id, ownerId: thisLeadOwnerId });
      notify(ar.duplicates.done);
    } catch {
      // Same: no second error voice on the form.
    }
  }

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
      <p className="text-xs font-bold text-amber-900">{ar.duplicates.title}</p>
      <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800">{ar.duplicates.body}</p>

      <div className="mt-2 rounded-md border border-amber-200 bg-white/70 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={`/leads/${duplicate.id}`}
            className="text-xs font-semibold text-amber-900 hover:underline"
          >
            {duplicate.name}
          </Link>
          <span className="text-[11px] text-amber-800 tabular-nums" dir="ltr">
            {duplicate.phone ?? duplicate.email ?? ''}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-amber-800">
          {ar.duplicates.owner}:{' '}
          {duplicate.owner_id
            ? (names.get(duplicate.owner_id) ?? ar.leads.unassignedOwner)
            : ar.leads.unassignedOwner}
          {' · '}
          {ar.duplicates.since} {formatCairoDate(duplicate.created_at)}
        </p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Link
          to={`/leads/${duplicate.id}`}
          className="inline-flex h-8 items-center rounded-md border border-amber-300 bg-white px-2.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
        >
          {ar.duplicates.open}
        </Link>
        {canManage && leadId ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={reassign.isPending || !duplicate.owner_id}
            onClick={() => void assignThisLead()}
          >
            {ar.duplicates.assignNew}
          </Button>
        ) : null}
        {canManage && leadId && thisLeadOwnerId ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={reassign.isPending}
            onClick={() => void moveExistingLead()}
          >
            {ar.duplicates.moveOld}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
