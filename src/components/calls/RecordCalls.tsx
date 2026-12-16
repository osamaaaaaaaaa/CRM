import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import {
  MAX_AUDIO_BYTES,
  MAX_AUDIO_SECONDS,
  audioMimeFor,
  callAudioUrl,
  createCall,
  isSupportedAudio,
  readAudioDuration,
  uploadCallAudio,
  updateCall,
} from '../../features/calls/api';
import {
  analyseCallTranscript,
  readAudioBase64,
  transcribeCallAudio,
  CallsError,
} from '../../features/calls/client';
import { callsKeys, useCallsForTargetQuery } from '../../features/calls/queries';
import type { CallRecording, CallTarget } from '../../features/calls/types';
import { CallStatusBadge, CallToneBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ClockIcon, PhoneIcon, UploadIcon } from '../ui/Icons';
import { useToast } from '../ui/useToast';
import { CallAnalysisCard } from './CallAnalysisCard';
import { ErrorState } from '../ui/StateView';

type Phase = 'idle' | 'uploading' | 'transcribing' | 'analysing' | 'saving';

function durationLabel(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return ar.calls.durationUnknown;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return fillTemplate(ar.calls.durationSeconds, { seconds: String(rest) });
  return fillTemplate(ar.calls.durationMinutes, {
    minutes: String(minutes),
    seconds: String(rest),
  });
}

function errorText(error: unknown): string {
  if (error instanceof CallsError) {
    switch (error.code) {
      case 'timeout':
        return ar.calls.errors.timeout;
      case 'too_large':
        return ar.calls.errors.tooLarge;
      case 'not_configured':
        return ar.calls.errors.notConfigured;
      case 'unauthorized':
        return ar.calls.errors.unauthorized;
      case 'network':
        return ar.calls.errors.network;
      default:
        return ar.calls.errors.generic;
    }
  }
  return ar.calls.errors.generic;
}

