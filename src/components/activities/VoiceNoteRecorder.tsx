import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { CallsError, readAudioBase64, transcribeCallAudio } from '../../features/calls/client';
import { isSupportedAudio, readAudioDuration } from '../../features/calls/api';
import {
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  baseAudioMime,
  extensionForMime,
  recorderMime,
  recordingClock,
  stripSpeakerLabels,
} from '../../features/activities/voice';
import { Button } from '../ui/Button';
import { MicIcon, StopIcon } from '../ui/Icons';

/** A recording that is not saved yet: the comment it belongs to does not exist until submit. */
export interface VoiceDraft {
  blob: Blob;
  mimeType: string;
  seconds: number;
}

type Phase = 'idle' | 'recording' | 'transcribing' | 'ready' | 'failed';

/** The same refusal codes the call log reads, in the comment's own voice. */
function reasonFor(error: unknown): string {
  if (error instanceof CallsError) {
    switch (error.code) {
      case 'not_configured':
        return t.calls.errors.notConfigured;
      case 'timeout':
        return t.calls.errors.timeout;
      case 'network':
        return t.calls.errors.network;
      case 'too_large':
        return t.calls.errors.tooLarge;
      case 'unauthorized':
        return t.calls.errors.unauthorized;
      default:
        return t.calls.errors.generic;
    }
  }
  return t.calls.errors.generic;
}

/**
 * The record button beside the note box.
 *
 * One press listens, a second press stops. The clip goes to the transcriber the call log
 * already uses and comes back as Arabic text in the box, where it can be corrected before
 * it is saved. If the transcription fails the clip is not thrown away: it stays as a draft
 * and is saved with the comment, and the box says what happened instead of going quiet.
 */
