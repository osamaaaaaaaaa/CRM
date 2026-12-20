import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useStagesQuery } from '../../features/deals/queries';
import { useTeamQuery } from '../../features/team/queries';
import { useAutomationRulesQuery, useAutomationRunsQuery } from '../../features/automation/queries';
import { useDeleteRuleMutation, useUpdateRuleMutation } from '../../features/automation/mutations';
import { describeRule } from '../../features/automation/rules';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import type { AutomationRule } from '../../features/automation/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/useToast';
import { AutomationIcon, EditIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

/**
 * The rules screen. It is deliberately explicit about when a rule runs: this project has
 * no server cron, so the two moments a rule can fire are opening the app and changing the
 * record that triggers it. The line under the title says exactly that, and the manual
 * button runs the same pass the app runs on load, so he can watch it work.
 */
export function AutomationPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const rulesQuery = useAutomationRulesQuery();
  const runsQuery = useAutomationRunsQuery();
  const stagesQuery = useStagesQuery();
  const teamQuery = useTeamQuery();

  const updateRule = useUpdateRuleMutation();
  const deleteRule = useDeleteRuleMutation();
  const { run, isRunning } = useAutomationRunner();

  const [deleteTarget, setDeleteTarget] = useState<AutomationRule | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const context = useMemo(
    () => ({ stages: stagesQuery.data ?? [], members: teamQuery.data ?? [] }),
    [stagesQuery.data, teamQuery.data]
  );

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);
  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);

  const activeCount = rules.filter((rule) => rule.isActive).length;
  const lastRun = runs[0]?.createdAt ?? null;

  const runsByRule = useMemo(() => {
    const map = new Map<string, { count: number; lastAt: string }>();
    for (const entry of runs) {
      const current = map.get(entry.ruleId);
      if (current) {
        current.count += 1;
      } else {
        map.set(entry.ruleId, { count: 1, lastAt: entry.createdAt });
      }
    }
    return map;
  }, [runs]);

  const ruleNames = useMemo(() => new Map(rules.map((rule) => [rule.id, rule.name])), [rules]);

  async function runNow() {
    setActionError(null);
    try {
      const result = await run();
      if (result.failed > 0) {
        notify(
          fillTemplate(ar.automation.runFailed, {
            fired: result.fired,
            failed: result.failed,
          })
        );
      } else if (result.fired > 0) {
        notify(fillTemplate(ar.automation.runFired, { count: result.fired }));
      } else {
        notify(ar.automation.runNothing);
      }
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function toggle(rule: AutomationRule) {
    setActionError(null);
    try {
      await updateRule.mutateAsync({ id: rule.id, patch: { is_active: !rule.isActive } });
      notify(ar.automation.toggleSaved);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setActionError(null);
    try {
      await deleteRule.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
      notify(ar.automation.deleted);
    } catch (error) {
      setActionError(mapErrorToArabic(error, 'save'));
    }
  }

  const headerBlock = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <AutomationIcon className="h-4 w-4 text-blue-600" />
          {ar.automation.title}
        </h2>
        <p className="text-xs text-slate-500">{ar.automation.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => void runNow()} disabled={isRunning}>
          {isRunning ? ar.automation.runNowBusy : ar.automation.runNow}
        </Button>
        <Button size="sm" onClick={() => navigate('/automation/new')}>
          <PlusIcon />
          {ar.automation.newRule}
        </Button>
      </div>
    </div>
  );

  if (rulesQuery.isLoading || runsQuery.isLoading) {
    return (
      <section className="space-y-5">
        {headerBlock}
        <LoadingState />
      </section>
    );
  }

  if (rulesQuery.isError || runsQuery.isError) {
    const error = rulesQuery.error ?? runsQuery.error;
    if (isPermissionError(error)) {
      return (
        <section className="space-y-5">
          {headerBlock}
          <NoPermissionState />
        </section>
      );
    }
    return (
      <section className="space-y-5">
        {headerBlock}
        <ErrorState
          message={mapErrorToArabic(error)}
          onRetry={() => {
            void rulesQuery.refetch();
            void runsQuery.refetch();
          }}
        />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {headerBlock}

      <div className="crm-card space-y-1.5 rounded-xl border-blue-100 bg-blue-50/40 p-4">
        <p className="text-xs leading-relaxed text-slate-700">{ar.automation.scheduleNote}</p>
        <p className="text-xs leading-relaxed text-slate-500">{ar.automation.onceNote}</p>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {actionError}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="crm-card rounded-xl p-4">
          <p className="text-xs text-slate-500">{ar.automation.kpiActive}</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{activeCount}</p>
        </div>
        <div className="crm-card rounded-xl p-4">
          <p className="text-xs text-slate-500">{ar.automation.kpiRuns}</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{runs.length}</p>
        </div>
        <div className="crm-card rounded-xl p-4">
          <p className="text-xs text-slate-500">{ar.automation.kpiLast}</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {lastRun ? formatCairoDateTime(lastRun) : ar.automation.never}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">{ar.automation.rulesSection}</h3>
        {rules.length === 0 ? (
          <EmptyState
            message={`${ar.automation.emptyTitle} — ${ar.automation.emptyBody}`}
            actionLabel={ar.automation.emptyAction}
            onAction={() => navigate('/automation/new')}
          />
        ) : (
          <div className="space-y-2">
            {rules.map((rule) => {
              const stats = runsByRule.get(rule.id);
              return (
                <article key={rule.id} className="crm-card rounded-xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{rule.name}</h4>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            rule.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {rule.isActive ? ar.automation.active : ar.automation.paused}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {describeRule(rule, context)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {stats
                          ? `${fillTemplate(ar.automation.runCount, { count: stats.count })} · ${fillTemplate(
                              ar.automation.lastRun,
                              { when: formatCairoDateTime(stats.lastAt) }
                            )}`
                          : ar.automation.never}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.isActive}
                        aria-label={rule.isActive ? ar.automation.turnOff : ar.automation.turnOn}
                        onClick={() => void toggle(rule)}
                        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors duration-200 ${
                          rule.isActive ? 'justify-end bg-blue-600' : 'justify-start bg-slate-300'
                        }`}
                      >
                        <span className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs" />
                      </button>
                      <Link
                        to={`/automation/${rule.id}/edit`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
                      >
                        <EditIcon className="h-3.5 w-3.5" />
                        {ar.automation.edit}
                      </Link>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeleteTarget(rule)}
                        aria-label={ar.automation.delete}
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">{ar.automation.logSection}</h3>
        {runs.length === 0 ? (
          <div className="crm-card rounded-xl p-6 text-center text-xs text-slate-500">
            {ar.automation.logEmpty}
          </div>
        ) : (
          <div className="crm-card overflow-hidden rounded-xl">
            <table className="w-full text-start text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{ar.automation.logWhen}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.automation.logRule}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.automation.logRecord}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.automation.logWhat}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.automation.logStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                      {formatCairoDateTime(entry.createdAt)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {ruleNames.get(entry.ruleId) ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      <span className="text-slate-400">
                        {ar.automation.recordTypes[entry.recordType]}:{' '}
                      </span>
                      {entry.recordLabel || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {entry.summary || entry.error || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          entry.status === 'done'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {entry.status === 'done'
                          ? ar.automation.statusDone
                          : ar.automation.statusFailed}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={ar.automation.deleteTitle}
        message={ar.automation.deleteMessage}
        confirmLabel={ar.automation.delete}
        isPending={deleteRule.isPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
