import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { usePlatformTenantsQuery } from '../../features/subscription/queries';
import { useTenantActivityQuery } from '../../features/platform/queries';
import { filterTenants, STATUS_KEYS, type StatusFilter } from '../../features/platform/metrics';
import { intervalLabel, planName, statusLabel } from '../../features/subscription/labels';
import { SubscriptionStatusBadge } from '../../features/subscription/StatusBadge';
import type { TenantActivity } from '../../features/platform/types';
import { isBusinessType } from '../../features/modules/types';
import { buttonClass } from '../../components/ui/Button';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

function businessLabel(value: string): string {
  return isBusinessType(value) ? ar.businessTypes[value] : value;
}

function usageText(used: number, limit: number | null): string {
  if (limit === null) return fillTemplate(ar.subscription.noLimitLine, { used });
  return fillTemplate(ar.platform.usageLine, { used, limit });
}

function lastActivityText(
  activity: TenantActivity | undefined,
  unavailable: boolean
): { text: string; muted: boolean } {
  if (unavailable) return { text: ar.platform.lastActivityUnavailable, muted: true };
  if (!activity?.last_activity_at) return { text: ar.platform.lastActivityNone, muted: true };
  return { text: formatCairoDate(activity.last_activity_at), muted: false };
}

export function PlatformTenantsPage() {
  const tenantsQuery = usePlatformTenantsQuery(true);
  const activityQuery = useTenantActivityQuery(true);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');

  if (tenantsQuery.isLoading) return <LoadingState />;
  if (tenantsQuery.isError) {
    if (isPermissionError(tenantsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(tenantsQuery.error)}
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const tenants = tenantsQuery.data ?? [];
  const rows = filterTenants(tenants, query, status);
  const activityByTenant = new Map(
    (activityQuery.data ?? []).map((entry) => [entry.tenant_id, entry])
  );
  const activityUnavailable = activityQuery.isError;

  const filters: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: ar.platform.filterAll },
    ...STATUS_KEYS.map((key) => ({ value: key as StatusFilter, label: statusLabel(key) })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={ar.platform.searchPlaceholder}
            aria-label={ar.platform.searchPlaceholder}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 shadow-xs transition-colors placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <p className="text-[11px] text-slate-400">
          {fillTemplate(ar.platform.tenantsCount, { count: rows.length })}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label={ar.platform.filterLabel}>
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => setStatus(filter.value)}
            className={`inline-flex h-8 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors ${
              status === filter.value
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="crm-card rounded-xl p-10 text-center text-sm text-slate-500">
          {ar.platform.noTenantsMatch}
        </div>
      ) : (
        <>
          <div className="crm-card hidden overflow-x-auto rounded-xl md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">{ar.platform.tenantCol}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.platform.planCol}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.platform.statusCol}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.platform.periodCol}</th>
                  <th className="px-4 py-3 text-start font-semibold">{ar.platform.usageCol}</th>
                  <th className="px-4 py-3 text-start font-semibold">
                    {ar.platform.lastActivityCol}
                  </th>
                  <th className="px-4 py-3 text-end font-semibold">{ar.platform.actionsCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((tenant) => {
                  const activity = lastActivityText(
                    activityByTenant.get(tenant.tenant_id),
                    activityUnavailable
                  );
                  return (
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
                        {formatCairoDate(
                          tenant.effective_status === 'trialing'
                            ? tenant.trial_ends_at
                            : tenant.current_period_end
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] tabular-nums text-slate-500">
                        <p>{usageText(tenant.used_users, tenant.max_users)}</p>
                        <p>{usageText(tenant.used_leads, tenant.max_leads)}</p>
                      </td>
                      <td
                        className={`px-4 py-3 text-xs ${
                          activity.muted ? 'text-slate-400' : 'text-slate-600'
                        }`}
                      >
                        {activity.text}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <Link
                            to={`/platform/tenants/${tenant.tenant_id}`}
                            className={buttonClass({ variant: 'secondary', size: 'sm' })}
                          >
                            {ar.platform.viewTenant}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {rows.map((tenant) => {
              const activity = lastActivityText(
                activityByTenant.get(tenant.tenant_id),
                activityUnavailable
              );
              return (
                <li key={tenant.tenant_id} className="crm-card rounded-xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{tenant.name}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {businessLabel(tenant.business_type)} · {tenant.slug}
                      </p>
                    </div>
                    <SubscriptionStatusBadge status={tenant.effective_status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    <Fact label={ar.platform.planCol}>
                      {planName(tenant.plan_code)} · {intervalLabel(tenant.billing_interval)}
                    </Fact>
                    <Fact label={ar.platform.periodCol}>
                      {formatCairoDate(
                        tenant.effective_status === 'trialing'
                          ? tenant.trial_ends_at
                          : tenant.current_period_end
                      )}
                    </Fact>
                    <Fact label={ar.platform.usageCol}>
                      {usageText(tenant.used_users, tenant.max_users)}
                    </Fact>
                    <Fact label={ar.platform.lastActivityCol}>{activity.text}</Fact>
                  </dl>
                  <Link
                    to={`/platform/tenants/${tenant.tenant_id}`}
                    className={buttonClass({
                      variant: 'secondary',
                      size: 'sm',
                      className: 'mt-3 w-full',
                    })}
                  >
                    {ar.platform.viewTenant}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="text-[11px] text-slate-400">
        {activityUnavailable ? ar.platform.activityUnavailableNote : ar.platform.activityNote}
      </p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-slate-400">{label}</dt>
      <dd className="truncate font-medium text-slate-700">{children}</dd>
    </div>
  );
}
