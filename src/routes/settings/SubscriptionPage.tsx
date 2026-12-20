import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useMySubscriptionQuery, usePlansQuery } from '../../features/subscription/queries';
import { useRequestSubscriptionMutation } from '../../features/subscription/mutations';
import { SubscriptionStatusBadge } from '../../features/subscription/StatusBadge';
import { intervalLabel, planName, planTagline } from '../../features/subscription/labels';
import {
  isPlanCode,
  isReadOnly,
  planPriceMinor,
  usagePercent,
  type BillingInterval,
  type MySubscription,
  type Plan,
  type PlanCode,
} from '../../features/subscription/types';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const percent = usagePercent(used, limit);

  // A plan without the limit has no bar: an empty track reads as a broken progress bar, and a
  // full one reads as "at the ceiling". The count and the muted chip say "no ceiling" instead.
  if (percent === null) {
    return (
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-slate-600">
          {label}
          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
            {ar.subscription.unlimitedBadge}
          </span>
        </span>
        <span className="tabular-nums text-slate-500">{used}</span>
      </div>
    );
  }

  const barTone = percent >= 90 ? 'bg-rose-500' : percent >= 70 ? 'bg-amber-500' : 'bg-blue-500';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-500">
          {fillTemplate(ar.subscription.usageLine, { used, limit: limit ?? 0 })}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barTone}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function statusLine(subscription: MySubscription): string {
  switch (subscription.effective_status) {
    case 'trialing':
      return subscription.days_left && subscription.days_left > 0
        ? fillTemplate(ar.subscription.trialLine, { days: subscription.days_left })
        : ar.subscription.trialLineToday;
    case 'active':
      return subscription.current_period_end
        ? fillTemplate(ar.subscription.activeLine, {
            date: formatCairoDate(subscription.current_period_end),
          })
        : ar.subscription.activeNoEnd;
    case 'past_due':
      return fillTemplate(ar.subscription.pastDueLine, { days: subscription.days_left ?? 0 });
    case 'canceled':
      return ar.subscription.canceledLine;
    default:
      return ar.subscription.expiredLine;
  }
}

