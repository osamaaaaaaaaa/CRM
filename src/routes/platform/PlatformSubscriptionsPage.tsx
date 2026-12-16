import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import {
  formatCairoDate,
  formatCairoDateTime,
  formatMoneyEGP,
  parseEgpToMinor,
} from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  usePlansQuery,
  usePlatformAdminQuery,
  usePlatformTenantsQuery,
} from '../../features/subscription/queries';
import {
  useActivateSubscriptionMutation,
  useRejectSubscriptionRequestMutation,
  useSavePlanMutation,
  useSetSubscriptionStatusMutation,
} from '../../features/subscription/mutations';
import { SubscriptionStatusBadge } from '../../features/subscription/StatusBadge';
import { intervalLabel, planName, planTagline } from '../../features/subscription/labels';
import {
  isBillingInterval,
  isPaymentMethod,
  isPlanCode,
  planPriceMinor,
  type Plan,
  type PlatformTenant,
} from '../../features/subscription/types';
import { isBusinessType } from '../../features/modules/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function businessLabel(value: string): string {
  return isBusinessType(value) ? ar.businessTypes[value] : value;
}

function usageText(used: number, limit: number | null): string {
  return fillTemplate(ar.platform.usageLine, {
    used,
    limit: limit === null ? ar.platform.noLimitShort : limit,
  });
}

function planOptions(plans: Plan[]) {
  return plans.map((plan) => ({
    value: plan.code,
    label: planName(plan.code),
    sublabel: planTagline(plan.code),
  }));
}

function ActivationPanel({
  tenant,
  plans,
  onClose,
}: {
  tenant: PlatformTenant;
  plans: Plan[];
  onClose: () => void;
}) {
  const activate = useActivateSubscriptionMutation();
  const setStatus = useSetSubscriptionStatusMutation();
  const { notify } = useToast();

  const [planCode, setPlanCode] = useState(
    tenant.pending_plan_code ?? tenant.plan_code ?? 'growth'
  );
  const [billingInterval, setBillingInterval] = useState(
    tenant.pending_billing_interval ?? tenant.billing_interval ?? 'month'
  );
  const [periods, setPeriods] = useState('1');
  const [method, setMethod] = useState<string>('bank_transfer');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState(tenant.pending_note ?? '');
  const [error, setError] = useState<string | null>(null);

  const selectedPlan = plans.find((plan) => plan.code === planCode) ?? null;
  const parsedPeriods = Number(periods);
  const previewAmount =
    selectedPlan && isBillingInterval(billingInterval) && Number.isInteger(parsedPeriods)
      ? planPriceMinor(selectedPlan, billingInterval) * parsedPeriods
      : null;

  async function submit() {
    setError(null);
    if (!isPlanCode(planCode)) {
      setError(ar.errors.unknownPlan);
      return;
    }
    if (!isBillingInterval(billingInterval)) {
      setError(ar.errors.genericLoad);
      return;
    }
    if (!Number.isInteger(parsedPeriods) || parsedPeriods < 1 || parsedPeriods > 36) {
      setError(ar.platform.periodsHint);
      return;
    }
    try {
      await activate.mutateAsync({
        tenantId: tenant.tenant_id,
        planCode,
        interval: billingInterval,
        periods: parsedPeriods,
        paymentMethod: isPaymentMethod(method) ? method : null,
        paymentReference: reference,
        note,
      });
      notify(ar.platform.activateSuccess);
      onClose();
    } catch (submitError) {
      setError(mapErrorToArabic(submitError));
    }
  }

  async function markPastDue() {
    setError(null);
    try {
      await setStatus.mutateAsync({ tenantId: tenant.tenant_id, status: 'past_due', note });
      notify(ar.platform.statusSuccess);
      onClose();
    } catch (submitError) {
      setError(mapErrorToArabic(submitError));
    }
  }

  return (
    <div className="crm-card animate-card-rise rounded-xl border-blue-200 p-6 space-y-4">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {fillTemplate(ar.platform.activationTitle, { tenant: tenant.name })}
          </h3>
          <p className="text-xs text-slate-500">{tenant.slug}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {ar.common.cancel}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SearchableSelect
          label={ar.platform.planLabel}
          value={planCode}
          onChange={setPlanCode}
          options={planOptions(plans)}
        />
        <SearchableSelect
          label={ar.platform.intervalLabel}
          value={billingInterval}
          onChange={setBillingInterval}
          options={[
            { value: 'month', label: ar.platform.monthOption },
            { value: 'year', label: ar.platform.yearOption },
          ]}
        />
        <Input
          label={ar.platform.periodsLabel}
          type="number"
          min={1}
          max={36}
          dir="ltr"
          value={periods}
          onChange={(event) => setPeriods(event.target.value)}
        />
        <SearchableSelect
          label={ar.platform.methodLabel}
          value={method}
          onChange={setMethod}
          options={[
            { value: 'bank_transfer', label: ar.platform.methods.bank_transfer },
            { value: 'cash', label: ar.platform.methods.cash },
            { value: 'wallet', label: ar.platform.methods.wallet },
            { value: 'other', label: ar.platform.methods.other },
          ]}
        />
        <Input
          label={ar.platform.referenceLabel}
          dir="ltr"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />
        <Input
          label={ar.platform.noteLabel}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>

      <p className="text-xs font-medium text-slate-600">
        {previewAmount === null
          ? ar.platform.periodsHint
          : fillTemplate(ar.platform.amountPreview, {
              amount: formatMoneyEGP(previewAmount),
            })}
      </p>

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Button variant="secondary" size="sm" onClick={() => void markPastDue()}>
          {ar.platform.pastDueButton}
        </Button>
        <Button
          size="sm"
          onClick={() => void submit()}
          disabled={activate.isPending || setStatus.isPending}
        >
          {ar.platform.activateButton}
        </Button>
      </div>
    </div>
  );
}

