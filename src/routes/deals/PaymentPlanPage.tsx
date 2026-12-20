import { useMemo, useState } from 'react';
import { DateField } from '../../components/ui/DateField';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { todayInCairo } from '../../features/invoices/status';
import { DEFAULT_VAT_RATE_BP } from '../../features/invoices/totals';
import { useActiveTenantQuery } from '../../features/settings/api';
import { useDealQuery } from '../../features/deals/queries';
import {
  useCreatePaymentPlanMutation,
  useReplacePaymentPlanMutation,
} from '../../features/paymentPlans/mutations';
import { useDealInvoicesQuery, usePaymentPlanQuery } from '../../features/paymentPlans/queries';
import {
  MAX_INSTALLMENTS,
  buildSchedule,
  rowTotalMinor,
  vatMinor,
} from '../../features/paymentPlans/schedule';
import type { PaymentPlanInput, PlanFrequency } from '../../features/paymentPlans/types';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const FREQUENCY_LABELS: Record<PlanFrequency, string> = {
  monthly: ar.paymentPlans.frequencies.monthly,
  quarterly: ar.paymentPlans.frequencies.quarterly,
  yearly: ar.paymentPlans.frequencies.yearly,
};

function vatOptions(rateBp: number) {
  return [
    { value: 0, label: ar.paymentPlans.vatOptions.none },
    { value: rateBp, label: fillTemplate(ar.invoices.vatWithRate, { rate: rateBp / 100 }) },
  ];
}

interface FormState {
  total: string;
  down: string;
  count: string;
  frequency: PlanFrequency;
  startDate: string;
  vatRateBp: number;
  notes: string;
}

function errorsFor(state: FormState): { totalMinor: number | null; downMinor: number | null } {
  return {
    totalMinor: parseEgpToMinor(state.total),
    downMinor: state.down.trim() ? parseEgpToMinor(state.down) : 0,
  };
}