export function VoiceNoteRecorder({
  draft,
  onDraftChange,
  onTranscript,
  disabled = false,
}: {
  draft: VoiceDraft | null;
  onDraftChange: (draft: VoiceDraft | null) => void;
  onTranscript: (text: string) => void;
  disabled?: boolean;
}) {
  const [state, setState] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // The composer clears the draft once the comment is saved, and the button goes back to
  // rest without an effect: a draft-less recorder that has nothing pending is idle.
  const phase: Phase = draft === null && (state === 'ready' || state === 'failed') ? 'idle' : state;
  const error = micError ?? (draft ? transcribeError : null);

  const previewUrl = useMemo(() => (draft ? URL.createObjectURL(draft.blob) : null), [draft]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // The microphone and the clock must not outlive the box they belong to.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function transcribe(recorded: VoiceDraft) {
    setTranscribeError(null);
    setState('transcribing');
    const mimeType = baseAudioMime(recorded.mimeType);
    try {
      const file = new File([recorded.blob], `voice-note.${extensionForMime(mimeType)}`, {
        type: mimeType,
      });
      const base64 = await readAudioBase64(file);
      const result = await transcribeCallAudio(base64, mimeType);
      const transcript = stripSpeakerLabels(result.transcript);
      if (!transcript) {
        setTranscribeError(t.followUp.voice.noSpeech);
        setState('failed');
        return;
      }
      onTranscript(transcript);
      setState('ready');
    } catch (caught) {
      setTranscribeError(fillTemplate(t.followUp.voice.failed, { reason: reasonFor(caught) }));
      setState('failed');
    }
  }

  function stop() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  async function start() {
    setMicError(null);
    setTranscribeError(null);
    const mime = recorderMime();
    if (!mime || !navigator.mediaDevices?.getUserMedia) {
      setMicError(t.followUp.voice.unsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      chunksRef.current = [];
      secondsRef.current = 0;
      setSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = null;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const recorded = new Blob(chunksRef.current, { type: baseAudioMime(mime) });
        chunksRef.current = [];
        const length = secondsRef.current;
        if (recorded.size === 0) {
          setState('idle');
          return;
        }
        if (recorded.size > MAX_VOICE_BYTES) {
          setMicError(t.followUp.voice.tooLarge);
          setState('idle');
          return;
        }
        if (length > MAX_VOICE_SECONDS) {
          setMicError(
            fillTemplate(t.followUp.voice.tooLong, {
              minutes: String(Math.round(MAX_VOICE_SECONDS / 60)),
            })
          );
          setState('idle');
          return;
        }
        const next: VoiceDraft = { blob: recorded, mimeType: baseAudioMime(mime), seconds: length };
        onDraftChange(next);
        void transcribe(next);
      };

      recorder.start(1000);
      setState('recording');
      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
        if (secondsRef.current >= MAX_VOICE_SECONDS) stop();
      }, 1000);
    } catch (caught) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const denied = caught instanceof DOMException && caught.name === 'NotAllowedError';
      setMicError(denied ? t.followUp.voice.micDenied : t.followUp.voice.unsupported);
      setState('idle');
    }
  }

  /** A clip recorded on a phone and picked here goes through the same transcribe-and-fill path. */
  async function onPickFile(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    if (fileRef.current) fileRef.current.value = '';
    if (!picked) return;
    setMicError(null);
    setTranscribeError(null);
    if (!isSupportedAudio(picked)) {
      setMicError(t.calls.errors.badType);
      return;
    }
    if (picked.size > MAX_VOICE_BYTES) {
      setMicError(t.followUp.voice.tooLarge);
      return;
    }
    const length = (await readAudioDuration(picked)) ?? 0;
    if (length > MAX_VOICE_SECONDS) {
      setMicError(
        fillTemplate(t.followUp.voice.tooLong, {
          minutes: String(Math.round(MAX_VOICE_SECONDS / 60)),
        })
      );
      return;
    }
    const next: VoiceDraft = { blob: picked, mimeType: picked.type, seconds: length };
    onDraftChange(next);
    void transcribe(next);
  }

  function toggle() {
    if (phase === 'recording') {
      stop();
      return;
    }
    if (phase === 'transcribing') return;
    void start();
  }

  function discard() {
    stop();
    onDraftChange(null);
    setState('idle');
    setSeconds(0);
    secondsRef.current = 0;
    setMicError(null);
    setTranscribeError(null);
  }

  const recording = phase === 'recording';

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={recording ? 'danger' : 'secondary'}
          onClick={toggle}
          disabled={disabled || phase === 'transcribing'}
          aria-pressed={recording}
        >
          {recording ? <StopIcon /> : <MicIcon />}
          {recording ? t.followUp.voice.stop : t.followUp.voice.record}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || recording || phase === 'transcribing'}
        >
          {t.followUp.voice.upload}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm,.aac,.3gp"
          onChange={(event) => void onPickFile(event)}
          className="hidden"
        />
        {draft ? (
          <>
            <Button size="sm" variant="ghost" onClick={discard} disabled={disabled || recording}>
              {t.followUp.voice.discard}
            </Button>
            {phase === 'failed' ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void transcribe(draft)}
                disabled={disabled}
              >
                {t.followUp.voice.retry}
              </Button>
            ) : null}
          </>
        ) : null}
        <p aria-live="polite" className="text-xs text-slate-500">
          {recording
            ? fillTemplate(t.followUp.voice.recording, { clock: recordingClock(seconds) })
            : phase === 'transcribing'
              ? t.followUp.voice.transcribing
              : phase === 'ready'
                ? t.followUp.voice.transcriptReady
                : ''}
        </p>
      </div>

      {previewUrl ? (
        <div className="space-y-1">
          <audio controls src={previewUrl} className="h-8 w-full max-w-xs" />
          <p className="text-xs text-slate-500">{t.followUp.voice.attached}</p>
        </div>
      ) : null}

      {error ? (
        <div className="space-y-0.5">
          <p role="alert" className="text-xs font-medium text-rose-600">
            {error}
          </p>
          {draft ? <p className="text-xs text-slate-500">{t.followUp.voice.failedHint}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
