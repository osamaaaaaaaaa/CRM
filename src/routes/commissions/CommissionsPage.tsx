import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { DEFAULT_PAGE_SIZE, type PageSize } from '../../lib/paging';
import { fillTemplate } from '../../lib/template';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { useProjectsQuery } from '../../features/projects/queries';
import {
  useCommissionByAgentQuery,
  useCommissionByProjectQuery,
  useCommissionRowsQuery,
  useCommissionTotalsQuery,
} from '../../features/commissions/queries';
import { fetchCommissionRow } from '../../features/commissions/api';
import type { CommissionFilters, CommissionRow } from '../../features/commissions/types';
import { bpToPercent, formatRateBp } from '../../features/commissions/split';
import { canManageTenant } from '../../features/auth/permissions';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { Pager } from '../../components/ui/table/Pager';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import {
  CommissionSheet,
  CommissionStatusSheet,
} from '../../components/commissions/CommissionSheet';
import { CheckIcon, CommissionsIcon, EditIcon, PlusIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function CommissionStatusBadge({ status }: { status: CommissionRow['status'] }) {
  const tone =
    status === 'paid'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : status === 'due'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : 'border-sky-200 bg-sky-50 text-sky-700';
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${tone}`}
    >
      {ar.commissions.statuses[status]}
    </span>
  );
}

export function CommissionsPage({ tenantRole }: { tenantRole: string | null }) {
  const canManage = canManageTenant(tenantRole);
  const [filters, setFilters] = useState<CommissionFilters>({
    month: '',
    agentId: '',
    projectId: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [editing, setEditing] = useState<CommissionRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    row: CommissionRow;
    next: 'due' | 'paid';
  } | null>(null);
  // An alert row links here with the commission it is about: `?focus=<id>` opens that record
  // instead of dropping the person on a month's list to hunt for it.
  const [params, setParams] = useSearchParams();
  const focusId = params.get('focus');
  const [focusError, setFocusError] = useState<string | null>(null);

  useEffect(() => {
    if (!focusId) return;
    let active = true;
    void fetchCommissionRow(focusId).then(
      (row) => {
        if (!active) return;
        setEditing(row);
        setSheetOpen(true);
      },
      (error) => {
        if (!active) return;
        setFocusError(mapErrorToArabic(error));
      }
    );
    return () => {
      active = false;
    };
  }, [focusId]);

  function clearFocus() {
    if (!focusId) return;
    const next = new URLSearchParams(params);
    next.delete('focus');
    setParams(next, { replace: true });
  }

  const rowsQuery = useCommissionRowsQuery(filters, page, pageSize);
  const totalsQuery = useCommissionTotalsQuery(filters);
  const byAgentQuery = useCommissionByAgentQuery(filters);
  const byProjectQuery = useCommissionByProjectQuery(filters);
  const teamQuery = useTeamQuery();
  const projectsQuery = useProjectsQuery();

  const names = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);
  const agentOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: ar.commissions.allAgents },
      ...(teamQuery.data ?? [])
        .filter((member) => member.status === 'active')
        .map((member) => ({
          value: member.user_id,
          label: names.get(member.user_id) ?? ar.commissions.agentLabel,
        })),
    ],
    [teamQuery.data, names]
  );
  const projectOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: ar.commissions.allProjects },
      ...(projectsQuery.data ?? []).map((project) => ({ value: project.id, label: project.name })),
    ],
    [projectsQuery.data]
  );

  // The sheets are mounted here, not at the bottom of the page: the empty and loading branches
  // return early, and a sheet drawn after them never mounted, which is why «عمولة صفقة» did
  // nothing on a tenant with no commissions yet.
  const sheets = (
    <>
      <CommissionSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditing(null);
          clearFocus();
        }}
        commission={editing}
      />

      <CommissionStatusSheet
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        commission={statusTarget?.row ?? null}
        next={statusTarget?.next ?? null}
      />
    </>
  );

  const rows = rowsQuery.data?.rows ?? [];
  const total = rowsQuery.data?.total ?? 0;
  const totals = totalsQuery.data;
  const hasFilters = Boolean(filters.month || filters.agentId || filters.projectId);

  function updateFilters(patch: Partial<CommissionFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.commissions.title}</h2>
        <p className="text-xs text-slate-500">{ar.commissions.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateFilters({ month: '', agentId: '', projectId: '' })}
          >
            {ar.commissions.clearFilters}
          </Button>
        ) : null}
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
          >
            <PlusIcon />
            {ar.commissions.newButton}
          </Button>
        ) : null}
      </div>
    </div>
  );

  if (rowsQuery.isLoading || totalsQuery.isLoading) {
    return (
      <section className="space-y-5">
        {header}
        <LoadingState />
        {sheets}
      </section>
    );
  }

  if (rowsQuery.isError) {
    return (
      <section className="space-y-5">
        {header}
        {isPermissionError(rowsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(rowsQuery.error)}
            onRetry={() => void rowsQuery.refetch()}
          />
        )}
        {sheets}
      </section>
    );
  }

  if (rows.length === 0 && !hasFilters) {
    return (
      <section className="space-y-5">
        {header}
        <EmptyState
          message={ar.commissions.empty}
          actionLabel={canManage ? ar.commissions.newButton : undefined}
          onAction={
            canManage
              ? () => {
                  setEditing(null);
                  setSheetOpen(true);
                }
              : undefined
          }
        />
        {sheets}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {header}

      {focusError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {focusError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="crm-card animate-card-rise rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.commissions.kpiExpected}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            <AnimatedCurrency amountMinor={totals?.expected_minor ?? 0} />
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {fillTemplate(ar.commissions.kpiDeals, { count: totals?.deals_count ?? 0 })}
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
          <p className="text-xs font-medium text-amber-700">{ar.commissions.kpiDue}</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            <AnimatedCurrency amountMinor={totals?.due_minor ?? 0} />
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
          <p className="text-xs font-medium text-emerald-700">{ar.commissions.kpiPaid}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            <AnimatedCurrency amountMinor={totals?.paid_minor ?? 0} />
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-3 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.commissions.colDeals}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {totals?.deals_count ?? 0}
          </p>
        </div>
      </div>

      <div className="crm-card rounded-xl p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="commission-month" className="block text-xs font-medium text-slate-700">
              {ar.commissions.filterMonth}
            </label>
            <input
              id="commission-month"
              type="month"
              value={filters.month}
              onChange={(event) => updateFilters({ month: event.target.value })}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs hover:border-slate-300 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
            />
          </div>
          <SearchableSelect
            label={ar.commissions.filterAgent}
            value={filters.agentId}
            onChange={(value) => updateFilters({ agentId: value })}
            options={agentOptions}
            size="sm"
          />
          <SearchableSelect
            label={ar.commissions.filterProject}
            value={filters.projectId}
            onChange={(value) => updateFilters({ projectId: value })}
            options={projectOptions}
            size="sm"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState message={ar.commissions.emptyFiltered} />
      ) : (
        <div className="crm-card overflow-hidden rounded-xl">
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <li key={row.id} className="p-4 transition-colors hover:bg-slate-50/60">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <Link
                      to={`/deals/${row.deal_id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {row.deal_title}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {row.project_name ?? ar.commissions.noProject}
                      {' · '}
                      {ar.commissions.rateLabel}: {formatRateBp(row.rate_bp)}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {row.shares.length === 0 ? (
                        <span className="text-[11px] text-slate-400">
                          {ar.commissions.noShares}
                        </span>
                      ) : (
                        row.shares.map((share) => (
                          <span
                            key={share.id}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                          >
                            <span className="font-medium text-slate-800">
                              {names.get(share.agent_id) ?? ar.commissions.agentLabel}
                            </span>
                            <span className="tabular-nums">{bpToPercent(share.share_bp)}%</span>
                            <span className="tabular-nums text-slate-500">
                              {formatMoneyEGP(share.amount_minor)}
                            </span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatMoneyEGP(row.expected_minor)}
                    </span>
                    <CommissionStatusBadge status={row.status} />
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {row.status === 'paid'
                        ? `${ar.commissions.paidDateLabel}: ${formatCairoDate(row.paid_date)}`
                        : `${ar.commissions.dueDateLabel}: ${formatCairoDate(row.due_date)}`}
                    </p>
                    {row.reference ? (
                      <p className="text-[11px] text-slate-400">{row.reference}</p>
                    ) : null}
                  </div>
                </div>

                {canManage ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(row);
                        setSheetOpen(true);
                      }}
                    >
                      <EditIcon />
                      {ar.common.edit}
                    </Button>
                    {row.status === 'expected' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setStatusTarget({ row, next: 'due' })}
                      >
                        <CheckIcon />
                        {ar.commissions.markDue}
                      </Button>
                    ) : null}
                    {row.status !== 'paid' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setStatusTarget({ row, next: 'paid' })}
                      >
                        <CommissionsIcon />
                        {ar.commissions.markPaid}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <Pager
            page={page}
            pageSize={pageSize}
            total={total}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            disabled={rowsQuery.isFetching}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crm-card overflow-hidden rounded-xl">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">{ar.commissions.byAgentTitle}</h3>
          </div>
          {(byAgentQuery.data ?? []).length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-400">
              {ar.commissions.emptyFiltered}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 sm:hidden">
                {(byAgentQuery.data ?? []).map((summary) => (
                  <li key={summary.agent_id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        {names.get(summary.agent_id) ?? ar.commissions.agentLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {summary.deals_count} {ar.commissions.colDeals}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colExpected}</span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {formatMoneyEGP(summary.expected_minor)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colDue}</span>
                        <span className="font-semibold text-amber-700 tabular-nums">
                          {formatMoneyEGP(summary.due_minor)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colPaid}</span>
                        <span className="font-semibold text-emerald-700 tabular-nums">
                          {formatMoneyEGP(summary.paid_minor)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-start text-xs">
                  <thead className="bg-slate-50/70 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-start font-medium">
                        {ar.commissions.colAgent}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {ar.commissions.colExpected}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">{ar.commissions.colDue}</th>
                      <th className="px-3 py-2 text-start font-medium">{ar.commissions.colPaid}</th>
                      <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">
                        {ar.commissions.colDeals}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(byAgentQuery.data ?? []).map((summary) => (
                      <tr key={summary.agent_id}>
                        <td className="px-4 py-2 font-medium text-slate-800">
                          {names.get(summary.agent_id) ?? ar.commissions.agentLabel}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-700">
                          {formatMoneyEGP(summary.expected_minor)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-amber-700">
                          {formatMoneyEGP(summary.due_minor)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-emerald-700">
                          {formatMoneyEGP(summary.paid_minor)}
                        </td>
                        <td className="hidden px-3 py-2 tabular-nums text-slate-600 sm:table-cell">
                          {summary.deals_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="crm-card overflow-hidden rounded-xl">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">{ar.commissions.byProjectTitle}</h3>
          </div>
          {(byProjectQuery.data ?? []).length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-400">
              {ar.commissions.emptyFiltered}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 sm:hidden">
                {(byProjectQuery.data ?? []).map((summary) => (
                  <li key={summary.project_id ?? 'none'} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        {summary.project_name ?? ar.commissions.noProject}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {summary.deals_count} {ar.commissions.colDeals}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colExpected}</span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {formatMoneyEGP(summary.expected_minor)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colDue}</span>
                        <span className="font-semibold text-amber-700 tabular-nums">
                          {formatMoneyEGP(summary.due_minor)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400">{ar.commissions.colPaid}</span>
                        <span className="font-semibold text-emerald-700 tabular-nums">
                          {formatMoneyEGP(summary.paid_minor)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-start text-xs">
                  <thead className="bg-slate-50/70 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-start font-medium">
                        {ar.commissions.colProject}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {ar.commissions.colExpected}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">{ar.commissions.colDue}</th>
                      <th className="px-3 py-2 text-start font-medium">{ar.commissions.colPaid}</th>
                      <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">
                        {ar.commissions.colDeals}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(byProjectQuery.data ?? []).map((summary) => (
                      <tr key={summary.project_id ?? 'none'}>
                        <td className="px-4 py-2 font-medium text-slate-800">
                          {summary.project_name ?? ar.commissions.noProject}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-700">
                          {formatMoneyEGP(summary.expected_minor)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-amber-700">
                          {formatMoneyEGP(summary.due_minor)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 tabular-nums text-emerald-700">
                          {formatMoneyEGP(summary.paid_minor)}
                        </td>
                        <td className="hidden px-3 py-2 tabular-nums text-slate-600 sm:table-cell">
                          {summary.deals_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-400">{ar.commissions.hint}</p>

      {sheets}
    </section>
  );
}
