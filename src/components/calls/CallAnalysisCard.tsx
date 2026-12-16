import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { formatCairoDate } from '../../lib/format';
import { usePushNextStepTaskMutation } from '../../features/calls/mutations';
import type { CallRecording } from '../../features/calls/types';
import { CallToneBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { CheckIcon, ClockIcon, PlusIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';

function toneBarClass(tone: string | null): string {
  switch (tone) {
    case 'متحمس':
      return 'bg-emerald-500';
    case 'متردد':
      return 'bg-amber-500';
    case 'رافض':
      return 'bg-rose-500';
    default:
      return 'bg-slate-400';
  }
}

function objectionsOf(call: CallRecording): { text: string; status: 'answered' | 'open' }[] {
  const raw = call.objections;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item !== 'object' || item === null) return null;
      const record = item as Record<string, unknown>;
      const text = typeof record.text === 'string' ? record.text : '';
      if (text === '') return null;
      return {
        text,
        status: record.status === 'answered' ? ('answered' as const) : ('open' as const),
      };
    })
    .filter((item): item is { text: string; status: 'answered' | 'open' } => item !== null);
}

/**
 * The reading of one call: summary, objections, the agreed next step, and the
 * tone and buying intent. Everything here is what the model read off the
 * transcript, so the card says that out loud instead of presenting it as fact.
 */
export function CallAnalysisCard({ call }: { call: CallRecording }) {
  const { notify } = useToast();
  const pushTask = usePushNextStepTaskMutation();
  const [pushed, setPushed] = useState(false);

  const objections = objectionsOf(call);
  const answered = objections.filter((item) => item.status === 'answered').length;
  const reason =
    call.analysis && typeof call.analysis === 'object' && !Array.isArray(call.analysis)
      ? ((call.analysis as Record<string, unknown>).tone_reason as string | undefined)
      : undefined;

  const onPush = () => {
    pushTask.mutate(call, {
      onSuccess: () => {
        setPushed(true);
        notify(ar.calls.analysis.taskPushed);
      },
      onError: () => notify(ar.calls.analysis.taskFailed),
    });
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-bold text-slate-800">{ar.calls.analysis.title}</h4>
          <CallToneBadge tone={call.tone} />
        </div>
        <p className="max-w-sm text-[11px] leading-relaxed text-slate-400">
          {ar.calls.analysis.disclaimer}
        </p>
      </div>

      <div className="space-y-1">
        <p className="text-[11px] font-semibold text-slate-500">{ar.calls.analysis.summary}</p>
        <p className="text-xs leading-relaxed text-slate-700">
          {call.summary ?? ar.calls.analysis.noSummary}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-[11px] font-semibold text-slate-500">{ar.calls.analysis.intent}</p>
          <p className="text-lg font-bold text-slate-900">
            {call.intent_score ?? '—'}
            <span className="ms-1 text-[11px] font-medium text-slate-400">
              {ar.calls.analysis.intentOutOf}
            </span>
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${toneBarClass(call.tone)}`}
              style={{ width: `${Math.max(0, Math.min(100, call.intent_score ?? 0))}%` }}
            />
          </div>
          {reason ? <p className="text-[11px] leading-relaxed text-slate-500">{reason}</p> : null}
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-[11px] font-semibold text-slate-500">
            {ar.calls.analysis.objections} ({answered}/{objections.length})
          </p>
          {objections.length === 0 ? (
            <p className="text-xs text-slate-400">{ar.calls.analysis.noObjections}</p>
          ) : (
            <ul className="space-y-1.5">
              {objections.map((item, index) => (
                <li
                  key={`${item.text}-${index}`}
                  className="flex items-start gap-1.5 text-xs leading-relaxed"
                >
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.status === 'answered' ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span className="text-slate-700">{item.text}</span>
                  <span
                    className={`shrink-0 text-[10px] font-medium ${
                      item.status === 'answered' ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {item.status === 'answered'
                      ? ar.calls.analysis.objectionAnswered
                      : ar.calls.analysis.objectionOpen}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3 space-y-2">
        <p className="text-[11px] font-semibold text-blue-700">{ar.calls.analysis.nextStep}</p>
        <p className="text-xs leading-relaxed text-slate-700">
          {call.next_step ?? ar.calls.analysis.noNextStep}
        </p>
        {call.next_step_due ? (
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
            <ClockIcon className="h-3 w-3" />
            {ar.calls.analysis.nextStepDue}: {formatCairoDate(call.next_step_due)}
          </p>
        ) : null}
        {call.next_step ? (
          <div>
            <Button
              size="sm"
              variant="secondary"
              onClick={onPush}
              disabled={pushed || pushTask.isPending}
            >
              {pushed ? <CheckIcon /> : <PlusIcon />}
              {pushed ? ar.calls.analysis.taskPushed : ar.calls.analysis.pushTask}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
