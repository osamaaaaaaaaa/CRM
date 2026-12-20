import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { mapErrorToArabic } from '../../lib/errors';
import {
  useActivateSubscriptionMutation,
  useSetSubscriptionStatusMutation,
} from '../../features/subscription/mutations';
import { useExtendSubscriptionMutation } from '../../features/platform/mutations';
import { intervalLabel, planName, planTagline } from '../../features/subscription/labels';
import {
  isBillingInterval,
  isPaymentMethod,
  isPlanCode,
  planPriceMinor,
  type BillingInterval,
  type Plan,
  type PlanCode,
} from '../../features/subscription/types';
import type { PlatformTenant } from '../../features/platform/types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SearchableSelect } from '../ui/SearchableSelect';
import { useToast } from '../ui/useToast';

/** Selling or renewing a plan, or adding periods to the one the tenant already has. */
export type ActivationMode = 'activate' | 'extend';

function planOptions(plans: Plan[]) {
  return plans.map((plan) => ({
    value: plan.code,
    label: planName(plan.code),
    sublabel: planTagline(plan.code),
  }));
}

/** Where an extension starts: the end of the paid period while it is still running. */
function extendBaseDate(tenant: PlatformTenant): string {
  const end = tenant.current_period_end;
  if (!end) return formatCairoDate(new Date().toISOString());
  return new Date(end).getTime() > Date.now()
    ? formatCairoDate(end)
    : formatCairoDate(new Date().toISOString());
}

export function ActivationPanel({
  tenant,
  plans,
  mode,
  onClose,
}: {
  tenant: PlatformTenant;
  plans: Plan[];
  mode: ActivationMode;
  onClose: () => void;
}) {
  const activate = useActivateSubscriptionMutation();
  const extend = useExtendSubscriptionMutation();
  const setStatus = useSetSubscriptionStatusMutation();
  const { notify } = useToast();

  const [planCode, setPlanCode] = useState<PlanCode | string>(
    tenant.pending_plan_code ?? tenant.plan_code ?? 'growth'
  );
  const [billingInterval, setBillingInterval] = useState<BillingInterval | string>(
    tenant.pending_billing_interval ?? tenant.billing_interval ?? 'month'
  );
  const [periods, setPeriods] = useState('1');
  const [method, setMethod] = useState<string>('bank_transfer');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState(tenant.pending_note ?? '');
  const [error, setError] = useState<string | null>(null);

  // An extension keeps the plan and the interval the tenant is already on: it is more time,
  // not a different product. Only a sale picks them.
  const effectivePlanCode = mode === 'extend' ? tenant.plan_code : planCode;
  const effectiveInterval = mode === 'extend' ? tenant.billing_interval : billingInterval;

  const selectedPlan = plans.find((plan) => plan.code === effectivePlanCode) ?? null;
  const parsedPeriods = Number(periods);
  const periodsValid = Number.isInteger(parsedPeriods) && parsedPeriods >= 1 && parsedPeriods <= 36;
  const previewAmount =
    selectedPlan && isBillingInterval(effectiveInterval) && periodsValid
      ? planPriceMinor(selectedPlan, effectiveInterval) * parsedPeriods
      : null;

  const busy = activate.isPending || extend.isPending || setStatus.isPending;

  async function submit() {
    setError(null);
    if (!periodsValid) {
      setError(ar.platform.periodsHint);
      return;
    }
    try {
      if (mode === 'extend') {
        await extend.mutateAsync({
          tenantId: tenant.tenant_id,
          periods: parsedPeriods,
          paymentMethod: isPaymentMethod(method) ? method : null,
          paymentReference: reference,
          note,
        });
        notify(ar.platform.extendSuccess);
        onClose();
        return;
      }
      if (!isPlanCode(planCode) || !isBillingInterval(billingInterval)) {
        setError(ar.errors.unknownPlan);
        return;
      }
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
      setError(mapErrorToArabic(submitError, 'save'));
    }
  }

  async function markPastDue() {
    setError(null);
    try {
      await setStatus.mutateAsync({ tenantId: tenant.tenant_id, status: 'past_due', note });
      notify(ar.platform.statusSuccess);
      onClose();
    } catch (submitError) {
      setError(mapErrorToArabic(submitError, 'save'));
    }
  }

  return (
    <div className="crm-card animate-card-rise space-y-4 rounded-xl border-blue-200 p-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {mode === 'extend'
              ? fillTemplate(ar.platform.extendTitle, { tenant: tenant.name })
              : fillTemplate(ar.platform.activationTitle, { tenant: tenant.name })}
          </h3>
          <p className="text-xs text-slate-500">{tenant.slug}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {ar.common.cancel}
        </Button>
      </div>

      {mode === 'extend' ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
          {planName(tenant.plan_code)} · {intervalLabel(tenant.billing_interval)}
          <span className="mx-1.5 text-slate-300">|</span>
          {fillTemplate(ar.platform.extendFrom, { date: extendBaseDate(tenant) })}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {mode === 'activate' ? (
          <>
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
          </>
        ) : null}
        <Input
          label={mode === 'extend' ? ar.platform.extendPeriodsLabel : ar.platform.periodsLabel}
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

      <div className="space-y-1">
        <p className="text-xs font-medium text-slate-600">
          {previewAmount === null
            ? ar.platform.periodsHint
            : fillTemplate(ar.platform.amountPreview, { amount: formatMoneyEGP(previewAmount) })}
        </p>
        {mode === 'extend' && isBillingInterval(effectiveInterval) ? (
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.platform.extendHint, {
              interval: intervalLabel(effectiveInterval),
            })}
          </p>
        ) : null}
      </div>

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        {mode === 'activate' ? (
          <Button variant="secondary" size="sm" onClick={() => void markPastDue()} disabled={busy}>
            {ar.platform.pastDueButton}
          </Button>
        ) : null}
        <Button size="sm" onClick={() => void submit()} disabled={busy}>
          {mode === 'extend' ? ar.platform.extendButton : ar.platform.activateButton}
        </Button>
      </div>
    </div>
  );
}
