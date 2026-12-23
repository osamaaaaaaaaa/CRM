import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  formatCairoDate,
  formatCairoDateTime,
  formatMoneyEGP,
  formatPercent,
} from '../../lib/format';
import { useDealCommissionQuery } from '../../features/commissions/queries';
import { formatRateBp } from '../../features/commissions/split';
import { useDealQuery, useStagesQuery } from '../../features/deals/queries';
import { useDeleteDealMutation, useUpdateDealMutation } from '../../features/deals/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { useUnitQuery } from '../../features/units/queries';
import { useProjectQuery } from '../../features/projects/queries';
import { useBrokersQuery } from '../../features/brokers/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { canWriteFollowUp } from '../../features/activities/permissions';
import { FollowUpLog } from '../../components/activities/FollowUpLog';
import { useTenantModules } from '../../features/modules/api';
import { buildDealSnapshot } from '../../features/ai/record';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import { AiAssistCard } from '../../components/ai/AiAssistCard';
import { MatchPanel } from '../../components/matching/MatchPanel';
import { RecordCalls } from '../../components/calls/RecordCalls';
import { ReminderLauncher } from '../../components/reminders/ReminderLauncher';
import { PaymentPlanCard } from '../../components/deals/PaymentPlanCard';
import { DealChainCard } from '../../components/deals/DealChainCard';
import { WhatsAppLauncher } from '../../components/whatsapp/WhatsAppLauncher';
import type { WhatsAppTarget } from '../../features/whatsapp/types';
import { getStageDotClass, PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import {
  ArrowBackIcon,
  EditIcon,
  InvoicesIcon,
  QuotationsIcon,
  TrashIcon,
} from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function DealDetailPage({
  tenantRole,
  currentUserId,
}: {
  tenantRole: string | null;
  currentUserId: string | null;
}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const dealQuery = useDealQuery(id);
  const stagesQuery = useStagesQuery();
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const leadsQuery = useLeadsQuery();
  const activitiesQuery = useActivitiesQuery();
  const { isEnabled } = useTenantModules();

  const updateDeal = useUpdateDealMutation();
  const deleteDeal = useDeleteDealMutation();
  const { run: runAutomations } = useAutomationRunner();

  const commissionQuery = useDealCommissionQuery(id);
  // The unit and the broker are part of what the deal is, not only what its form asks for.
  // They are read here so the page shows the same fields the form writes.
  const unitQuery = useUnitQuery(dealQuery.data?.unit_id ?? undefined);
  const projectQuery = useProjectQuery(unitQuery.data?.project_id);
  const brokersQuery = useBrokersQuery();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Only the deal itself gates the page. Waiting for the stage list as well held the whole
  // record on «جاري التحميل...» for as long as that second read took.
  if (dealQuery.isLoading) return <LoadingState />;
  if (dealQuery.isError) {
    if (isPermissionError(dealQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(dealQuery.error)}
        onRetry={() => void dealQuery.refetch()}
      />
    );
  }
  if (!dealQuery.data) return <NoPermissionState />;

  const deal = dealQuery.data;
  const stages = stagesQuery.data ?? [];
  const currentStage = stages.find((s) => s.id === deal.stage_id);
  const company = (companiesQuery.data ?? []).find((c) => c.id === deal.company_id);
  const contact = (contactsQuery.data ?? []).find((c) => c.id === deal.contact_id);
  const lead = (leadsQuery.data ?? []).find((l) => l.id === deal.lead_id);
  const unit = unitQuery.data ?? null;
  const project = projectQuery.data ?? null;
  const broker = (brokersQuery.data ?? []).find((row) => row.id === deal.broker_id) ?? null;
  // Whichever way the broker is paid: a percentage of the deal, or a fixed amount. The deal
  // holds one of the two, never both.
  const brokerCommission =
    deal.broker_commission_type === 'amount'
      ? deal.broker_commission_minor === null
        ? null
        : formatMoneyEGP(deal.broker_commission_minor)
      : deal.broker_commission_percent === null
        ? null
        : formatPercent(deal.broker_commission_percent);
  const whatsappTarget: WhatsAppTarget = {
    kind: 'deal',
    recordId: deal.id,
    recordName: deal.title,
    customerName: contact?.name ?? company?.name ?? deal.title,
    amountMinor: deal.amount_minor,
    invoiceNumber: null,
    dueDate: deal.expected_close_date,
    paid: false,
    phones: [contact?.whatsapp, contact?.phone, lead?.whatsapp, lead?.phone, company?.phone],
    leadId: deal.lead_id,
    dealId: deal.id,
    contactId: deal.contact_id,
    companyId: deal.company_id,
  };

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteDeal.mutateAsync(deal.id);
      notify(t.common.toastDeleted);
      navigate('/deals', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setDeleteOpen(false);
    }
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/deals"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.deals.backToDeals}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const params = new URLSearchParams({ dealId: deal.id });
              if (deal.company_id) params.set('companyId', deal.company_id);
              if (deal.contact_id) params.set('contactId', deal.contact_id);
              navigate(`/quotations/new?${params.toString()}`);
            }}
          >
            <QuotationsIcon />
            {t.quotations.addButton}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const params = new URLSearchParams({ dealId: deal.id });
              if (deal.company_id) params.set('companyId', deal.company_id);
              if (deal.contact_id) params.set('contactId', deal.contact_id);
              navigate(`/invoices/new?${params.toString()}`);
            }}
          >
            <InvoicesIcon />
            {t.invoices.addButton}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`/deals/${deal.id}/edit`)}>
            <EditIcon />
            {t.common.edit}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {t.common.delete}
          </Button>
          <ReminderLauncher kind="deal" recordId={deal.id} recordName={deal.title} />
          <WhatsAppLauncher
            target={whatsappTarget}
            aiRecord={buildDealSnapshot(deal, currentStage, activitiesQuery.data ?? [])}
          />
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      {/* Identity, value and state first: what the deal is, what it is worth, where it stands. */}
      <div className="crm-card animate-card-rise rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{deal.title}</h2>
              <PriorityBadge priority={deal.priority} />
            </div>
            <p className="text-xs text-slate-500">
              {currentStage?.name} ({t.deals.probabilityPrefix}: {currentStage?.probability ?? 0}
              %)
            </p>
          </div>
          <p className="text-2xl font-bold text-blue-600 tabular-nums whitespace-nowrap">
            {formatMoneyEGP(deal.amount_minor)}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.companyLabel}</p>
            {company ? (
              <Link
                to={`/companies/${company.id}`}
                className="text-blue-600 font-semibold hover:underline"
              >
                {company.name}
              </Link>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.contactLabel}</p>
            {contact ? (
              <Link
                to={`/contacts/${contact.id}`}
                className="text-blue-600 font-semibold hover:underline"
              >
                {contact.name}
              </Link>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.unitLabel}</p>
            {unit ? (
              <p className="font-medium text-slate-800">
                <Link
                  to={`/units/${unit.id}`}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  {unit.code}
                </Link>
                {project ? <span className="text-slate-500"> · {project.name}</span> : null}
              </p>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.brokerLabel}</p>
            {broker ? (
              <p className="font-medium text-slate-800">
                {broker.name}
                {broker.company_name ? (
                  <span className="text-slate-500"> · {broker.company_name}</span>
                ) : null}
              </p>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.brokerCommissionLabel}</p>
            <p className="font-medium text-slate-800">{brokerCommission ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.deals.expectedCloseLabel}</p>
            <p className="font-medium text-slate-800">
              {formatCairoDate(deal.expected_close_date)}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-400">{t.common.createdAt}</p>
            <p className="text-slate-600">{formatCairoDateTime(deal.created_at)}</p>
          </div>
        </div>

        {deal.notes ? (
          <div className="border-t border-slate-100 pt-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">{t.deals.notesLabel}</p>
            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
              {deal.notes}
            </p>
          </div>
        ) : null}
      </div>

      {/* Where the deal stands: one click moves it, and the stage row says so. */}
      <div className="crm-card animate-card-rise rounded-xl p-4 space-y-3">
        <p className="text-xs font-bold text-slate-500">{t.deals.stageProgressTitle}</p>
        <div className="flex flex-wrap gap-2">
          {stages.map((st) => {
            const isCurrent = st.id === deal.stage_id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  void (async () => {
                    await updateDeal.mutateAsync({ id: deal.id, patch: { stage_id: st.id } });
                    notify(t.common.toastStageMoved);
                    // A stage move is exactly the event a rule waits for.
                    void runAutomations();
                  })();
                }}
                className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs transition-all active:scale-95 cursor-pointer ${
                  isCurrent
                    ? 'border-blue-600 bg-blue-600 text-white font-semibold shadow-sm shadow-blue-600/20'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:bg-white hover:text-blue-700'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isCurrent ? 'bg-white' : getStageDotClass(st.color)
                  }`}
                />
                <span>{st.name}</span>
                <span className="text-[11px] opacity-80 tabular-nums">{st.probability}%</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* What the deal is made of: the money behind it and the documents it produced. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <DealChainCard dealId={deal.id} />
        <PaymentPlanCard dealId={deal.id} />
      </div>

      {/* Tools come after the record: nothing here is the reason the page was opened. */}
      <div className="space-y-3 pt-1">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">{t.deals.toolsTitle}</h3>
          <p className="text-xs text-slate-500">{t.deals.toolsHint}</p>
        </div>
        {isEnabled('units') ? (
          <MatchPanel
            kind="deal"
            recordId={deal.id}
            customerName={contact?.name ?? deal.title}
            phones={[
              contact?.whatsapp,
              contact?.phone,
              lead?.whatsapp,
              lead?.phone,
              company?.phone,
            ]}
            leadId={deal.lead_id}
            dealId={deal.id}
            contactId={deal.contact_id}
            companyId={deal.company_id}
          />
        ) : null}
        <AiAssistCard record={buildDealSnapshot(deal, currentStage, activitiesQuery.data ?? [])} />
        <RecordCalls
          target={{ kind: 'deal', id: deal.id, tenantId: deal.tenant_id, name: deal.title }}
        />
        <FollowUpLog
          kind="deal"
          recordId={deal.id}
          title={t.contacts.linkedActivitiesTitle}
          fullLogHref={`/activities/new?dealId=${deal.id}`}
          canWrite={canWriteFollowUp(tenantRole)}
          currentUserId={currentUserId}
        />
      </div>

      {commissionQuery.data ? (
        <section className="crm-card rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">{t.deals.commissionSection}</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatMoneyEGP(commissionQuery.data.expected_minor)}
                {' · '}
                {t.commissions.statuses[commissionQuery.data.status as 'expected' | 'due' | 'paid']}
                {' · '}
                {t.commissions.rateLabel}: {formatRateBp(commissionQuery.data.rate_bp)}
              </p>
            </div>
            <Link
              to={`/commissions?focus=${commissionQuery.data.id}`}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              {t.commissions.sheetEditTitle}
            </Link>
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title={t.deals.deleteConfirmTitle}
        message={t.deals.deleteConfirmMessage}
        isPending={deleteDeal.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
