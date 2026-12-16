import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { usePlansQuery } from '../../features/subscription/queries';
import { planName } from '../../features/subscription/labels';
import { PlanEditorCard } from '../../components/platform/PlanEditorCard';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/** The prices every screen reads, in one table, next to the editor that changes them. */
export function PlatformPlansPage() {
  const plansQuery = usePlansQuery();

  if (plansQuery.isLoading) return <LoadingState />;
  if (plansQuery.isError) {
    if (isPermissionError(plansQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(plansQuery.error)}
        onRetry={() => void plansQuery.refetch()}
      />
    );
  }

  const plans = plansQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="crm-card overflow-x-auto rounded-xl">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.planCol}</th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.monthCol}</th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.yearCol}</th>
              <th className="px-4 py-3 text-start font-semibold">
                {ar.platform.perMonthYearlyCol}
              </th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.maxUsersLabel}</th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.maxLeadsLabel}</th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.modulesCol}</th>
              <th className="px-4 py-3 text-start font-semibold">{ar.platform.activeLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {plans.map((plan) => (
              <tr key={plan.code}>
                <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                  {planName(plan.code)}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                  {formatMoneyEGP(plan.price_month_minor)}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                  {formatMoneyEGP(plan.price_year_minor)}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                  {formatMoneyEGP(Math.round(plan.price_year_minor / 12))}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {plan.max_users === null
                    ? ar.platform.noLimitShort
                    : fillTemplate(ar.platform.limitUsersShort, { value: plan.max_users })}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {plan.max_leads === null
                    ? ar.platform.noLimitShort
                    : fillTemplate(ar.platform.limitLeadsShort, { value: plan.max_leads })}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                  {plan.modules.length}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {plan.is_active ? ar.platform.activeLabel : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-sm font-bold text-slate-900">{ar.platform.plansTitle}</h3>
        <p className="text-xs text-slate-500">{ar.platform.plansSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanEditorCard key={plan.code} plan={plan} />
        ))}
      </div>

      <p className="text-[11px] text-slate-400">{ar.platform.pricingLiveNote}</p>
    </div>
  );
}