function PlanEditorRow({ plan }: { plan: Plan }) {
  const save = useSavePlanMutation();
  const { notify } = useToast();
  const [priceMonth, setPriceMonth] = useState(String(plan.price_month_minor / 100));
  const [priceYear, setPriceYear] = useState(String(plan.price_year_minor / 100));
  const [maxUsers, setMaxUsers] = useState(plan.max_users === null ? '' : String(plan.max_users));
  const [maxLeads, setMaxLeads] = useState(plan.max_leads === null ? '' : String(plan.max_leads));
  const [isActive, setIsActive] = useState(plan.is_active);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!isPlanCode(plan.code)) return;

    const monthMinor = parseEgpToMinor(priceMonth);
    const yearMinor = parseEgpToMinor(priceYear);
    if (monthMinor === null || yearMinor === null) {
      setError(ar.validation.invalidAmount);
      return;
    }

    const users = maxUsers.trim() === '' ? null : Number(maxUsers);
    const leads = maxLeads.trim() === '' ? null : Number(maxLeads);
    if (
      (users !== null && (!Number.isInteger(users) || users < 1)) ||
      (leads !== null && (!Number.isInteger(leads) || leads < 1))
    ) {
      setError(ar.platform.unlimitedHint);
      return;
    }

    try {
      await save.mutateAsync({
        code: plan.code,
        priceMonthMinor: monthMinor,
        priceYearMinor: yearMinor,
        maxUsers: users,
        maxLeads: leads,
        isActive,
      });
      notify(ar.platform.planSaved);
    } catch (submitError) {
      setError(mapErrorToArabic(submitError));
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-900">{planName(plan.code)}</p>
          <p className="text-[11px] text-slate-500">{planTagline(plan.code)}</p>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
          />
          {ar.platform.activeLabel}
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label={ar.platform.priceMonthLabel}
          type="number"
          min={0}
          dir="ltr"
          value={priceMonth}
          onChange={(event) => setPriceMonth(event.target.value)}
        />
        <Input
          label={ar.platform.priceYearLabel}
          type="number"
          min={0}
          dir="ltr"
          value={priceYear}
          onChange={(event) => setPriceYear(event.target.value)}
        />
        <Input
          label={ar.platform.maxUsersLabel}
          type="number"
          min={1}
          dir="ltr"
          value={maxUsers}
          placeholder={ar.platform.noLimitShort}
          onChange={(event) => setMaxUsers(event.target.value)}
        />
        <Input
          label={ar.platform.maxLeadsLabel}
          type="number"
          min={1}
          dir="ltr"
          value={maxLeads}
          placeholder={ar.platform.noLimitShort}
          onChange={(event) => setMaxLeads(event.target.value)}
        />
      </div>

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void submit()}
          disabled={save.isPending}
        >
          {ar.platform.savePlanButton}
        </Button>
      </div>
    </div>
  );
}

type ConfirmTarget =
  { kind: 'cancel'; tenant: PlatformTenant } | { kind: 'reject'; tenant: PlatformTenant };