function CallRow({
  call,
  open,
  onToggle,
}: {
  call: CallRecording;
  open: boolean;
  onToggle: () => void;
}) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);

  const onToggleWithAudio = async () => {
    onToggle();
    if (audioUrl || loadingAudio) return;
    setLoadingAudio(true);
    const url = await callAudioUrl(call.file_path);
    setAudioUrl(url);
    setLoadingAudio(false);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-xs font-semibold text-slate-800">
            {call.title ?? call.file_name ?? ar.calls.untitled}
          </p>
          <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>{formatCairoDateTime(call.recorded_at)}</span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="h-3 w-3" />
              {durationLabel(call.duration_seconds)}
            </span>
            <CallStatusBadge status={call.status} />
            {call.status === 'analysed' ? <CallToneBadge tone={call.tone} /> : null}
            {call.intent_score !== null ? (
              <span className="font-medium text-slate-600">
                {ar.calls.analysis.intent}: {call.intent_score}/100
              </span>
            ) : null}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onToggleWithAudio}>
          {open ? ar.calls.hideTranscript : ar.calls.showTranscript}
        </Button>
      </div>

      {call.transcription_error ? (
        <p className="mx-3 mb-3 rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] leading-relaxed text-rose-700">
          {ar.calls.transcriptionFailed}: {call.transcription_error}
        </p>
      ) : null}

      {open ? (
        <div className="space-y-3 border-t border-slate-100 p-3">
          {loadingAudio ? (
            <p className="text-[11px] text-slate-400">{ar.calls.loadingAudio}</p>
          ) : null}
          {audioUrl ? <audio controls src={audioUrl} className="w-full" /> : null}
          <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-500">{ar.calls.transcript}</p>
            <p className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 text-xs leading-loose text-slate-700">
              {call.transcript ?? ar.calls.noTranscript}
            </p>
          </div>
          {call.status === 'analysed' ? <CallAnalysisCard call={call} /> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The calls on one lead or deal: the upload action and every call recorded on
 * the record, with the transcript and the reading of it. The audio is a private
 * object; it is played through a short-lived signed URL.
 */
export function RecordCalls({
  target,
  currentUserId = null,
}: {
  target: CallTarget;
  currentUserId?: string | null;
}) {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const callsQuery = useCallsForTargetQuery(target);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(currentUserId ?? null);

  useEffect(() => {
    if (currentUserId) return;
    void supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null);
    });
  }, [currentUserId]);

  const busy = phase !== 'idle';

  const onPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    setError(null);
    setDuration(null);
    if (!picked) {
      setFile(null);
      return;
    }
    if (!isSupportedAudio(picked)) {
      setError(ar.calls.errors.badType);
      setFile(null);
      return;
    }
    if (picked.size > MAX_AUDIO_BYTES) {
      setError(ar.calls.errors.tooLarge);
      setFile(null);
      return;
    }
    const seconds = await readAudioDuration(picked);
    if (seconds !== null && seconds > MAX_AUDIO_SECONDS) {
      setError(ar.calls.errors.tooLong);
      setFile(null);
      return;
    }
    setDuration(seconds);
    setFile(picked);
  };

  const reset = () => {
    setFile(null);
    setDuration(null);
    setPhase('idle');
    if (inputRef.current) inputRef.current.value = '';
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    const callId = crypto.randomUUID();
    const mimeType = audioMimeFor(file);
    let created: CallRecording | null = null;

    try {
      setPhase('uploading');
      const path = await uploadCallAudio({ tenantId: target.tenantId, callId, file, mimeType });
      created = await createCall({
        id: callId,
        tenant_id: target.tenantId,
        lead_id: target.kind === 'lead' ? target.id : null,
        deal_id: target.kind === 'deal' ? target.id : null,
        owner_id: userId,
        title: fillTemplate(ar.calls.callTitle, { name: target.name }),
        recorded_at: new Date().toISOString(),
        duration_seconds: duration,
        file_path: path,
        file_name: file.name,
        file_size_bytes: file.size,
        mime_type: mimeType,
        status: 'transcribing',
      });
      setOpenId(callId);

      setPhase('transcribing');
      let transcript: string;
      try {
        const audioBase64 = await readAudioBase64(file);
        const result = await transcribeCallAudio(audioBase64, mimeType);
        transcript = result.transcript;
        created = await updateCall(callId, {
          status: 'transcribed',
          transcript: result.transcript,
          rep_word_count: result.speakers.repWords ?? null,
          customer_word_count: result.speakers.customerWords ?? null,
          talk_ratio: result.speakers.talkRatio ?? null,
          rep_questions: result.speakers.repQuestions ?? null,
        });
      } catch (transcribeError) {
        const message = errorText(transcribeError);
        await updateCall(callId, {
          status: 'failed',
          transcription_error: message.slice(0, 400),
        }).catch(() => undefined);
        setError(`${ar.calls.transcriptionFailed} ${message}`);
        return;
      }

      setPhase('analysing');
      try {
        const reading = await analyseCallTranscript({
          transcript,
          context: fillTemplate(ar.calls.analysisContext, { name: target.name }),
          callDate: new Date().toISOString().slice(0, 10),
        });
        setPhase('saving');
        const objections = reading.objections;
        created = await updateCall(callId, {
          status: 'analysed',
          summary: reading.summary,
          objections: objections as unknown as CallRecording['objections'],
          next_step: reading.nextStep,
          next_step_due: reading.nextStepDue,
          tone: reading.tone,
          intent_score: reading.intentScore,
          analysis: reading.raw as unknown as CallRecording['analysis'],
          analysed_at: new Date().toISOString(),
          objections_total: objections.length,
          objections_answered: objections.filter((item) => item.status === 'answered').length,
          transcription_error: null,
        });
      } catch (analyseError) {
        await updateCall(callId, {
          transcription_error: `${ar.calls.analysisFailed} ${errorText(analyseError)}`.slice(
            0,
            400
          ),
        }).catch(() => undefined);
        setError(ar.calls.analysisFailed);
        return;
      }

      notify(ar.calls.uploadDone);
      reset();
    } catch (uploadError) {
      setError(errorText(uploadError));
      if (created) {
        await updateCall(created.id, {
          status: 'failed',
          transcription_error: errorText(uploadError).slice(0, 400),
        }).catch(() => undefined);
      }
    } finally {
      setPhase('idle');
      void queryClient.invalidateQueries({ queryKey: callsKeys.all });
    }
  };

  const phaseLabel: Record<Phase, string> = {
    idle: '',
    uploading: ar.calls.phases.uploading,
    transcribing: ar.calls.phases.transcribing,
    analysing: ar.calls.phases.analysing,
    saving: ar.calls.phases.saving,
  };

  const calls = callsQuery.data ?? [];

  return (
    <div className="crm-card animate-card-rise rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <PhoneIcon className="h-4 w-4" />
            {ar.calls.sectionTitle}
          </h3>
          <p className="text-xs text-slate-500">{ar.calls.sectionHint}</p>
        </div>
        <span className="text-[11px] text-slate-400">{ar.calls.consentShort}</span>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">
        {ar.calls.consent}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] text-slate-500">{ar.calls.limits}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm,.aac,.3gp"
            onChange={onPick}
            disabled={busy}
            className="block w-full max-w-sm cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-xs text-slate-600 file:me-2 file:cursor-pointer file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          />
          <Button size="sm" onClick={run} disabled={busy || !file}>
            <UploadIcon className="h-3.5 w-3.5" />
            {ar.calls.upload}
          </Button>
        </div>
        {file ? (
          <p className="text-[11px] text-slate-600">
            {fillTemplate(ar.calls.picked, {
              name: file.name,
              size: (file.size / 1024 / 1024).toFixed(2),
              duration: durationLabel(duration),
            })}
          </p>
        ) : null}
        {busy ? (
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" />
            {phaseLabel[phase]}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] leading-relaxed text-rose-700">
            {error}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-slate-500">{ar.calls.listTitle}</p>
        {callsQuery.isLoading ? (
          <p className="text-xs text-slate-400">{ar.calls.loading}</p>
        ) : callsQuery.isError ? (
          <ErrorState message={ar.calls.errors.generic} onRetry={() => void callsQuery.refetch()} />
        ) : calls.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
            {ar.calls.empty}
          </p>
        ) : (
          calls.map((call) => (
            <CallRow
              key={call.id}
              call={call}
              open={openId === call.id}
              onToggle={() => setOpenId((current) => (current === call.id ? null : call.id))}
            />
          ))
        )}
      </div>
    </div>
  );
}
