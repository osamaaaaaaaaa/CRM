import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useActivityActorsQuery, useActivityLogQuery } from '../../features/activityLog/queries';
import {
  AUDITED_TABLES,
  actionLabel,
  actionTone,
  fieldLabel,
  formatFieldValue,
  recordPath,
  recordTitle,
  tableLabel,
} from '../../features/activityLog/labels';
import type { ActivityLogRow } from '../../features/activityLog/types';
import type { Json } from '../../types/database';
import { RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const EMPTY_VALUE = '';

/** jsonb arrives as Json; a row of values is the only shape the log stores. */
function asRecord(value: Json | null): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  // The audit trigger writes jsonb_object_agg over a row, so the value is a plain object.
  return value as Record<string, unknown>;
}

function changeLines(
  row: ActivityLogRow,
  people: Record<string, string>
): { key: string; text: string }[] {
  const after = asRecord(row.after_values);
  const before = asRecord(row.before_values);

  if (row.action === 'insert') {
    return [{ key: 'insert', text: recordTitle(after, row.record_id) }];
  }

  if (row.action === 'delete') {
    return [{ key: 'delete', text: recordTitle(before, row.record_id) }];
  }

  return row.changed_fields.slice(0, 3).map((field) => ({
    key: field,
    text: fillTemplate(ar.activityLog.changedLine, {
      field: fieldLabel(field),
      before: formatFieldValue(row.table_name, field, before?.[field] ?? null, people),
      after: formatFieldValue(row.table_name, field, after?.[field] ?? null, people),
    }),
  }));
}

function ChangeLines({ row, people }: { row: ActivityLogRow; people: Record<string, string> }) {
  const lines = changeLines(row, people);
  const hidden = Math.max(row.changed_fields.length - lines.length, 0);

  return (
    <ul className="space-y-0.5">
      {lines.map((line) => (
        <li key={line.key} className="text-xs text-slate-600">
          {row.action === 'update' ? (
            line.text
          ) : (
            <>
              <span className="font-medium text-slate-700">
                {row.action === 'insert'
                  ? ar.activityLog.insertedRecord
                  : ar.activityLog.deletedRecord}
              </span>
              {': '}
              <span className="text-slate-800">{line.text}</span>
            </>
          )}
        </li>
      ))}
      {row.action === 'update' && hidden > 0 ? (
        <li className="text-[11px] text-slate-400">
          {fillTemplate(ar.activityLog.moreFields, { count: hidden })}
        </li>
      ) : null}
    </ul>
  );
}

