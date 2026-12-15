import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatActivityKind } from '../../lib/options';
import { useDealQuery, useStagesQuery } from '../../features/deals/queries';
import { useDeleteDealMutation, useUpdateDealMutation } from '../../features/deals/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { getStageDotClass, PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon, EditIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const dealQuery = useDealQuery(id);
  const stagesQuery = useStagesQuery();
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const activitiesQuery = useActivitiesQuery();

  const updateDeal = useUpdateDealMutation();
  const deleteDeal = useDeleteDealMutation();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (dealQuery.isLoading || stagesQuery.isLoading) return <LoadingState />;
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
  const dealActivities = (activitiesQuery.data ?? []).filter((a) => a.deal_id === deal.id);

  async function handleDelete() {
    setActionError(null);
    try {
      await deleteDeal.mutateAsync(deal.id);
      notify(ar.common.toastDeleted);
      navigate('/deals', { replace: true });
    } catch (error) {
      setActionError(mapErrorToArabic(error));
      setDeleteOpen(false);
    }
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/deals"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.deals.backToDeals}</span>
        </Link>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/deals/${deal.id}/edit`)}>
            <EditIcon />
            {ar.common.edit}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            <TrashIcon />
            {ar.common.delete}
          </Button>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      {/* Interactive Stage Stepper */}
      <div className="crm-card animate-card-rise rounded-xl p-4 space-y-3">
        <p className="text-xs font-bold text-slate-500">{ar.deals.stageProgressTitle}</p>
        <div className="flex flex-wrap gap-2">
          {stages.map((st) => {
            const isCurrent = st.id === deal.stage_id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  updateDeal.mutate({ id: deal.id, patch: { stage_id: st.id } });
                  notify(ar.common.toastStageMoved);
                }}
                className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs transition-all active:scale-95 cursor-pointer ${
                  isCurrent
                    ? 'border-indigo-600 bg-indigo-600 text-white font-semibold shadow-sm shadow-indigo-600/20'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:bg-white hover:text-indigo-700'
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="crm-card animate-card-rise stagger-1 lg:col-span-2 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{deal.title}</h2>
                <PriorityBadge priority={deal.priority} />
              </div>
              <p className="text-xs text-slate-500">
                {currentStage?.name} ({ar.deals.probabilityPrefix}: {currentStage?.probability ?? 0}
                %)
              </p>
            </div>
            <p className="text-2xl font-bold text-indigo-600 tabular-nums whitespace-nowrap">
              {formatMoneyEGP(deal.amount_minor)}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <p className="text-slate-400">{ar.deals.companyLabel}</p>
              {company ? (
                <Link
                  to={`/companies/${company.id}`}
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  {company.name}
                </Link>
              ) : (
                <p className="text-slate-400">—</p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.deals.contactLabel}</p>
              {contact ? (
                <Link
                  to={`/contacts/${contact.id}`}
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  {contact.name}
                </Link>
              ) : (
                <p className="text-slate-400">—</p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.deals.expectedCloseLabel}</p>
              <p className="font-medium text-slate-800">
                {formatCairoDate(deal.expected_close_date)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">{ar.common.createdAt}</p>
              <p className="text-slate-600">{formatCairoDateTime(deal.created_at)}</p>
            </div>
          </div>

          {deal.notes ? (
            <div className="border-t border-slate-100 pt-4 space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">{ar.deals.notesLabel}</p>
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                {deal.notes}
              </p>
            </div>
          ) : null}
        </div>

        {/* Deal Timeline */}
        <div className="crm-card animate-card-rise stagger-2 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {ar.contacts.linkedActivitiesTitle}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/activities/new?dealId=${deal.id}`)}
            >
              <PlusIcon />
              {ar.leads.logActivityButton}
            </Button>
          </div>

          {dealActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{ar.activities.empty}</p>
          ) : (
            <div className="space-y-3">
              {dealActivities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-indigo-600">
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
        title={ar.deals.deleteConfirmTitle}
        message={ar.deals.deleteConfirmMessage}
        isPending={deleteDeal.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </section>
  );
}
