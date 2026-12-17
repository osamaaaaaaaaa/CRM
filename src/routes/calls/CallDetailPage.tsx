import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { callAudioUrl } from '../../features/calls/api';
import { useCallQuery } from '../../features/calls/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { CallAnalysisCard } from '../../components/calls/CallAnalysisCard';
import { CallStatusBadge } from '../../components/ui/Badge';
import { ArrowBackIcon, ClockIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState } from '../../components/ui/StateView';

function durationLabel(seconds: number | null): string {
  if (seconds === null) return ar.calls.durationUnknown;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return fillTemplate(ar.calls.durationSeconds, { seconds: String(rest) });
  return fillTemplate(ar.calls.durationMinutes, {
    minutes: String(minutes),
    seconds: String(rest),
  });
}

/** One call on its own page: the audio, the transcript, and the reading of it. */
export function CallDetailPage() {
  const { id } = useParams<{ id: string }>();
  const callQuery = useCallQuery(id);
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();
  const teamQuery = useTeamQuery();
  const [audio, setAudio] = useState<{ path: string; url: string | null } | null>(null);

  const call = callQuery.data ?? null;
  const filePath = call?.file_path ?? null;

  useEffect(() => {
    if (!filePath) return;
    let alive = true;
    void callAudioUrl(filePath).then((url) => {
      if (alive) setAudio({ path: filePath, url });
    });
    return () => {
      alive = false;
    };
  }, [filePath]);

  const audioUrl = audio && audio.path === filePath ? audio.url : null;

  if (callQuery.isLoading) return <LoadingState />;
  if (callQuery.isError) {
    return (
      <ErrorState message={ar.calls.errors.generic} onRetry={() => void callQuery.refetch()} />
    );
  }
  if (!call) {
    return <ErrorState message={ar.calls.notFound} />;
  }

  const recordName = call.lead_id
    ? ((leadsQuery.data ?? []).find((lead) => lead.id === call.lead_id)?.name ??
      ar.calls.leadFallback)
    : call.deal_id
      ? ((dealsQuery.data ?? []).find((deal) => deal.id === call.deal_id)?.title ??
        ar.calls.dealFallback)
      : ar.calls.recordMissing;
  const recordLink = call.lead_id
    ? `/leads/${call.lead_id}`
    : call.deal_id
      ? `/deals/${call.deal_id}`
      : null;
  const repMember = call.owner_id
    ? ((teamQuery.data ?? []).find((member) => member.user_id === call.owner_id) ?? null)
    : null;
  const rep = repMember ? personName(repMember) : '—';

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to="/calls"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.calls.backToList}</span>
        </Link>
        <CallStatusBadge status={call.status} />
      </div>

      <div className="crm-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              {call.title ?? call.file_name ?? ar.calls.untitled}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {recordLink ? (
                <Link to={recordLink} className="font-medium text-blue-600 hover:underline">
                  {recordName}
                </Link>
              ) : (
                <span>{recordName}</span>
              )}
              <span>·</span>
              <span>{rep}</span>
              <span>·</span>
              <span>{formatCairoDateTime(call.recorded_at)}</span>
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-3 w-3" />
                {durationLabel(call.duration_seconds)}
              </span>
            </p>
          </div>
        </div>

        {audioUrl ? (
          <audio controls src={audioUrl} className="w-full" />
        ) : (
          <p className="text-[11px] text-slate-400">{ar.calls.loadingAudio}</p>
        )}

        <p className="text-[11px] leading-relaxed text-slate-400">{ar.calls.audioPrivateNote}</p>
      </div>

      {call.transcription_error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700">
          {ar.calls.transcriptionFailed}: {call.transcription_error}
        </div>
      ) : null}

      {call.status === 'analysed' ? <CallAnalysisCard call={call} /> : null}

      <div className="crm-card rounded-xl p-5 space-y-2">
        <h2 className="text-xs font-bold text-slate-800">{ar.calls.transcript}</h2>
        <p className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-loose text-slate-700">
          {call.transcript ?? ar.calls.noTranscript}
        </p>
        {call.talk_ratio !== null ? (
          <p className="text-[11px] text-slate-500">
            {ar.calls.talkRatioLine}: {Math.round(Number(call.talk_ratio) * 100)}% ·{' '}
            {fillTemplate(ar.calls.questionsLine, { count: String(call.rep_questions ?? 0) })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
