import { useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { useTeamQuery } from '../../features/team/queries';
import { emailLocalPart, personName } from '../../features/team/names';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  useActivityActorsQuery,
  useActivityLogPageQuery,
} from '../../features/activityLog/queries';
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
import { DateField } from '../../components/ui/DateField';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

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
  const state = useTableState({
    defaultSort: 'occurred_at',
    defaultDir: 'desc',
    filterKeys: ['actor', 'table', 'from', 'to'],
  });
  const actorId = state.filters.actor ?? '';
  const table = state.filters.table ?? '';
  const from = state.filters.from ?? '';
  const to = state.filters.to ?? '';
  const invalidRange = Boolean(from && to && from > to);

  const logQuery = useActivityLogPageQuery(
    {
      actorId: actorId || null,
      table: table || null,
      from: invalidRange ? EMPTY_VALUE : from,
      to: invalidRange ? EMPTY_VALUE : to,
    },
    state.page,
    state.pageSize,
    state.dir,
    isAdmin && !invalidRange
  );
  const actorsQuery = useActivityActorsQuery(isAdmin);

  // The audit rows carry the actor's address; the app names people by name, so the
  // tenant's member list turns an address back into one, and an actor who has left the
  // tenant falls back to the handle in front of the `@`.
  const teamQuery = useTeamQuery();
  const namesByEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of teamQuery.data ?? []) {
      const address = (member.email ?? '').trim().toLowerCase();
      const name = personName(member);
      if (address && name) map.set(address, name);
    }
    return map;
  }, [teamQuery.data]);

  const nameForActor = useCallback(
    (address: string | null | undefined): string => {
      const key = (address ?? '').trim().toLowerCase();
      return (key ? namesByEmail.get(key) : undefined) ?? emailLocalPart(address);
    },
    [namesByEmail]
  );

  const people = useMemo(() => {
    const map: Record<string, string> = {};
    for (const actor of actorsQuery.data ?? []) {
      if (actor.actor_id && actor.actor_email)
        map[actor.actor_id] = nameForActor(actor.actor_email);
    }
    return map;
  }, [actorsQuery.data, nameForActor]);

  const personOptions = useMemo<SelectOption[]>(() => {
    const options: SelectOption[] = [{ value: EMPTY_VALUE, label: ar.activityLog.personAll }];
    for (const actor of actorsQuery.data ?? []) {
      if (!actor.actor_id) continue;
      options.push({
        value: actor.actor_id,
        label: nameForActor(actor.actor_email) || ar.activityLog.systemActor,
        sublabel: String(actor.events),
      });
    }
    return options;
  }, [actorsQuery.data, nameForActor]);

  const tableOptions = useMemo<SelectOption[]>(
    () => [
      { value: EMPTY_VALUE, label: ar.activityLog.tableAll },
      ...AUDITED_TABLES.map((name) => ({ value: name, label: tableLabel(name) })),
    ],
    []
  );

  const rows = logQuery.data?.rows ?? [];
  const total = logQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, logQuery.isSuccess);
  const hasFilters = Boolean(actorId || table || from || to);

  if (!isAdmin) return <NoPermissionState />;

  const columns: Array<Column<ActivityLogRow>> = [
    {
      key: 'when',
      header: ar.activityLog.colWhen,
      sortKey: 'occurred_at',
      cell: (row) => (
        <span className="text-xs whitespace-nowrap text-slate-500 tabular-nums">
          {formatCairoDateTime(row.occurred_at)}
        </span>
      ),
    },
    {
      key: 'who',
      header: ar.activityLog.colWho,
      hideBelow: 'sm',
      cell: (row) => (
        <div className="min-w-0">
          <span className="block text-xs font-medium text-slate-700" dir="ltr">
            {row.actor_email ?? ar.activityLog.systemActor}
          </span>
          {row.actor_role ? (
            <span className="mt-1 inline-block">
              <RoleBadge role={row.actor_role} />
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'action',
      header: ar.activityLog.colAction,
      cell: (row) => (
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${actionTone(
            row.action
          )}`}
        >
          {actionLabel(row.action)}
        </span>
      ),
    },
    {
      key: 'record',
      header: ar.activityLog.colRecord,
      hideBelow: 'md',
      cell: (row) => {
        const path = recordPath(row.table_name, row.record_id);
        return (
          <div>
            <span className="block text-xs font-semibold text-slate-800">
              {tableLabel(row.table_name)}
            </span>
            {path ? (
              <Link to={path} className="mt-0.5 block text-[11px] text-blue-600 hover:underline">
                {ar.activityLog.openRecord}
              </Link>
            ) : (
              <span className="mt-0.5 block font-mono text-[10px] text-slate-400" dir="ltr">
                {row.record_id.slice(0, 8)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'change',
      header: ar.activityLog.colChange,
      cell: (row) => <ChangeLines row={row} people={people} />,
    },
  ];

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
            onChange={(value) => state.setFilter('actor', value)}
            options={personOptions}
            size="sm"
          />
          <SearchableSelect
            label={ar.activityLog.tableLabel}
            value={table}
            onChange={(value) => state.setFilter('table', value)}
            options={tableOptions}
            size="sm"
          />
          <DateField
            label={ar.activityLog.fromLabel}
            value={from}
            onChange={(day) => state.setFilter('from', day)}
          />
          <DateField
            label={ar.activityLog.toLabel}
            value={to}
            onChange={(day) => state.setFilter('to', day)}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400">{ar.activityLog.dateHint}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasFilters}
            onClick={() => state.clearFilters()}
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

      {logQuery.isError ? (
        isPermissionError(logQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(logQuery.error)}
            onRetry={() => void logQuery.refetch()}
          />
        )
      ) : logQuery.isSuccess && total === 0 && !hasFilters ? (
        <div className="crm-card rounded-xl">
          <EmptyState message={ar.activityLog.empty} />
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={logQuery.isPending}
          isFetching={logQuery.isFetching}
          isFiltered={hasFilters}
          emptyMessage={hasFilters ? ar.activityLog.emptyFiltered : ar.activityLog.empty}
          rowKey={(row) => String(row.id)}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          renderCard={(row) => {
            const path = recordPath(row.table_name, row.record_id);
            return (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${actionTone(
                      row.action
                    )}`}
                  >
                    {actionLabel(row.action)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {formatCairoDateTime(row.occurred_at)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-slate-800">{tableLabel(row.table_name)}</span>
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
              </div>
            );
          }}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={logQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
