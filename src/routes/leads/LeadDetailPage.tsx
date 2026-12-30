import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  formatCairoDate,
  formatCairoDateTime,
  formatMoneyEGP,
  minorToEgpInput,
  parseEgpToMinor,
} from '../../lib/format';
import {
  formatCityLabel,
  formatLeadHeatLabel,
  formatLeadPurposeLabel,
  formatSourceLabel,
  LEAD_STATUS_OPTIONS,
} from '../../lib/options';
import { useLeadQuery } from '../../features/leads/queries';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import {
  useCustomFieldsQuery,
  useEntityCustomFieldValuesQuery,
} from '../../features/customFields/queries';
import { fieldsForEntity, isEmptyCustomValue } from '../../features/customFields/validate';
import { CustomFieldValues } from '../../components/customFields/CustomFieldValues';
import {
  useLeadDistributionInfoQuery,
  useLeadDistributionQuery,
} from '../../features/distribution/queries';
import { useAssignLeadOwnerMutation } from '../../features/distribution/mutations';
import {
  useConvertLeadMutation,
  useDeleteLeadMutation,
  useUpdateLeadMutation,
} from '../../features/leads/mutations';
import { useActivitiesQuery } from '../../features/activities/queries';
import { canWriteFollowUp } from '../../features/activities/permissions';
import { canManageTenant, canWriteBusiness, canWriteLeads } from '../../features/auth/permissions';
import { FollowUpLog } from '../../components/activities/FollowUpLog';
import { DuplicateLeadNotice } from '../../components/leads/DuplicateLeadNotice';
import { useTenantModules } from '../../features/modules/api';
import { buildLeadSnapshot } from '../../features/ai/record';
import { AiAssistCard } from '../../components/ai/AiAssistCard';
import { MatchSheet } from '../../components/matching/MatchPanel';
import { useMatchSummary } from '../../features/matching/summary';
import { ReminderLauncher } from '../../components/reminders/ReminderLauncher';
import { WhatsAppLauncher } from '../../components/whatsapp/WhatsAppLauncher';
import { MailLauncher } from '../../components/mail/MailPanel';
import { RecordCalls } from '../../components/calls/RecordCalls';
import type { WhatsAppTarget } from '../../features/whatsapp/types';
import type { MailTarget } from '../../features/mail/types';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Sheet } from '../../components/ui/Sheet';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  CheckIcon,
  ConvertIcon,
  EditIcon,
  MailIcon,
  PhoneIcon,
  SparkleIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function LeadDetailPage({
  tenantRole,
  currentUserId,
}: {
  tenantRole: string | null;
  currentUserId: string | null;
}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const leadQuery = useLeadQuery(id);
  const activitiesQuery = useActivitiesQuery();
  const { isEnabled } = useTenantModules();
  const updateLead = useUpdateLeadMutation();
  const deleteLead = useDeleteLeadMutation();
  const convertLead = useConvertLeadMutation();
  const teamQuery = useTeamQuery();
  const customFieldsQuery = useCustomFieldsQuery();
  const customValuesQuery = useEntityCustomFieldValuesQuery('lead');
  const distributionQuery = useLeadDistributionQuery();
  const distributionInfoQuery = useLeadDistributionInfoQuery(id ?? '');
  const assignOwner = useAssignLeadOwnerMutation();
  const matchSummary = useMatchSummary('lead', id ?? '', { enabled: isEnabled('units') });

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [convertPanelOpen, setConvertPanelOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [createCompany, setCreateCompany] = useState(true);
  const [createDeal, setCreateDeal] = useState(true);
  const [dealTitle, setDealTitle] = useState('');
  const [dealAmountEgp, setDealAmountEgp] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  if (leadQuery.isLoading) return <LoadingState />;
  if (leadQuery.isError) {
    if (isPermissionError(leadQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(leadQuery.error)}
        onRetry={() => void leadQuery.refetch()}
      />
    );
  }
  if (!leadQuery.data) return <NoPermissionState />;

  const lead = leadQuery.data;
  const members = teamQuery.data ?? [];
  const customFields = fieldsForEntity(customFieldsQuery.data ?? [], 'lead');
  // The extra-fields card is only worth a heading when this lead actually fills one in.
  const hasCustomValues = (customValuesQuery.data ?? []).some(
    (row) =>
      row.record_id === lead.id &&
      !isEmptyCustomValue(
        row.value_date ??
          (row.value_number === null ? (row.value_text ?? '') : String(row.value_number))
      )
  );
  const ownerMember = lead.owner_id
    ? (members.find((member) => member.user_id === lead.owner_id) ?? null)
    : null;
  // The person's name as the app prints it everywhere: their membership name, then the
  // name on their account, then the handle from their address. Never the address.
  const ownerName = ownerMember
    ? personName(ownerMember, t.leads.unassignedOwner)
    : lead.owner_id
      ? t.leads.unknownOwner
      : t.leads.unassignedOwner;
  const canAssign =
    (tenantRole === 'owner' || tenantRole === 'admin' || tenantRole === 'sales') &&
    distributionQuery.data?.enabled === true;
  // Why this lead's owner is this person, as the distribution trigger recorded it. A lead that
  // was created with an owner, or before distribution was switched on, has nothing to show.
  const distributionInfo = distributionInfoQuery.data;
  const distributionLine = distributionInfo?.reason
    ? distributionInfo.reason === 'by_source'
      ? fillTemplate(t.distribution.leadReasonBySource, { value: distributionInfo.matched ?? '' })
      : distributionInfo.reason === 'by_area'
        ? fillTemplate(t.distribution.leadReasonByArea, { value: distributionInfo.matched ?? '' })
        : distributionInfo.reason === 'manual'
          ? t.distribution.leadReasonManual
          : t.distribution.leadReasonRoundRobin
    : null;
  const whatsappTarget: WhatsAppTarget = {
    kind: 'lead',
    recordId: lead.id,
    recordName: lead.name,
    customerName: lead.name,
    amountMinor: lead.amount_minor,
    invoiceNumber: null,
    dueDate: lead.next_follow_up_at,
    paid: false,
    phones: [lead.whatsapp, lead.phone],
    leadId: lead.id,
    dealId: null,
    contactId: null,
    companyId: null,
  };
  const mailTarget: MailTarget = {
    recordName: lead.name,
    address: lead.email,
    addressEditable: false,
    returnPath: `/leads/${lead.id}`,
    leadId: lead.id,
    dealId: null,
    contactId: null,
    companyId: null,
  };
  const canCall = Boolean(lead.phone);
  const canWhatsApp = Boolean(lead.whatsapp ?? lead.phone);
  const canEmail = Boolean(lead.email);
  const canWrite = canWriteBusiness(tenantRole);
  // Editing a lead is the marketing desk's one write; converting, deleting and nudging stay
  // with the desks that own the record.
  const canEditLead = canWriteLeads(tenantRole);

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteLead.mutateAsync(lead.id);
      notify(t.common.toastDeleted);
      navigate('/leads', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setDeleteOpen(false);
    }
  }

  async function handleConvert() {
    setActionError(null);
    try {
      const contactId = await convertLead.mutateAsync({
        leadId: lead.id,
        createCompany,
        createDeal,
        dealTitle: dealTitle.trim() || lead.company_name || lead.name,
        dealAmountMinor: parseEgpToMinor(dealAmountEgp) ?? lead.amount_minor ?? 0,
      });
      notify(t.common.toastLeadConverted);
      navigate(`/contacts/${contactId}`);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  function handleAssign() {
    assignOwner.mutate(lead.id, {
      onSuccess: (memberId) => {
        const member = memberId ? (members.find((row) => row.user_id === memberId) ?? null) : null;
        notify(
          member
            ? fillTemplate(t.distribution.assignToast, { member: personName(member) })
            : t.distribution.emptyRotation
        );
      },
      // A refused rotation (no members, no permission, a lead already owned) used to leave the
      // button looking dead.
      onError: (error) => notify(mapErrorToArabic(error, 'save')),
    });
  }

  return (
    <section className="mx-auto max-w-6xl space-y-4">
      {/* Record toolbar: the way back, and the actions that are not about reaching the
          customer today. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/leads"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.leads.backToList}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {lead.converted_contact_id ? (
            <Link
              to={`/contacts/${lead.converted_contact_id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <CheckIcon />
              <span>{t.leads.viewConvertedContact}</span>
            </Link>
          ) : canWrite ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDealTitle(lead.company_name ? `${lead.company_name} — ${lead.name}` : lead.name);
                setDealAmountEgp(minorToEgpInput(lead.amount_minor));
                setConvertPanelOpen((prev) => !prev);
              }}
            >
              <ConvertIcon />
              {t.leads.convertAction}
            </Button>
          ) : null}
          {canWrite ? (
            <ReminderLauncher kind="lead" recordId={lead.id} recordName={lead.name} />
          ) : null}
          {canWrite ? (
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <TrashIcon />
              {t.common.delete}
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      {/* The record header: who this is, where it stands, who owns it, and the four
          things a rep does next. */}
      <header className="crm-card overflow-hidden rounded-xl">
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-base font-bold text-blue-600">
                {lead.name.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold break-words text-slate-900">{lead.name}</h1>
                  <PriorityBadge priority={lead.priority} />
                </div>
                <p className="text-xs break-words text-slate-500">
                  {[lead.job_title, lead.company_name].filter(Boolean).join(' • ') ||
                    formatSourceLabel(lead.source)}
                </p>
                <p className="pt-0.5 text-xs text-slate-400">
                  {fillTemplate(t.leads.addedOn, { date: formatCairoDate(lead.created_at) })}
                </p>
              </div>
            </div>

            <div className="w-full sm:w-48">
              <SearchableSelect
                size="sm"
                label={t.leads.statusLabel}
                value={lead.status}
                options={LEAD_STATUS_OPTIONS}
                onChange={(next) => {
                  updateLead.mutate({ id: lead.id, patch: { status: next } });
                  notify(t.common.toastStatusUpdated);
                }}
              />
            </div>
          </div>

          {/* The action row: reach the customer, edit the record, and open the matching
              sheet. The matching form is behind the button, never above the record. */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            {canCall ? (
              <a
                href={`tel:${lead.phone}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
              >
                <PhoneIcon />
                <span>{t.leads.callAction}</span>
              </a>
            ) : (
              <Button variant="secondary" size="sm" disabled title={t.leads.noPhoneHint}>
                <PhoneIcon />
                {t.leads.callAction}
              </Button>
            )}

            {canWhatsApp ? (
              <WhatsAppLauncher
                target={whatsappTarget}
                aiRecord={buildLeadSnapshot(lead, activitiesQuery.data ?? [])}
              />
            ) : (
              <Button variant="secondary" size="sm" disabled title={t.leads.noWhatsAppHint}>
                {t.whatsapp.action}
              </Button>
            )}

            {isEnabled('email') ? (
              canEmail ? (
                <MailLauncher target={mailTarget} />
              ) : (
                <Button variant="secondary" size="sm" disabled title={t.leads.noEmailHint}>
                  <MailIcon />
                  {t.mail.action}
                </Button>
              )
            ) : null}

            {canEditLead ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(`/leads/${lead.id}/edit`)}
              >
                <EditIcon />
                {t.common.edit}
              </Button>
            ) : null}

            {isEnabled('units') ? (
              <Button variant="secondary" size="sm" onClick={() => setMatchOpen(true)}>
                <SparkleIcon />
                {t.matching.openAction}
                {matchSummary.hasCriteria ? (
                  <span
                    aria-label={fillTemplate(t.matching.resultsCount, {
                      count: matchSummary.count,
                    })}
                    className="ms-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600/10 px-1.5 text-[11px] font-bold text-blue-700 tabular-nums"
                  >
                    {matchSummary.count}
                  </span>
                ) : null}
              </Button>
            ) : null}
          </div>

          {/* The essentials, readable without opening anything. */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3 lg:grid-cols-5">
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.ownerLabel}</dt>
              <dd className="flex items-center gap-1.5 font-medium text-slate-800">
                <span
                  aria-hidden="true"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600"
                >
                  {ownerName.slice(0, 1)}
                </span>
                <span className="min-w-0 truncate">{ownerName}</span>
              </dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.expectedAmountLabel}</dt>
              <dd className="font-bold text-blue-600 tabular-nums">
                {lead.amount_minor ? formatMoneyEGP(lead.amount_minor) : '—'}
              </dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.sourceLabel}</dt>
              <dd className="font-medium text-slate-800">{formatSourceLabel(lead.source)}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.cityLabel}</dt>
              <dd className="font-medium text-slate-800">{formatCityLabel(lead.city)}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.heatLabel}</dt>
              <dd className="font-medium text-slate-800">{formatLeadHeatLabel(lead.heat)}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.campaignLabel}</dt>
              <dd className="truncate font-medium text-slate-800">{lead.campaign_name ?? '—'}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.purposeLabel}</dt>
              <dd className="font-medium text-slate-800">{formatLeadPurposeLabel(lead.purpose)}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.interestedDeveloperLabel}</dt>
              <dd className="truncate font-medium text-slate-800">
                {lead.interested_developer ?? '—'}
              </dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.downPaymentLabel}</dt>
              <dd className="font-medium text-slate-800 tabular-nums">
                {lead.down_payment_minor ? formatMoneyEGP(lead.down_payment_minor) : '—'}
              </dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.monthlyInstallmentLabel}</dt>
              <dd className="font-medium text-slate-800 tabular-nums">
                {lead.monthly_installment_minor
                  ? formatMoneyEGP(lead.monthly_installment_minor)
                  : '—'}
              </dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-slate-400">{t.leads.nextFollowUpLabel}</dt>
              <dd className="font-medium text-slate-800">
                {formatCairoDateTime(lead.next_follow_up_at)}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <Sheet
        open={convertPanelOpen && !lead.converted_contact_id}
        onClose={() => setConvertPanelOpen(false)}
        title={t.leads.convertTitle}
        subtitle={lead.name}
      >
        <div className="space-y-4">
          <div className="space-y-2.5 text-xs text-slate-700">
            {lead.company_name ? (
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={createCompany}
                  onChange={(e) => setCreateCompany(e.target.checked)}
                  className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white transition-colors checked:border-blue-600 checked:bg-blue-600"
                />
                <span className="font-medium">
                  {t.leads.convertCreateCompany} ({lead.company_name})
                </span>
              </label>
            ) : null}

            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={createDeal}
                onChange={(e) => setCreateDeal(e.target.checked)}
                className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white transition-colors checked:border-blue-600 checked:bg-blue-600"
              />
              <span className="font-medium">{t.leads.convertCreateDeal}</span>
            </label>
          </div>

          {createDeal ? (
            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
              <Input
                label={t.leads.convertDealTitleLabel}
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
              />
              <Input
                label={t.leads.convertDealAmountLabel}
                type="number"
                dir="ltr"
                suffix={t.common.egpUnit}
                value={dealAmountEgp}
                onChange={(e) => setDealAmountEgp(e.target.value)}
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setConvertPanelOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button size="sm" disabled={convertLead.isPending} onClick={() => void handleConvert()}>
              {t.leads.convertConfirmButton}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* The body of the record: the log is the page, the facts around it are the margin. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <DuplicateLeadNotice
          phone={lead.phone ?? ''}
          email={lead.email ?? ''}
          leadId={lead.id}
          thisLeadOwnerId={lead.owner_id}
          canManage={canManageTenant(tenantRole)}
        />

        <FollowUpLog
          kind="lead"
          recordId={lead.id}
          title={t.leads.logTitle}
          subtitle={t.leads.logSubtitle}
          canWrite={canWriteFollowUp(tenantRole)}
          currentUserId={currentUserId}
          tenantId={lead.tenant_id}
        />

        <aside className="space-y-4">
          <section className="crm-card rounded-xl p-4">
            <h3 className="text-sm font-bold text-slate-900">{t.leads.ownerCardTitle}</h3>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-xs font-bold text-blue-600"
                >
                  {ownerName.slice(0, 1)}
                </span>
                <span className="min-w-0 truncate text-xs font-semibold text-slate-800">
                  {ownerName}
                </span>
              </div>
              {canAssign ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={assignOwner.isPending}
                  onClick={handleAssign}
                >
                  {t.distribution.assignButton}
                </Button>
              ) : null}
            </div>
            {distributionLine ? (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{distributionLine}</p>
            ) : null}
          </section>

          {customFields.length > 0 && hasCustomValues ? (
            <section className="crm-card space-y-3 rounded-xl p-4">
              <h3 className="text-sm font-bold text-slate-900">{t.leads.customFieldsTitle}</h3>
              <CustomFieldValues
                fields={customFields}
                rows={customValuesQuery.data ?? []}
                recordId={lead.id}
              />
            </section>
          ) : null}

          {lead.notes ? (
            <section className="crm-card space-y-1.5 rounded-xl p-4">
              <h3 className="text-sm font-bold text-slate-900">{t.leads.notesLabel}</h3>
              <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-600">
                {lead.notes}
              </p>
            </section>
          ) : null}

          <AiAssistCard record={buildLeadSnapshot(lead, activitiesQuery.data ?? [])} />
        </aside>
      </div>

      <RecordCalls
        target={{ kind: 'lead', id: lead.id, tenantId: lead.tenant_id, name: lead.name }}
      />

      <MatchSheet
        open={matchOpen}
        onClose={() => setMatchOpen(false)}
        kind="lead"
        recordId={lead.id}
        customerName={lead.name}
        phones={[lead.whatsapp, lead.phone]}
        leadId={lead.id}
        dealId={null}
        contactId={lead.converted_contact_id}
        companyId={null}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={t.leads.deleteConfirmTitle}
        message={t.leads.deleteConfirmMessage}
        isPending={deleteLead.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