export function PaymentPlanPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const tenantQuery = useActiveTenantQuery();
  const dealQuery = useDealQuery(id);
  const planQuery = usePaymentPlanQuery(id);
  const invoicesQuery = useDealInvoicesQuery(id);

  const createPlan = useCreatePaymentPlanMutation(id ?? '');
  const replacePlan = useReplacePaymentPlanMutation(id ?? '');

  const [submitted, setSubmitted] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);

  const plan = planQuery.data ?? null;
  const deal = dealQuery.data ?? null;
  // The plan's VAT is the company's rate unless the user chooses to schedule without it.
  const tenantVatRateBp = tenantQuery.data?.vat_rate_bp ?? DEFAULT_VAT_RATE_BP;

  // The form starts from the saved plan when there is one, and from the deal otherwise.
  const state = useMemo<FormState>(() => {
    if (form) return form;
    if (plan) {
      return {
        total: minorToEgpInput(plan.total_minor),
        down: minorToEgpInput(plan.down_payment_minor),
        count: String(plan.installments_count),
        frequency: plan.frequency as PlanFrequency,
        startDate: plan.start_date,
        vatRateBp: plan.vat_rate_bp,
        notes: plan.notes ?? '',
      };
    }
    return {
      total: minorToEgpInput(deal?.amount_minor ?? 0),
      down: '',
      count: '12',
      frequency: 'monthly',
      startDate: todayInCairo(),
      vatRateBp: tenantVatRateBp,
      notes: '',
    };
  }, [form, plan, deal, tenantVatRateBp]);

  if (dealQuery.isLoading || planQuery.isLoading) return <LoadingState />;
  if (dealQuery.isError) {
    if (isPermissionError(dealQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(dealQuery.error)}
        onRetry={() => void dealQuery.refetch()}
      />
    );
  }
  if (!deal) return <NoPermissionState />;

  const dealId = deal.id;
  const { totalMinor, downMinor } = errorsFor(state);
  const count = Number(state.count);
  const locked = (invoicesQuery.data ?? []).some((invoice) => invoice.status !== 'draft');

  const fieldErrors: Record<string, string> = {};
  if (totalMinor === null || totalMinor <= 0)
    fieldErrors.total = ar.paymentPlans.errors.invalidTotal;
  if (downMinor === null || (totalMinor !== null && downMinor >= totalMinor)) {
    fieldErrors.down = ar.paymentPlans.errors.invalidDownPayment;
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) {
    fieldErrors.count = ar.paymentPlans.errors.invalidCount;
  }
  if (!state.startDate) fieldErrors.startDate = ar.paymentPlans.errors.invalidStart;
  if (
    totalMinor !== null &&
    downMinor !== null &&
    Number.isInteger(count) &&
    count >= 1 &&
    totalMinor - downMinor < count
  ) {
    fieldErrors.count = ar.paymentPlans.errors.tooSmall;
  }

  const input: PaymentPlanInput = {
    totalMinor: totalMinor ?? 0,
    downPaymentMinor: downMinor ?? 0,
    installmentsCount: Number.isInteger(count) ? count : 0,
    frequency: state.frequency,
    startDate: state.startDate,
    vatRateBp: state.vatRateBp,
    notes: state.notes.trim() ? state.notes.trim() : null,
  };

  const preview = buildSchedule(input);
  const hasErrors = Object.keys(fieldErrors).length > 0;
  const previewTotalWithVat = preview.rows.reduce(
    (sum, row) => sum + rowTotalMinor(row.amountMinor, state.vatRateBp),
    0
  );

  function patch(next: Partial<FormState>) {
    setForm({ ...state, ...next });
  }

  async function handleSubmit() {
    setSubmitted(true);
    setActionError(null);
    if (hasErrors) return;

    try {
      if (plan) {
        await replacePlan.mutateAsync({ planId: plan.id, input });
        notify(ar.paymentPlans.toastReplaced);
      } else {
        await createPlan.mutateAsync(input);
        notify(ar.paymentPlans.toastCreated);
      }
      navigate(`/deals/${dealId}`);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  const saving = createPlan.isPending || replacePlan.isPending;

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/deals/${dealId}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.paymentPlans.backToDeal}</span>
        </Link>
        <p className="text-xs text-slate-500">{deal.title}</p>
      </div>

      <div>
        <h1 className="text-lg font-bold text-slate-900">
          {plan ? ar.paymentPlans.editPageTitle : ar.paymentPlans.newPageTitle}
        </h1>
        <p className="text-xs text-slate-500">{ar.paymentPlans.subtitle}</p>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {actionError}
        </div>
      ) : null}

      {locked ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {ar.paymentPlans.lockNotice}
        </div>
      ) : null}

      <div className="crm-card rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">{ar.paymentPlans.sectionMoney}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={ar.paymentPlans.totalLabel}
            name="total"
            inputMode="decimal"
            suffix={ar.common.egpUnit}
            value={state.total}
            onChange={(event) => patch({ total: event.target.value })}
            error={submitted ? fieldErrors.total : undefined}
          />
          <Input
            label={ar.paymentPlans.downPaymentLabel}
            name="down"
            inputMode="decimal"
            suffix={ar.common.egpUnit}
            value={state.down}
            onChange={(event) => patch({ down: event.target.value })}
            error={submitted ? fieldErrors.down : undefined}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="vatRate"
              className="block text-xs font-medium text-slate-700 text-start"
            >
              {ar.paymentPlans.vatLabel}
            </label>
            <select
              id="vatRate"
              name="vatRate"
              value={state.vatRateBp}
              onChange={(event) => patch({ vatRateBp: Number(event.target.value) })}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
            >
              {vatOptions(tenantVatRateBp).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <Textarea
            label={ar.paymentPlans.notesLabel}
            name="notes"
            rows={2}
            value={state.notes}
            onChange={(event) => patch({ notes: event.target.value })}
          />
        </div>
      </div>

      <div className="crm-card rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">{ar.paymentPlans.sectionSchedule}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label={ar.paymentPlans.countLabel}
            name="count"
            inputMode="numeric"
            value={state.count}
            onChange={(event) => patch({ count: event.target.value })}
            error={submitted ? fieldErrors.count : undefined}
          />
          <div className="space-y-1.5">
            <label
              htmlFor="frequency"
              className="block text-xs font-medium text-slate-700 text-start"
            >
              {ar.paymentPlans.frequencyLabel}
            </label>
            <select
              id="frequency"
              name="frequency"
              value={state.frequency}
              onChange={(event) => patch({ frequency: event.target.value as PlanFrequency })}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
            >
              {(Object.keys(FREQUENCY_LABELS) as PlanFrequency[]).map((frequency) => (
                <option key={frequency} value={frequency}>
                  {FREQUENCY_LABELS[frequency]}
                </option>
              ))}
            </select>
          </div>
          <DateField
            label={ar.paymentPlans.startDateLabel}
            value={state.startDate}
            onChange={(day) => patch({ startDate: day })}
            error={submitted ? fieldErrors.startDate : undefined}
          />
        </div>
        <p className="text-[11px] text-slate-500">{ar.paymentPlans.noBackgroundJob}</p>
      </div>

      <div className="crm-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">{ar.paymentPlans.sectionPreview}</h2>
          {preview.rows.length > 0 ? (
            <p className="text-[11px] text-slate-500 tabular-nums">
              {fillTemplate(ar.paymentPlans.previewRows, { count: preview.rows.length })}
            </p>
          ) : null}
        </div>
        <p className="text-[11px] text-slate-500">{ar.paymentPlans.previewHint}</p>

        {preview.rows.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">{ar.paymentPlans.previewEmpty}</p>
        ) : (
          <>
            <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[32rem] border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="text-slate-500">
                    <th className="px-3 py-2 text-start font-medium">
                      {ar.paymentPlans.columns.seq}
                    </th>
                    <th className="px-3 py-2 text-start font-medium">
                      {ar.paymentPlans.columns.dueDate}
                    </th>
                    <th className="px-3 py-2 text-start font-medium">
                      {ar.paymentPlans.columns.amount}
                    </th>
                    {state.vatRateBp > 0 ? (
                      <th className="px-3 py-2 text-start font-medium">
                        {ar.paymentPlans.columns.vat}
                      </th>
                    ) : null}
                    <th className="px-3 py-2 text-start font-medium">
                      {ar.paymentPlans.columns.total}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.seq} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {row.kind === 'down_payment'
                          ? ar.paymentPlans.rowLabelDown
                          : fillTemplate(ar.paymentPlans.rowLabel, {
                              n: row.seq,
                              count: count,
                            })}
                      </td>
                      <td className="px-3 py-2 text-slate-600 tabular-nums">{row.dueDate}</td>
                      <td className="px-3 py-2 text-slate-600 tabular-nums">
                        {formatMoneyEGP(row.amountMinor)}
                      </td>
                      {state.vatRateBp > 0 ? (
                        <td className="px-3 py-2 text-slate-600 tabular-nums">
                          {formatMoneyEGP(vatMinor(row.amountMinor, state.vatRateBp))}
                        </td>
                      ) : null}
                      <td className="px-3 py-2 font-semibold text-slate-900 tabular-nums">
                        {formatMoneyEGP(rowTotalMinor(row.amountMinor, state.vatRateBp))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 tabular-nums">
              <span>
                {fillTemplate(ar.paymentPlans.previewTotal, {
                  amount: formatMoneyEGP(preview.netTotalMinor),
                })}
              </span>
              {state.vatRateBp > 0 ? (
                <span>
                  {fillTemplate(ar.paymentPlans.previewVatTotal, {
                    amount: formatMoneyEGP(previewTotalWithVat),
                  })}
                </span>
              ) : null}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/deals/${dealId}`)}>
            {ar.common.cancel}
          </Button>
          <Button size="sm" onClick={() => void handleSubmit()} disabled={saving || locked}>
            {plan ? ar.paymentPlans.saveEditButton : ar.paymentPlans.saveButton}
          </Button>
        </div>
      </div>
    </section>
  );
}