export function PlatformSubscriptionsPage() {
  const adminQuery = usePlatformAdminQuery();
  const isAdmin = adminQuery.data === true;
  const tenantsQuery = usePlatformTenantsQuery(isAdmin);
  const plansQuery = usePlansQuery();
  const setStatus = useSetSubscriptionStatusMutation();
  const rejectRequest = useRejectSubscriptionRequestMutation();
  const { notify } = useToast();

  const [selected, setSelected] = useState<PlatformTenant | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (adminQuery.isLoading) return <LoadingState />;
  if (adminQuery.isError) {
    if (isPermissionError(adminQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(adminQuery.error)}
        onRetry={() => void adminQuery.refetch()}
      />
    );
  }
  if (!isAdmin) return <NoPermissionState />;

  if (tenantsQuery.isLoading || plansQuery.isLoading) return <LoadingState />;
  if (tenantsQuery.isError) {
    return (
      <ErrorState
        message={mapErrorToArabic(tenantsQuery.error)}
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const tenants = tenantsQuery.data ?? [];
  const plans = (plansQuery.data ?? []).filter((plan) => plan.is_active);
  const pending = tenants.filter((tenant) => tenant.pending_request_id);

  async function confirmAction() {
    if (!confirmTarget) return;
    setActionError(null);
    try {
      if (confirmTarget.kind === 'cancel') {
        await setStatus.mutateAsync({
          tenantId: confirmTarget.tenant.tenant_id,
          status: 'canceled',
          note: '',
        });
        notify(ar.platform.statusSuccess);
      } else if (confirmTarget.tenant.pending_request_id) {
        await rejectRequest.mutateAsync({
          requestId: confirmTarget.tenant.pending_request_id,
          note: '',
        });
        notify(ar.platform.rejectSuccess);
      }
      setConfirmTarget(null);
    } catch (error) {
      setActionError(mapErrorToArabic(error));
      setConfirmTarget(null);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.platform.title}</h2>
        <p className="text-xs text-slate-500">{ar.platform.subtitle}</p>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">{ar.platform.requestsTitle}</h3>
        {pending.length === 0 ? (
          <EmptyState message={ar.platform.requestsEmpty} />
        ) : (
          <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.tenantCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.requestCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.noteLabel}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.periodCol}</th>
                  <th className="px-4 py-3 font-semibold text-end">{ar.platform.actionsCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pending.map((tenant) => (
                  <tr key={tenant.tenant_id} className="transition-colors hover:bg-blue-50/35">
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-slate-800">{tenant.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {businessLabel(tenant.business_type)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {planName(tenant.pending_plan_code ?? '')} ·{' '}
                      {intervalLabel(tenant.pending_billing_interval ?? 'month')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {tenant.pending_note ?? ar.platform.noRequest}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatCairoDateTime(tenant.pending_requested_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" onClick={() => setSelected(tenant)}>
                          {ar.platform.approveButton}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setConfirmTarget({ kind: 'reject', tenant })}
                        >
                          {ar.platform.rejectButton}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected ? (
        <ActivationPanel
          key={selected.tenant_id}
          tenant={selected}
          plans={plans}
          onClose={() => setSelected(null)}
        />
      ) : null}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">{ar.platform.tenantsTitle}</h3>
        {tenants.length === 0 ? (
          <EmptyState message={ar.platform.tenantsEmpty} />
        ) : (
          <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.tenantCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.planCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.statusCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.periodCol}</th>
                  <th className="px-4 py-3 font-semibold text-start">{ar.platform.usageCol}</th>
                  <th className="px-4 py-3 font-semibold text-end">{ar.platform.actionsCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenants.map((tenant) => (
                  <tr key={tenant.tenant_id} className="transition-colors hover:bg-blue-50/35">
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-slate-800">{tenant.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {businessLabel(tenant.business_type)} · {tenant.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {planName(tenant.plan_code)}
                      <span className="text-slate-400">
                        {' '}
                        · {intervalLabel(tenant.billing_interval)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <SubscriptionStatusBadge status={tenant.effective_status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {tenant.effective_status === 'trialing'
                        ? formatCairoDate(tenant.trial_ends_at)
                        : formatCairoDate(tenant.current_period_end)}
                    </td>
                    <td className="px-4 py-3 text-[11px] tabular-nums text-slate-500">
                      <p>{usageText(tenant.used_users, tenant.max_users)}</p>
                      <p>{usageText(tenant.used_leads, tenant.max_leads)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setSelected(tenant)}>
                          {ar.platform.activateButton}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={tenant.effective_status === 'canceled'}
                          onClick={() => setConfirmTarget({ kind: 'cancel', tenant })}
                        >
                          {ar.platform.cancelButton}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{ar.platform.plansTitle}</h3>
          <p className="text-xs text-slate-500">{ar.platform.plansSubtitle}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {(plansQuery.data ?? []).map((plan) => (
            <PlanEditorRow key={plan.code} plan={plan} />
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === 'cancel'
            ? ar.platform.cancelConfirmTitle
            : ar.platform.rejectConfirmTitle
        }
        message={
          confirmTarget?.kind === 'cancel'
            ? ar.platform.cancelConfirmMessage
            : ar.platform.rejectConfirmMessage
        }
        confirmLabel={
          confirmTarget?.kind === 'cancel' ? ar.platform.cancelButton : ar.platform.rejectButton
        }
        isPending={setStatus.isPending || rejectRequest.isPending}
        onConfirm={() => void confirmAction()}
        onCancel={() => setConfirmTarget(null)}
      />
    </section>
  );
}