function PlanCard({
  plan,
  interval,
  currentCode,
  currentStatus,
  canRequest,
  pending,
  onRequest,
}: {
  plan: Plan;
  interval: BillingInterval;
  currentCode: string;
  currentStatus: string;
  canRequest: boolean;
  pending: boolean;
  onRequest: (code: PlanCode) => void;
}) {
  if (!isPlanCode(plan.code)) return null;
  const isCurrent = plan.code === currentCode;
  const code = plan.code;
  const alreadyOnIt = isCurrent && interval === 'month' && currentStatus === 'active';

  return (
    <div
      className={`crm-card animate-card-rise rounded-xl p-5 space-y-3 ${
        isCurrent ? 'ring-2 ring-blue-500/30 border-blue-200' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{planName(plan.code)}</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{planTagline(plan.code)}</p>
        </div>
        {isCurrent ? (
          <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
            {ar.subscription.currentBadge}
          </span>
        ) : null}
      </div>

      <p className="text-lg font-bold tabular-nums text-slate-900">
        {formatMoneyEGP(planPriceMinor(plan, interval))}
        <span className="ms-1 text-xs font-medium text-slate-500">
          / {interval === 'month' ? ar.subscription.perMonth : ar.subscription.perYear}
        </span>
      </p>

      <ul className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <li>
          {plan.max_users === null
            ? ar.plans.usersUnlimited
            : fillTemplate(ar.plans.usersLimit, { count: plan.max_users })}
        </li>
        <li>
          {plan.max_leads === null
            ? ar.plans.leadsUnlimited
            : fillTemplate(ar.plans.leadsLimit, { count: plan.max_leads })}
        </li>
        <li>{fillTemplate(ar.plans.modulesLine, { count: plan.modules.length })}</li>
      </ul>

      <Button
        variant={isCurrent ? 'secondary' : 'primary'}
        size="sm"
        className="w-full"
        disabled={!canRequest || pending || alreadyOnIt}
        onClick={() => onRequest(code)}
      >
        {alreadyOnIt ? ar.subscription.currentBadge : ar.subscription.requestButton}
      </Button>
    </div>
  );
}

export function SubscriptionPage({ tenantRole }: { tenantRole: string | null }) {
  const subscriptionQuery = useMySubscriptionQuery();
  const plansQuery = usePlansQuery();
  const requestMutation = useRequestSubscriptionMutation();
  const { notify } = useToast();

  const [interval, setInterval] = useState<BillingInterval>('month');
  const [note, setNote] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);

  const canRequest = tenantRole === 'owner' || tenantRole === 'admin';

  if (subscriptionQuery.isLoading || plansQuery.isLoading) return <LoadingState />;
  if (subscriptionQuery.isError) {
    if (isPermissionError(subscriptionQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(subscriptionQuery.error)}
        onRetry={() => void subscriptionQuery.refetch()}
      />
    );
  }
  if (plansQuery.isError) {
    return (
      <ErrorState
        message={mapErrorToArabic(plansQuery.error)}
        onRetry={() => void plansQuery.refetch()}
      />
    );
  }

  const subscription = subscriptionQuery.data;
  if (!subscription) {
    return <ErrorState message={ar.subscription.loadError} />;
  }

  const plans = (plansQuery.data ?? []).filter((plan) => plan.is_active);
  const readOnly = isReadOnly(subscription.effective_status);
  const pending = Boolean(subscription.pending_request_id);

  async function requestPlan(code: PlanCode) {
    setServerError(null);
    try {
      await requestMutation.mutateAsync({ planCode: code, interval, note });
      setNote('');
      notify(ar.subscription.requestSent);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.subscription.title}</h2>
          <p className="text-xs text-slate-500">{ar.subscription.subtitle}</p>
        </div>
      </div>

      {readOnly ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {ar.subscription.readOnlyBanner}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-slate-400">
              {ar.subscription.currentPlanLabel}
            </p>
            <div className="flex items-center gap-2.5">
              <h3 className="text-xl font-bold text-slate-900">
                {planName(subscription.plan_code)}
              </h3>
              <SubscriptionStatusBadge status={subscription.effective_status} />
            </div>
            <p className="text-xs leading-relaxed text-slate-600">{statusLine(subscription)}</p>
          </div>
          {subscription.effective_status === 'trialing' && subscription.days_left !== null ? (
            <span className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              {fillTemplate(ar.subscription.trialBadge, { days: subscription.days_left })}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <UsageBar
            label={ar.subscription.usersUsage}
            used={subscription.used_users}
            limit={subscription.max_users}
          />
          <UsageBar
            label={ar.subscription.leadsUsage}
            used={subscription.used_leads}
            limit={subscription.max_leads}
          />
        </div>
      </div>

      {pending ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-1">
          <p className="text-xs font-semibold text-amber-800">
            {ar.subscription.requestPendingTitle}
          </p>
          <p className="text-xs leading-relaxed text-amber-700">
            {fillTemplate(ar.subscription.requestPendingLine, {
              plan: planName(subscription.pending_plan_code ?? ''),
              interval: intervalLabel(subscription.pending_billing_interval ?? 'month'),
            })}
          </p>
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.subscription.plansTitle}</h3>
            <p className="text-xs text-slate-500">{ar.subscription.plansSubtitle}</p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
            {(['month', 'year'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setInterval(option)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  interval === option
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option === 'month' ? ar.subscription.monthly : ar.subscription.yearly}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.code}
              plan={plan}
              interval={interval}
              currentCode={subscription.plan_code}
              currentStatus={subscription.effective_status}
              canRequest={canRequest && !readOnly}
              pending={pending}
              onRequest={(code) => void requestPlan(code)}
            />
          ))}
        </div>
      </div>

      <div className="crm-card animate-card-rise rounded-xl p-6 space-y-3">
        <Textarea
          label={ar.subscription.pendingNoteLabel}
          placeholder={ar.subscription.pendingNotePlaceholder}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          disabled={!canRequest || readOnly}
          rows={2}
        />
        <p className="text-[11px] leading-relaxed text-slate-500">
          {readOnly
            ? ar.subscription.readOnlyRequestNote
            : canRequest
              ? ar.subscription.requestNoteHint
              : ar.subscription.ownerOnlyNote}
        </p>
        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}
      </div>
    </section>
  );
}
