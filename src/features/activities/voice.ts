/**
 * A voice comment: the recording, the text it turned into, and where the audio lives.
 *
 * The transcription itself is not here — `ai-assist` already turns Egyptian Arabic speech
 * into text for the call log, and a comment uses the same function rather than a second
 * pipeline. This module owns only the names and the limits, so the recorder, the uploader
 * and the log agree on all three.
 */

/** The bucket the call log already uses: private, audio only, one folder per tenant. */
export const VOICE_BUCKET = 'call-recordings';

/** A spoken follow-up is short; five minutes is longer than anyone talks into a note box. */
export const MAX_VOICE_SECONDS = 300;

/** The transcriber refuses anything over about 12 MB, so the recorder stops inside that. */
export const MAX_VOICE_BYTES = 12 * 1024 * 1024;

/**
 * What a browser can record, best first: Chrome and Edge give webm/opus, Safari gives mp4.
 * `audio/webm` is listed on its own because a browser that knows the container can still
 * refuse the explicit codec string.
 */
const RECORDER_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

const BASE_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg']);

/** The first type this browser will record, or null when it cannot record at all. */
export function recorderMime(supported?: (mime: string) => boolean): string | null {
  const canUse =
    supported ??
    ((mime: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime));
  for (const mime of RECORDER_MIMES) {
    if (canUse(mime)) return mime;
  }
  return null;
}

/** The container without its codecs: what the bucket and the transcriber both accept. */
export function baseAudioMime(recorded: string): string {
  const base = (recorded.split(';')[0] ?? '').trim().toLowerCase();
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (BASE_MIMES.has(base)) return base;
  return 'audio/webm';
}

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
};

export function extensionForMime(recorded: string): string {
  return EXTENSIONS[baseAudioMime(recorded)] ?? 'webm';
}

/**
 * One folder per record: the log reads its own record's audio in a single listing, and a
 * tenant's notes never mix with another tenant's, because the bucket's policy checks the
 * first path segment against the caller's tenant.
 */
export function voiceNoteFolder(
  tenantId: string,
  kind: 'lead' | 'deal' | 'contact',
  recordId: string
): string {
  return `${tenantId}/voice-notes/${kind}/${recordId}`;
}

/**
 * The object is named after the comment it belongs to. The comment's id is made in the
 * browser before the row exists, so the audio goes up first and the note is inserted with
 * that same id: a note in the log never points at audio that was never stored.
 */
export function voiceNotePath(folder: string, activityId: string, mime: string): string {
  return `${folder}/${activityId}.${extensionForMime(mime)}`;
}

/** The comment id inside a stored object name, or null when the name is not one of ours. */
export function activityIdFromPath(path: string): string | null {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  return name.slice(0, dot);
}

/** The clock the recorder shows while it listens, as m:ss. */
export function recordingClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/**
 * The speaker labels the transcriber puts in front of a turn.
 *
 * These are data, not copy: they are matched and removed, never shown. The prompt asks for
 * «المندوب:» / «العميل:» when it hears a dialogue, and English models answer with Speaker,
 * Rep, Agent and the like. A comment dictated by one person is not a dialogue, so the label
 * belongs to the transcriber, not to the note.
 */
const SPEAKER_LABELS = [
  'المندوب',
  'العميل',
  'العميل المحتمل',
  'الموظف',
  'الوكيل',
  'مندوب',
  'عميل',
  'speaker',
  'rep',
  'agent',
  'customer',
  'client',
  'sales rep',
  'sales',
  'caller',
];

const LABEL_EDGE = '[\\s\\[\\]()]*';
const COLON = '[\\s]*[:：]';

function labelPattern(): string {
  return SPEAKER_LABELS.join('|');
}

/**
 * Drops the transcriber's speaker tag from the ends of a transcript.
 *
 * The first line loses a leading `label:`, and a trailing label left with nothing after it
 * goes too. Labels inside the body stay: if two voices really were tagged, that is a
 * dialogue and the tags carry meaning. A transcript that is nothing but a label comes back
 * unchanged, so nothing is ever emptied out.
 */
export function stripSpeakerLabels(transcript: string): string {
  const body = transcript.trim();
  const labels = labelPattern();
  const leading = new RegExp(`^${LABEL_EDGE}(?:${labels})${LABEL_EDGE}${COLON}\\s*`, 'i');
  const trailing = new RegExp(`[\\r\\n]+${LABEL_EDGE}(?:${labels})${LABEL_EDGE}${COLON}\\s*$`, 'i');
  const stripped = body.replace(leading, '').replace(trailing, '').trim();
  return stripped === '' ? body : stripped;
}