export function ActivityLogPage({ tenantRole }: { tenantRole: string | null }) {
  const isAdmin = tenantRole === 'owner' || tenantRole === 'admin';

  const [actorId, setActorId] = useState(EMPTY_VALUE);
  const [table, setTable] = useState(EMPTY_VALUE);
  const [from, setFrom] = useState(EMPTY_VALUE);
  const [to, setTo] = useState(EMPTY_VALUE);

  const invalidRange = Boolean(from && to && from > to);

  const filters = useMemo(
    () => ({
      actorId: actorId || null,
      table: table || null,
      from: invalidRange ? EMPTY_VALUE : from,
      to: invalidRange ? EMPTY_VALUE : to,
    }),
    [actorId, table, from, to, invalidRange]
  );

  const logQuery = useActivityLogQuery(filters, isAdmin && !invalidRange);
  const actorsQuery = useActivityActorsQuery(isAdmin);

  const people = useMemo(() => {
    const map: Record<string, string> = {};
    for (const actor of actorsQuery.data ?? []) {
      if (actor.actor_id && actor.actor_email) map[actor.actor_id] = actor.actor_email;
    }
    return map;
  }, [actorsQuery.data]);

  const personOptions = useMemo<SelectOption[]>(() => {
    const options: SelectOption[] = [{ value: EMPTY_VALUE, label: ar.activityLog.personAll }];
    for (const actor of actorsQuery.data ?? []) {
      if (!actor.actor_id) continue;
      options.push({
        value: actor.actor_id,
        label: actor.actor_email ?? ar.activityLog.systemActor,
        sublabel: String(actor.events),
      });
    }
    return options;
  }, [actorsQuery.data]);

  const tableOptions = useMemo<SelectOption[]>(
    () => [
      { value: EMPTY_VALUE, label: ar.activityLog.tableAll },
      ...AUDITED_TABLES.map((name) => ({ value: name, label: tableLabel(name) })),
    ],
    []
  );

  if (!isAdmin) return <NoPermissionState />;

  const rows = logQuery.data?.pages.flat() ?? [];
  const hasFilters = Boolean(actorId || table || from || to);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.activityLog.title}</h2>
        <p className="text-xs text-slate-500">{ar.activityLog.subtitle}</p>
      </div>

      <div className="crm-card rounded-xl p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SearchableSelect
            label={ar.activityLog.personLabel}
            value={actorId}
            onChange={setActorId}
            options={personOptions}
            size="sm"
          />
          <SearchableSelect
            label={ar.activityLog.tableLabel}
            value={table}
            onChange={setTable}
            options={tableOptions}
            size="sm"
          />
          <Input
            label={ar.activityLog.fromLabel}
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
          <Input
            label={ar.activityLog.toLabel}
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400">{ar.activityLog.dateHint}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasFilters}
            onClick={() => {
              setActorId(EMPTY_VALUE);
              setTable(EMPTY_VALUE);
              setFrom(EMPTY_VALUE);
              setTo(EMPTY_VALUE);
            }}
          >
            {ar.activityLog.clearButton}
          </Button>
        </div>

        {invalidRange ? (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs font-medium text-amber-800">
            {ar.activityLog.invalidRange}
          </p>
        ) : null}
      </div>

      {logQuery.isLoading ? (
        <LoadingState />
      ) : logQuery.isError ? (
        isPermissionError(logQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(logQuery.error)}
            onRetry={() => void logQuery.refetch()}
          />
        )
      ) : rows.length === 0 ? (
        <EmptyState message={hasFilters ? ar.activityLog.emptyFiltered : ar.activityLog.empty} />
      ) : (
        <div className="crm-card overflow-hidden rounded-xl">
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              {fillTemplate(ar.activityLog.countLine, { count: rows.length })}
            </p>
          </div>

          <ul className="divide-y divide-slate-100 lg:hidden">
            {rows.map((row) => {
              const path = recordPath(row.table_name, row.record_id);
              return (
                <li key={row.id} className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${actionTone(
                        row.action
                      )}`}
                    >
                      {actionLabel(row.action)}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatCairoDateTime(row.occurred_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-800">
                      {tableLabel(row.table_name)}
                    </span>
                    {path ? (
                      <Link to={path} className="text-[11px] text-blue-600 hover:underline">
                        {ar.activityLog.openRecord}
                      </Link>
                    ) : (
                      <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                        {row.record_id.slice(0, 8)}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-slate-500" dir="ltr">
                    {row.actor_email ?? ar.activityLog.systemActor}
                  </p>
                  <ChangeLines row={row} people={people} />
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-start font-semibold">{ar.activityLog.colWhen}</th>
                  <th className="px-4 py-2 text-start font-semibold">{ar.activityLog.colWho}</th>
                  <th className="px-4 py-2 text-start font-semibold">{ar.activityLog.colAction}</th>
                  <th className="px-4 py-2 text-start font-semibold">{ar.activityLog.colRecord}</th>
                  <th className="px-4 py-2 text-start font-semibold">{ar.activityLog.colChange}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const path = recordPath(row.table_name, row.record_id);
                  return (
                    <tr key={row.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 align-top text-xs text-slate-500 whitespace-nowrap">
                        {formatCairoDateTime(row.occurred_at)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className="block text-xs font-medium text-slate-700" dir="ltr">
                          {row.actor_email ?? ar.activityLog.systemActor}
                        </span>
                        {row.actor_role ? (
                          <span className="mt-1 inline-block">
                            <RoleBadge role={row.actor_role} />
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${actionTone(
                            row.action
                          )}`}
                        >
                          {actionLabel(row.action)}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className="block text-xs font-semibold text-slate-800">
                          {tableLabel(row.table_name)}
                        </span>
                        {path ? (
                          <Link
                            to={path}
                            className="mt-0.5 block text-[11px] text-blue-600 hover:underline"
                          >
                            {ar.activityLog.openRecord}
                          </Link>
                        ) : (
                          <span
                            className="mt-0.5 block font-mono text-[10px] text-slate-400"
                            dir="ltr"
                          >
                            {row.record_id.slice(0, 8)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <ChangeLines row={row} people={people} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {logQuery.hasNextPage ? (
            <div className="border-t border-slate-100 p-3 text-center">
              <Button
                variant="secondary"
                size="sm"
                disabled={logQuery.isFetchingNextPage}
                onClick={() => void logQuery.fetchNextPage()}
              >
                {ar.activityLog.loadMore}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
