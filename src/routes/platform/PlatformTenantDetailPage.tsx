import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { usePlansQuery, usePlatformTenantsQuery } from '../../features/subscription/queries';
import {
  useRejectSubscriptionRequestMutation,
  useSetSubscriptionStatusMutation,
} from '../../features/subscription/mutations';
import { useResumeSubscriptionMutation } from '../../features/platform/mutations';
import { useTenantActivityQuery, useTenantBillingQuery } from '../../features/platform/queries';
import {
  intervalLabel,
  paymentMethodLabel,
  planName,
  statusLabel,
} from '../../features/subscription/labels';
import { SubscriptionStatusBadge } from '../../features/subscription/StatusBadge';
import { ActivationPanel, type ActivationMode } from '../../components/platform/ActivationPanel';
import { UsageBar } from '../../components/platform/UsageBar';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';
import { useToast } from '../../components/ui/useToast';

type ConfirmKind = 'suspend' | 'resume' | 'reject';

export function PlatformTenantDetailPage() {
  const { tenantId } = useParams();
  const tenantsQuery = usePlatformTenantsQuery(true);
  const plansQuery = usePlansQuery();
  const activityQuery = useTenantActivityQuery(true);
  const billingQuery = useTenantBillingQuery(true);
  const setStatus = useSetSubscriptionStatusMutation();
  const resume = useResumeSubscriptionMutation();
  const rejectRequest = useRejectSubscriptionRequestMutation();
  const { notify } = useToast();

  const [panel, setPanel] = useState<ActivationMode | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (tenantsQuery.isLoading || plansQuery.isLoading) return <LoadingState />;
  if (tenantsQuery.isError) {
    if (isPermissionError(tenantsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(tenantsQuery.error)}
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const tenant = (tenantsQuery.data ?? []).find((row) => row.tenant_id === tenantId) ?? null;
  const plans = (plansQuery.data ?? []).filter((plan) => plan.is_active);
  const billing = (billingQuery.data ?? []).find((row) => row.tenant_id === tenantId) ?? null;
  const activity = (activityQuery.data ?? []).find((row) => row.tenant_id === tenantId) ?? null;
  const billingAvailable = !billingQuery.isError;
  const activityUnavailable = activityQuery.isError;

  if (!tenant) {
    return (
      <div className="space-y-4">
        <BackLink />
        <EmptyState message={t.platform.tenantNotFound} />
      </div>
    );
  }

  const suspended = tenant.effective_status === 'canceled';

  async function confirmAction() {
    if (!confirm || !tenant) return;
    setActionError(null);
    try {
      if (confirm === 'suspend') {
        await setStatus.mutateAsync({ tenantId: tenant.tenant_id, status: 'canceled', note: '' });
        notify(t.platform.suspendSuccess);
      } else if (confirm === 'resume') {
        await resume.mutateAsync({ tenantId: tenant.tenant_id, note: '' });
        notify(t.platform.resumeSuccess);
      } else if (tenant.pending_request_id) {
        await rejectRequest.mutateAsync({ requestId: tenant.pending_request_id, note: '' });
        notify(t.platform.rejectSuccess);
      }
      setConfirm(null);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
      setConfirm(null);
    }
  }

  return (
    <div className="space-y-4">
      <BackLink />

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">{tenant.name}</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {tenant.slug} · {t.platform.createdRow} {formatCairoDate(tenant.created_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
              {planName(tenant.plan_code)} · {intervalLabel(tenant.billing_interval)}
            </span>
            <SubscriptionStatusBadge status={tenant.effective_status} />
          </div>
        </div>
      </div>

      {tenant.pending_request_id ? (
        <div className="crm-card animate-card-rise flex flex-wrap items-center justify-between gap-3 rounded-xl border-amber-200 bg-amber-50/60 p-4">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-900">{t.platform.pendingBannerTitle}</p>
            <p className="mt-0.5 text-[11px] text-amber-800">
              {fillTemplate(t.platform.pendingBannerLine, {
                plan: planName(tenant.pending_plan_code ?? ''),
                interval: intervalLabel(tenant.pending_billing_interval ?? 'month'),
                date: formatCairoDateTime(tenant.pending_requested_at),
              })}
            </p>
            {tenant.pending_note ? (
              <p className="mt-0.5 text-[11px] text-amber-700">{tenant.pending_note}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setPanel('activate')}>
              {t.platform.approveButton}
            </Button>
            <Button size="sm" variant="danger" onClick={() => setConfirm('reject')}>
              {t.platform.rejectButton}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="crm-card animate-card-rise rounded-xl p-5 lg:col-span-2">
          <h4 className="text-sm font-bold text-slate-900">{t.platform.factsTitle}</h4>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Fact label={t.platform.planRow}>{planName(tenant.plan_code)}</Fact>
            <Fact label={t.platform.intervalRow}>{intervalLabel(tenant.billing_interval)}</Fact>
            <Fact label={t.platform.statusRow}>{statusLabel(tenant.effective_status)}</Fact>
            <Fact label={t.platform.periodEndRow}>
              {formatCairoDate(tenant.current_period_end)}
            </Fact>
            <Fact label={t.platform.trialEndRow}>{formatCairoDate(tenant.trial_ends_at)}</Fact>
            <Fact label={t.platform.activityRow}>
              {activityUnavailable
                ? t.platform.lastActivityUnavailable
                : activity?.last_activity_at
                  ? formatCairoDate(activity.last_activity_at)
                  : t.platform.lastActivityNone}
            </Fact>
          </dl>
        </div>

        <div className="crm-card animate-card-rise space-y-3 rounded-xl p-5">
          <h4 className="text-sm font-bold text-slate-900">{t.platform.actionsTitle}</h4>
          <div className="flex flex-col gap-2">
            <Button size="sm" onClick={() => setPanel('activate')}>
              {t.platform.changePlanButton}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!billingAvailable}
              onClick={() => setPanel('extend')}
            >
              {t.platform.extendButton}
            </Button>
            {suspended ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!billingAvailable}
                onClick={() => setConfirm('resume')}
              >
                {t.platform.resumeButton}
              </Button>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setConfirm('suspend')}>
                {t.platform.suspendButton}
              </Button>
            )}
          </div>
          {!billingAvailable ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              {t.platform.billingUnavailable}
            </p>
          ) : null}
        </div>

        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <h4 className="text-sm font-bold text-slate-900">{t.subscription.usageTitle}</h4>
          <UsageBar
            label={t.subscription.usersUsage}
            used={tenant.used_users}
            limit={tenant.max_users}
          />
          <UsageBar
            label={t.subscription.leadsUsage}
            used={tenant.used_leads}
            limit={tenant.max_leads}
          />
        </div>

        <div className="crm-card animate-card-rise rounded-xl p-5 lg:col-span-2">
          <h4 className="text-sm font-bold text-slate-900">{t.platform.paymentTitle}</h4>
          {!billingAvailable ? (
            <p className="mt-2 text-[11px] text-slate-400">{t.platform.billingUnavailable}</p>
          ) : !billing ? (
            <p className="mt-2 text-[11px] text-slate-400">{t.platform.paymentNone}</p>
          ) : (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact label={t.platform.paymentAmount}>
                {billing.amount_minor === null ? '—' : formatMoneyEGP(billing.amount_minor)}
              </Fact>
              <Fact label={t.platform.paymentMethod}>
                {paymentMethodLabel(billing.payment_method)}
              </Fact>
              <Fact label={t.platform.paymentReference}>{billing.payment_reference ?? '—'}</Fact>
              <Fact label={t.platform.paymentActivatedAt}>
                {formatCairoDateTime(billing.activated_at)}
              </Fact>
              <Fact label={t.platform.paymentNote}>{billing.notes ?? '—'}</Fact>
            </dl>
          )}
        </div>
      </div>

      {panel ? (
        <ActivationPanel
          key={`${tenant.tenant_id}-${panel}`}
          tenant={tenant}
          plans={plans}
          mode={panel}
          onClose={() => setPanel(null)}
        />
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm === 'suspend'
            ? t.platform.suspendConfirmTitle
            : confirm === 'resume'
              ? t.platform.resumeConfirmTitle
              : t.platform.rejectConfirmTitle
        }
        message={
          confirm === 'suspend'
            ? t.platform.suspendConfirmMessage
            : confirm === 'resume'
              ? t.platform.resumeConfirmMessage
              : t.platform.rejectConfirmMessage
        }
        confirmLabel={
          confirm === 'suspend'
            ? t.platform.suspendButton
            : confirm === 'resume'
              ? t.platform.resumeButton
              : t.platform.rejectButton
        }
        isPending={setStatus.isPending || resume.isPending || rejectRequest.isPending}
        onConfirm={() => void confirmAction()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/platform/tenants"
      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-blue-700"
    >
      <span aria-hidden className="rtl:-scale-x-100">
        ←
      </span>
      {t.platform.backToTenants}
    </Link>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-400">{label}</dt>
      <dd className="truncate text-xs font-medium text-slate-700">{children}</dd>
    </div>
  );
}
