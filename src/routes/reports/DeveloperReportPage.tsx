import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useUnitHoldsQuery } from '../../features/reservations/queries';
import { useUnitVisitsForReportsQuery } from '../../features/visits/queries';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitsQuery } from '../../features/units/queries';
import { useDealsQuery, useStagesQuery } from '../../features/deals/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { useTeamQuery } from '../../features/team/queries';
import { useBrokersQuery } from '../../features/brokers/queries';
import { useAllMatchCriteriaQuery } from '../../features/matching/queries';
import { useTenantModules } from '../../features/modules/api';
import { buildDeveloperReport, type DeveloperRow } from '../../features/reports/developer';
import { RANGE_PRESETS, resolveRange, type RangePreset } from '../../features/reports/range';
import { useNow } from '../../features/reminders/useNow';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { personName } from '../../features/team/names';
import { Button } from '../../components/ui/Button';
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { ArrowBackIcon, PrintIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

function percent(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

/**
 * «تقرير للمطور»: leads, visits, reservations and contracts per project, with the
 * rate between each step and the rep and broker breakdown behind them. Prints
 * through the browser's own print dialog, the way the invoice and the quotation do.
 */
export function DeveloperReportPage() {
  const now = useNow(60_000);
  const { isEnabled } = useTenantModules();

  const [preset, setPreset] = useState<RangePreset>('last_30');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [projectId, setProjectId] = useState('');

  const projectsQuery = useProjectsQuery();
  const unitsQuery = useUnitsQuery();
  const visitsQuery = useUnitVisitsForReportsQuery({ enabled: isEnabled('visits') });
  const holdsQuery = useUnitHoldsQuery();
  const dealsQuery = useDealsQuery();
  const stagesQuery = useStagesQuery();
  const leadsQuery = useLeadsQuery();
  const teamQuery = useTeamQuery();
  const brokersQuery = useBrokersQuery();
  const criteriaQuery = useAllMatchCriteriaQuery();

  const bounds = useMemo(
    () => resolveRange(preset, now, { from: customFrom, to: customTo }),
    [preset, now, customFrom, customTo]
  );

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const selectedProject = projects.find((project) => project.id === projectId) ?? null;

  const report = useMemo(
    () =>
      buildDeveloperReport(
        {
          projects: selectedProject ? [selectedProject] : projects,
          units: unitsQuery.data ?? [],
          visits: visitsQuery.data ?? [],
          holds: holdsQuery.data ?? [],
          deals: dealsQuery.data ?? [],
          stages: stagesQuery.data ?? [],
          leads: leadsQuery.data ?? [],
          criteria: criteriaQuery.data ?? [],
          brokers: brokersQuery.data ?? [],
          repName: (userId) => {
            if (!userId) return '';
            const member = (teamQuery.data ?? []).find((item) => item.user_id === userId);
            return member ? personName(member) : '';
          },
        },
        bounds
      ),
    [
      selectedProject,
      projects,
      unitsQuery.data,
      visitsQuery.data,
      holdsQuery.data,
      dealsQuery.data,
      stagesQuery.data,
      leadsQuery.data,
      criteriaQuery.data,
      brokersQuery.data,
      teamQuery.data,
      bounds,
    ]
  );

  /**
   * The report measures projects, visits, reservations and contracts per project, so a company
   * that sells goods has nothing it could show here. It is not offered at all: an empty report
   * or a locked one would both advertise an activity the company is not in.
   */
  if (!isEnabled('projects')) return <Navigate to="/reports" replace />;

  if (projectsQuery.isLoading || stagesQuery.isLoading) return <LoadingState />;

  const firstError =
    projectsQuery.error ?? stagesQuery.error ?? dealsQuery.error ?? leadsQuery.error;
  if (firstError) {
    if (isPermissionError(firstError)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(firstError)}
        onRetry={() => {
          void projectsQuery.refetch();
          void stagesQuery.refetch();
          void dealsQuery.refetch();
        }}
      />
    );
  }

  const projectOptions = [
    { value: '', label: ar.reports.developer.allProjects },
    ...projects.map((project) => ({
      value: project.id,
      label: project.developer ? `${project.name} — ${project.developer}` : project.name,
    })),
  ];

  function stepValue(
    row: DeveloperRow,
    key: 'leads' | 'visits' | 'reservations' | 'dealsWon'
  ): string {
    if (key === 'visits') {
      return fillTemplate(ar.reports.developer.visitsValue, {
        done: row.visitsDone,
        total: row.visits,
      });
    }
    if (key === 'dealsWon') return String(row.dealsWon);
    return String(row[key]);
  }

  const steps: Array<{ key: 'leads' | 'visits' | 'reservations' | 'dealsWon'; label: string }> = [
    { key: 'leads', label: ar.reports.developer.leads },
    { key: 'visits', label: ar.reports.developer.visits },
    { key: 'reservations', label: ar.reports.developer.reservations },
    { key: 'dealsWon', label: ar.reports.developer.deals },
  ];

  return (
    <section className="space-y-5">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            to="/reports"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50"
          >
            <ArrowBackIcon />
            <span>{ar.reports.developer.backToReports}</span>
          </Link>
          <h2 className="mt-2 text-lg font-bold text-slate-900">{ar.reports.developer.title}</h2>
          <p className="text-xs text-slate-500">{ar.reports.developer.subtitle}</p>
        </div>
        <Button size="sm" onClick={() => window.print()}>
          <PrintIcon />
          {ar.reports.developer.printButton}
        </Button>
      </div>

      <div className="print-hidden crm-card rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{ar.reports.rangeLabel}</span>
          <div className="flex flex-wrap gap-1.5">
            {RANGE_PRESETS.map((key) => {
              const active = key === preset;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPreset(key)}
                  className={`h-8 rounded-md border px-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ar.reports.presets[key]}
                </button>
              );
            })}
          </div>
        </div>

        {preset === 'custom' ? (
          <div className="grid max-w-sm grid-cols-1 gap-2 sm:grid-cols-2">
            <DateField label={ar.reports.customFrom} value={customFrom} onChange={setCustomFrom} />
            <DateField label={ar.reports.customTo} value={customTo} onChange={setCustomTo} />
          </div>
        ) : null}

        <div className="max-w-sm">
          <SearchableSelect
            label={ar.reports.developer.projectLabel}
            value={projectId}
            onChange={setProjectId}
            options={projectOptions}
            size="sm"
          />
        </div>
      </div>

      <div className="hidden print:block">
        <h2 className="text-lg font-bold text-slate-900">{ar.reports.developer.printTitle}</h2>
        <p className="text-xs text-slate-500">
          {fillTemplate(ar.reports.developer.rangeLine, {
            from: bounds.fromKey,
            to: bounds.toKey,
          })}
        </p>
      </div>

      <div className="space-y-3">
        <div className="crm-card rounded-xl p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-bold text-slate-900">
              {selectedProject ? selectedProject.name : ar.reports.developer.allProjects}
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              {fillTemplate(ar.reports.developer.rangeLine, {
                from: bounds.fromKey,
                to: bounds.toKey,
              })}
            </p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {steps.map((step) => (
              <div
                key={step.key}
                className="min-w-0 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3"
              >
                <p className="text-xs text-slate-500">{step.label}</p>
                <p className="text-lg font-bold tabular-nums text-slate-900">
                  {stepValue(report.totals, step.key)}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center rounded border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
              {fillTemplate(ar.reports.developer.rateChip, {
                label: ar.reports.developer.leadsToVisits,
                value: percent(report.totals.conversions.leadsToVisits),
              })}
            </span>
            <span className="inline-flex items-center rounded border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
              {fillTemplate(ar.reports.developer.rateChip, {
                label: ar.reports.developer.visitsToReservations,
                value: percent(report.totals.conversions.visitsToReservations),
              })}
            </span>
            <span className="inline-flex items-center rounded border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
              {fillTemplate(ar.reports.developer.rateChip, {
                label: ar.reports.developer.reservationsToDeals,
                value: percent(report.totals.conversions.reservationsToDeals),
              })}
            </span>
            <span className="inline-flex items-center rounded border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
              {fillTemplate(ar.reports.developer.rateChip, {
                label: ar.reports.developer.leadsToDeals,
                value: percent(report.totals.conversions.leadsToDeals),
              })}
            </span>
            <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600">
              {fillTemplate(ar.reports.developer.valueChip, {
                value: formatMoneyEGP(report.totals.dealsValueMinor),
              })}
            </span>
          </div>
        </div>

        {selectedProject ? null : (
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-500">
              {ar.reports.developer.byProjectTitle}
            </p>
            <ul className="space-y-2">
              {report.rows.map((row) => (
                <li
                  key={row.projectId}
                  className="crm-card min-w-0 rounded-xl p-3.5 space-y-2 break-inside-avoid"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="break-words text-sm font-semibold text-slate-900">
                      {row.projectName}
                    </p>
                    <p className="text-xs text-slate-500">{row.developer ?? ''}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {steps.map((step) => (
                      <div key={step.key} className="min-w-0">
                        <p className="text-xs text-slate-400">{step.label}</p>
                        <p className="text-sm font-bold tabular-nums text-slate-800">
                          {stepValue(row, step.key)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                      {fillTemplate(ar.reports.developer.rateChip, {
                        label: ar.reports.developer.leadsToVisits,
                        value: percent(row.conversions.leadsToVisits),
                      })}
                    </span>
                    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                      {fillTemplate(ar.reports.developer.rateChip, {
                        label: ar.reports.developer.visitsToReservations,
                        value: percent(row.conversions.visitsToReservations),
                      })}
                    </span>
                    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                      {fillTemplate(ar.reports.developer.rateChip, {
                        label: ar.reports.developer.reservationsToDeals,
                        value: percent(row.conversions.reservationsToDeals),
                      })}
                    </span>
                    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                      {fillTemplate(ar.reports.developer.valueChip, {
                        value: formatMoneyEGP(row.dealsValueMinor),
                      })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="crm-card rounded-xl p-3.5 space-y-2">
            <p className="text-xs font-bold text-slate-500">{ar.reports.developer.repsTitle}</p>
            {report.reps.length === 0 ? (
              <p className="text-xs text-slate-400">{ar.reports.developer.emptyReps}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {report.reps.map((row) => (
                  <li
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="min-w-0 break-words text-xs font-semibold text-slate-800">
                      {row.label === '' ? ar.reports.developer.unassigned : row.label}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {fillTemplate(ar.reports.developer.repLine, {
                        visits: row.visits,
                        reservations: row.reservations,
                        deals: row.dealsWon,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="crm-card rounded-xl p-3.5 space-y-2">
            <p className="text-xs font-bold text-slate-500">{ar.reports.developer.brokersTitle}</p>
            {report.brokers.length === 0 ? (
              <p className="text-xs text-slate-400">{ar.reports.developer.emptyBrokers}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {report.brokers.map((row) => (
                  <li
                    key={row.key}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="min-w-0 break-words text-xs font-semibold text-slate-800">
                      {row.label}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {fillTemplate(ar.reports.developer.brokerLine, {
                        deals: row.dealsWon,
                        value: formatMoneyEGP(row.dealsValueMinor),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-400">{ar.reports.developer.footnote}</p>
      </div>
    </section>
  );
}
