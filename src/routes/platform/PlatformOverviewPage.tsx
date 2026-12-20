import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { usePlansQuery, usePlatformTenantsQuery } from '../../features/subscription/queries';
import { useRejectSubscriptionRequestMutation } from '../../features/subscription/mutations';
import {
  countByStatus,
  monthlyRecurringMinor,
  planMix,
  signupSeries,
  upcomingEnds,
} from '../../features/platform/metrics';
import { intervalLabel, planName, statusLabel } from '../../features/subscription/labels';
import { SubscriptionStatusBadge } from '../../features/subscription/StatusBadge';
import type { PlatformTenant } from '../../features/platform/types';
import { ActivationPanel } from '../../components/platform/ActivationPanel';
import { ActivationRequestsCard } from '../../components/platform/ActivationRequestsCard';
import { BarChart } from '../../components/ui/BarChart';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateView';
import { useToast } from '../../components/ui/useToast';

const SIGNUP_MONTHS = 6;
const RENEWAL_DAYS = 30;

function KpiCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="crm-card animate-card-rise rounded-xl p-4">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="crm-card animate-card-rise rounded-xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle ? <p className="text-[11px] text-slate-400">{subtitle}</p> : null}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function PlatformOverviewPage() {
  const tenantsQuery = usePlatformTenantsQuery(true);
  const plansQuery = usePlansQuery();
  const rejectRequest = useRejectSubscriptionRequestMutation();
  const { notify } = useToast();

  const [selected, setSelected] = useState<PlatformTenant | null>(null);
  const [rejecting, setRejecting] = useState<PlatformTenant | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (tenantsQuery.isLoading || plansQuery.isLoading) return <LoadingState />;
  if (tenantsQuery.isError) {
    if (isPermissionError(tenantsQuery.error)) {
      return <ErrorState message={mapErrorToArabic(tenantsQuery.error)} />;
    }
    return (
      <ErrorState
        message={mapErrorToArabic(tenantsQuery.error)}
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const tenants = tenantsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const counts = countByStatus(tenants);
  const mrr = monthlyRecurringMinor(tenants, plans);
  const signups = signupSeries(tenants, SIGNUP_MONTHS);
  const renewals = upcomingEnds(tenants, RENEWAL_DAYS);
  const mix = planMix(tenants, plans);
  const pending = tenants.filter((tenant) => tenant.pending_request_id);
  const mixTotal = Math.max(1, counts.total);

  async function reject() {
    if (!rejecting?.pending_request_id) return;
    setActionError(null);
    try {
      await rejectRequest.mutateAsync({ requestId: rejecting.pending_request_id, note: '' });
      notify(ar.platform.rejectSuccess);
      setRejecting(null);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setRejecting(null);
    }
  }

  return (
    <div className="space-y-4">
      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={ar.platform.kpiTenants}
          value={String(counts.total)}
          hint={fillTemplate(ar.platform.kpiTenantsHint, {
            trial: counts.trialing,
            active: counts.active,
          })}
        />
        <KpiCard
          label={ar.platform.kpiActive}
          value={String(counts.active)}
          hint={fillTemplate(ar.platform.kpiActiveHint, { count: counts.past_due })}
        />
        <KpiCard
          label={ar.platform.kpiMrr}
          value={formatMoneyEGP(mrr)}
          hint={ar.platform.kpiMrrHint}
        />
        <KpiCard
          label={ar.platform.kpiPending}
          value={String(pending.length)}
          hint={pending.length > 0 ? ar.platform.kpiPendingHint : ar.platform.kpiPendingNone}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionCard
            title={ar.platform.signupsTitle}
            subtitle={fillTemplate(ar.platform.signupsSubtitle, { months: SIGNUP_MONTHS })}
          >
            <BarChart
              points={signups}
              formatValue={(value) => String(value)}
              emptyLabel={ar.platform.signupsEmpty}
              ariaLabel={fillTemplate(ar.platform.signupsAria, { months: SIGNUP_MONTHS })}
            />
          </SectionCard>
        </div>

        <SectionCard title={ar.platform.statusMixTitle}>
          <div className="space-y-2.5">
            {(['active', 'trialing', 'past_due', 'expired', 'canceled'] as const).map((status) => {
              const value = counts[status];
              return (
                <div key={status} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-xs text-slate-600">
                    {statusLabel(status)}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${Math.round((value / mixTotal) * 100)}%` }}
                    />
                  </div>
                  <span className="w-6 text-end text-xs tabular-nums text-slate-500">{value}</span>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <div className="lg:col-span-2">
          <SectionCard
            title={ar.platform.renewalsTitle}
            subtitle={fillTemplate(ar.platform.renewalsSubtitle, { days: RENEWAL_DAYS })}
          >
            {renewals.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-6 text-center text-[11px] text-slate-400">
                {fillTemplate(ar.platform.renewalsEmpty, { days: RENEWAL_DAYS })}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {renewals.map(({ tenant, endsAt }) => (
                  <li
                    key={tenant.tenant_id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/platform/tenants/${tenant.tenant_id}`}
                        className="block truncate text-xs font-semibold text-slate-800 hover:text-blue-700"
                      >
                        {tenant.name}
                      </Link>
                      <p className="truncate text-[11px] text-slate-400">
                        {planName(tenant.plan_code)} ·{' '}
                        {fillTemplate(ar.platform.renewalsEndsOn, {
                          date: formatCairoDate(endsAt),
                        })}
                      </p>
                    </div>
                    <SubscriptionStatusBadge status={tenant.effective_status} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <SectionCard title={ar.platform.planMixTitle}>
          <div className="space-y-2.5">
            {mix.map((entry) => (
              <div key={entry.code} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-xs text-slate-600">{planName(entry.code)}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.round((entry.count / mixTotal) * 100)}%` }}
                  />
                </div>
                <span className="w-6 text-end text-xs tabular-nums text-slate-500">
                  {entry.count}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={ar.platform.requestsTitle}>
        {pending.length === 0 ? (
          <EmptyState message={ar.platform.requestsEmpty} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {pending.map((tenant) => (
              <li
                key={tenant.tenant_id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800">{tenant.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {fillTemplate(ar.platform.pendingBannerLine, {
                      plan: planName(tenant.pending_plan_code ?? ''),
                      interval: intervalLabel(tenant.pending_billing_interval ?? 'month'),
                      date: formatCairoDateTime(tenant.pending_requested_at),
                    })}
                  </p>
                  {tenant.pending_note ? (
                    <p className="mt-0.5 text-[11px] text-slate-400">{tenant.pending_note}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => setSelected(tenant)}>
                    {ar.platform.approveButton}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setRejecting(tenant)}>
                    {ar.platform.rejectButton}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* The other end of «اطلب التفعيل» on the customer's integrations screen. */}
      <ActivationRequestsCard />

      {selected ? (
        <ActivationPanel
          key={selected.tenant_id}
          tenant={selected}
          plans={plans.filter((plan) => plan.is_active)}
          mode="activate"
          onClose={() => setSelected(null)}
        />
      ) : null}

      <ConfirmDialog
        open={rejecting !== null}
        title={ar.platform.rejectConfirmTitle}
        message={ar.platform.rejectConfirmMessage}
        confirmLabel={ar.platform.rejectButton}
        isPending={rejectRequest.isPending}
        onConfirm={() => void reject()}
        onCancel={() => setRejecting(null)}
      />
    </div>
  );
}
