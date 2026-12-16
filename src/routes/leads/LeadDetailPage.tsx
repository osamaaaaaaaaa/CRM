import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  formatCairoDateTime,
  formatMoneyEGP,
  minorToEgpInput,
  parseEgpToMinor,
} from '../../lib/format';
import {
  formatActivityKind,
  formatCityLabel,
  formatSourceLabel,
  LEAD_STATUS_OPTIONS,
} from '../../lib/options';
import { useLeadQuery } from '../../features/leads/queries';
import { useTeamQuery } from '../../features/team/queries';
import {
  useCustomFieldsQuery,
  useEntityCustomFieldValuesQuery,
} from '../../features/customFields/queries';
import { fieldsForEntity } from '../../features/customFields/validate';
import { CustomFieldValues } from '../../components/customFields/CustomFieldValues';
import { useLeadDistributionQuery } from '../../features/distribution/queries';
import { useAssignLeadOwnerMutation } from '../../features/distribution/mutations';
import {
  useConvertLeadMutation,
  useDeleteLeadMutation,
  useUpdateLeadMutation,
} from '../../features/leads/mutations';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useTenantModules } from '../../features/modules/api';
import { buildLeadSnapshot } from '../../features/ai/record';
import { AiAssistCard } from '../../components/ai/AiAssistCard';
import { ReminderLauncher } from '../../components/reminders/ReminderLauncher';
import { WhatsAppLauncher } from '../../components/whatsapp/WhatsAppLauncher';
import { MailLauncher } from '../../components/mail/MailPanel';
import { RecordCalls } from '../../components/calls/RecordCalls';
import type { WhatsAppTarget } from '../../features/whatsapp/types';
import type { MailTarget } from '../../features/mail/types';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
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
  PlusIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function LeadDetailPage({ tenantRole }: { tenantRole: string | null }) {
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
  const assignOwner = useAssignLeadOwnerMutation();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [convertPanelOpen, setConvertPanelOpen] = useState(false);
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
  const customFields = fieldsForEntity(customFieldsQuery.data ?? [], 'lead');
  const ownerEmail = lead.owner_id
    ? ((teamQuery.data ?? []).find((member) => member.user_id === lead.owner_id)?.email ?? null)
    : null;
  const canAssign =
    (tenantRole === 'owner' || tenantRole === 'admin' || tenantRole === 'sales') &&
    distributionQuery.data?.enabled === true;
  const leadActivities = (activitiesQuery.data ?? []).filter((a) => a.lead_id === lead.id);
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

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteLead.mutateAsync(lead.id);
      notify(ar.common.toastDeleted);
      navigate('/leads', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error));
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
      notify(ar.common.toastLeadConverted);
      navigate(`/contacts/${contactId}`);
    } catch (error) {
      setActionError(mapErrorToArabic(error));
    }
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/leads"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.leads.backToList}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {lead.converted_contact_id ? (
            <Link
              to={`/contacts/${lead.converted_contact_id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <CheckIcon />
              <span>{ar.leads.viewConvertedContact}</span>
            </Link>
          ) : (
            <Button
              size="sm"
              onClick={() => {
                setDealTitle(lead.company_name ? `${lead.company_name} — ${lead.name}` : lead.name);
                setDealAmountEgp(minorToEgpInput(lead.amount_minor));
                setConvertPanelOpen((prev) => !prev);
              }}
            >
              <ConvertIcon />
              {ar.leads.convertAction}
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={() => navigate(`/leads/${lead.id}/edit`)}>
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
          <ReminderLauncher kind="lead" recordId={lead.id} recordName={lead.name} />
          <WhatsAppLauncher
            target={whatsappTarget}
            aiRecord={buildLeadSnapshot(lead, activitiesQuery.data ?? [])}
          />
          {isEnabled('email') ? <MailLauncher target={mailTarget} /> : null}
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <AiAssistCard record={buildLeadSnapshot(lead, activitiesQuery.data ?? [])} />

      <RecordCalls
        target={{ kind: 'lead', id: lead.id, tenantId: lead.tenant_id, name: lead.name }}
      />

      {/* Spring-Animated Conversion Panel */}
      {convertPanelOpen && !lead.converted_contact_id ? (
        <div className="crm-card animate-popover-in rounded-xl border-blue-200 bg-blue-50/30 p-5 space-y-4">
          <h3 className="text-sm font-bold text-blue-700">{ar.leads.convertTitle}</h3>

          <div className="space-y-2.5 text-xs text-slate-700">
            {lead.company_name ? (
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createCompany}
                  onChange={(e) => setCreateCompany(e.target.checked)}
                  className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white checked:border-blue-600 checked:bg-blue-600 transition-colors"
                />
                <span className="font-medium">
                  {ar.leads.convertCreateCompany} ({lead.company_name})
                </span>
              </label>
            ) : null}

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={createDeal}
                onChange={(e) => setCreateDeal(e.target.checked)}
                className="h-4 w-4 appearance-none rounded border border-slate-300 bg-white checked:border-blue-600 checked:bg-blue-600 transition-colors"
              />
              <span className="font-medium">{ar.leads.convertCreateDeal}</span>
            </label>
          </div>

          {createDeal ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <Input
                label={ar.leads.convertDealTitleLabel}
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
              />
              <Input
                label={ar.leads.convertDealAmountLabel}
                type="number"
                dir="ltr"
                suffix={ar.common.egpUnit}
                value={dealAmountEgp}
                onChange={(e) => setDealAmountEgp(e.target.value)}
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setConvertPanelOpen(false)}>
              {ar.common.cancel}
            </Button>
            <Button size="sm" disabled={convertLead.isPending} onClick={() => void handleConvert()}>
              {ar.leads.convertConfirmButton}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="crm-card animate-card-rise lg:col-span-2 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-base font-bold text-blue-600">
                {lead.name.slice(0, 1)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{lead.name}</h2>
                  <PriorityBadge priority={lead.priority} />
                </div>
                <p className="text-xs text-slate-500">
                  {[lead.job_title, lead.company_name].filter(Boolean).join(' • ') ||
                    formatSourceLabel(lead.source)}
                </p>
              </div>
            </div>

            <div className="w-44">
              <SearchableSelect
                size="sm"
                value={lead.status}
                options={LEAD_STATUS_OPTIONS}
                onChange={(next) => {
                  updateLead.mutate({ id: lead.id, patch: { status: next } });
                  notify(ar.common.toastStatusUpdated);
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lead.phone ? (
              <a
                href={`tel:${lead.phone}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700"
              >
                <PhoneIcon />
                <span dir="ltr">{lead.phone}</span>
              </a>
            ) : null}
            {lead.email ? (
              <a
                href={`mailto:${lead.email}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <MailIcon />
                <span dir="ltr">{lead.email}</span>
              </a>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-slate-100 pt-4">
            <div className="space-y-1">
              <p className="text-slate-400">{ar.leads.expectedAmountLabel}</p>
              <p className="text-sm font-bold text-blue-600 tabular-nums">
                {lead.amount_minor ? formatMoneyEGP(lead.amount_minor) : '—'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.leads.sourceLabel}</p>
              <p className="font-medium text-slate-800">{formatSourceLabel(lead.source)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.leads.cityLabel}</p>
              <p className="font-medium text-slate-800">{formatCityLabel(lead.city)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.leads.nextFollowUpLabel}</p>
              <p className="font-medium text-slate-800">
                {formatCairoDateTime(lead.next_follow_up_at)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.common.createdAt}</p>
              <p className="text-slate-600">{formatCairoDateTime(lead.created_at)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-slate-100 pt-4">
            <div className="space-y-1">
              <p className="text-slate-400">{ar.leads.ownerLabel}</p>
              <p className="font-medium text-slate-800">
                {ownerEmail ? <span dir="ltr">{ownerEmail}</span> : ar.leads.unassignedOwner}
              </p>
            </div>
            {canAssign ? (
              <div className="flex items-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={assignOwner.isPending}
                  onClick={() =>
                    assignOwner.mutate(lead.id, {
                      onSuccess: (member) => {
                        const email = member
                          ? ((teamQuery.data ?? []).find((row) => row.user_id === member)?.email ??
                            null)
                          : null;
                        notify(
                          email
                            ? fillTemplate(ar.distribution.assignToast, { member: email })
                            : ar.distribution.emptyRotation
                        );
                      },
                    })
                  }
                >
                  {ar.distribution.assignButton}
                </Button>
              </div>
            ) : null}
          </div>

          <CustomFieldValues
            fields={customFields}
            rows={customValuesQuery.data ?? []}
            recordId={lead.id}
          />

          {lead.notes ? (
            <div className="border-t border-slate-100 pt-4 space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{ar.leads.notesLabel}</p>
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                {lead.notes}
              </p>
            </div>
          ) : null}
        </div>

        {/* Lead Timeline */}
        <div className="crm-card animate-card-rise stagger-2 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{ar.leads.timelineTitle}</h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/activities/new?leadId=${lead.id}`)}
            >
              <PlusIcon />
              {ar.leads.logActivityButton}
            </Button>
          </div>

          {leadActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{ar.activities.empty}</p>
          ) : (
            <div className="space-y-3">
              {leadActivities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 space-y-1 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-blue-600">
                      {formatActivityKind(act.kind)}
                    </span>
                    <span>{formatCairoDateTime(act.due_at ?? act.created_at)}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800">{act.subject}</p>
                  {act.description ? (
                    <p className="text-xs text-slate-500">{act.description}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title={ar.leads.deleteConfirmTitle}
        message={ar.leads.deleteConfirmMessage}
        isPending={deleteLead.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
