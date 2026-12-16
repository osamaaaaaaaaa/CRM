import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { useCallsQuery } from '../../features/calls/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useTeamQuery } from '../../features/team/queries';
import { CallStatusBadge, CallToneBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PhoneIcon, ReportsIcon } from '../../components/ui/Icons';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateView';

function durationLabel(seconds: number | null): string {
  if (seconds === null) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return fillTemplate(ar.calls.durationSeconds, { seconds: String(rest) });
  return fillTemplate(ar.calls.durationMinutes, {
    minutes: String(minutes),
    seconds: String(rest),
  });
}

/**
 * كل المكالمات اللي على الشركة: العميل أو الصفقة، المندوب، المدة، ومزاج العميل.
 * الفلتر بالمندوب هو اللي بيتسأل عنه أكتر، فمكانه فوق الجدول على طول.
 */
export function CallsPage() {
  const navigate = useNavigate();
  const callsQuery = useCallsQuery();
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();
  const teamQuery = useTeamQuery();
  const [repId, setRepId] = useState('');

  const leadsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const lead of leadsQuery.data ?? []) map.set(lead.id, lead.name);
    return map;
  }, [leadsQuery.data]);

  const dealsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const deal of dealsQuery.data ?? []) map.set(deal.id, deal.title);
    return map;
  }, [dealsQuery.data]);

  const repNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of teamQuery.data ?? []) map.set(member.user_id, member.email);
    return map;
  }, [teamQuery.data]);

  const rows = useMemo(() => {
    const all = callsQuery.data ?? [];
    return repId === '' ? all : all.filter((call) => call.owner_id === repId);
  }, [callsQuery.data, repId]);

  const analysed = rows.filter((call) => call.status === 'analysed').length;

  if (callsQuery.isLoading) return <LoadingState />;
  if (callsQuery.isError) {
    return (
      <ErrorState message={ar.calls.errors.generic} onRetry={() => void callsQuery.refetch()} />
    );
  }

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <PhoneIcon className="h-5 w-5 text-blue-600" />
            {ar.calls.pageTitle}
          </h1>
          <p className="text-xs text-slate-500">{ar.calls.pageHint}</p>
        </div>
        <Link
          to="/calls/report"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          <ReportsIcon className="h-4 w-4" />
          {ar.calls.reportLink}
        </Link>
      </div>

      <div className="crm-card rounded-xl p-4 flex flex-wrap items-end gap-3">
        <div className="w-64">
          <label
            className="mb-1 block text-[11px] font-semibold text-slate-500"
            htmlFor="rep-filter"
          >
            {ar.calls.repFilter}
          </label>
          <select
            id="rep-filter"
            value={repId}
            onChange={(event) => setRepId(event.target.value)}
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
          >
            <option value="">{ar.calls.allReps}</option>
            {(teamQuery.data ?? []).map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {member.email}
              </option>
            ))}
          </select>
        </div>
        <p className="text-[11px] text-slate-500">
          {fillTemplate(ar.calls.counts, {
            total: String(rows.length),
            analysed: String(analysed),
          })}
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          message={ar.calls.pageEmpty}
          actionLabel={ar.calls.pageEmptyAction}
          onAction={() => navigate('/leads')}
        />
      ) : (
        <div className="crm-card overflow-x-auto rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableRecord}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableRep}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableWhen}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableDuration}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableTone}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableIntent}</th>
                <th className="px-3 py-2 font-semibold">{ar.calls.tableStatus}</th>
                <th className="px-3 py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.map((call) => {
                const recordName = call.lead_id
                  ? (leadsById.get(call.lead_id) ?? ar.calls.leadFallback)
                  : call.deal_id
                    ? (dealsById.get(call.deal_id) ?? ar.calls.dealFallback)
                    : ar.calls.recordMissing;
                return (
                  <tr key={call.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                    <td className="px-3 py-2">
                      <span className="font-medium text-slate-800">{recordName}</span>
                      <span className="ms-1 text-[10px] text-slate-400">
                        {call.lead_id ? ar.calls.lead : ar.calls.deal}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {call.owner_id ? (repNameById.get(call.owner_id) ?? '—') : '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {formatCairoDateTime(call.recorded_at)}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {durationLabel(call.duration_seconds)}
                    </td>
                    <td className="px-3 py-2">
                      {call.tone ? (
                        <CallToneBadge tone={call.tone} />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {call.intent_score === null ? '—' : `${call.intent_score}/100`}
                    </td>
                    <td className="px-3 py-2">
                      <CallStatusBadge status={call.status} />
                    </td>
                    <td className="px-3 py-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/calls/${call.id}`)}
                      >
                        {ar.calls.open}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="crm-card rounded-xl p-4">
        <p className="mb-2 text-[11px] font-semibold text-slate-500">{ar.calls.addHintTitle}</p>
        <p className="text-xs leading-relaxed text-slate-600">{ar.calls.addHintBody}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link
            to="/leads"
            className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
          >
            {ar.calls.goLeads}
          </Link>
          <Link
            to="/deals"
            className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
          >
            {ar.calls.goDeals}
          </Link>
        </div>
      </div>
    </section>
  );
}
