import { describe, expect, it } from 'vitest';
import { buildNoteInput } from './note';
import {
  MAX_VOICE_SECONDS,
  activityIdFromPath,
  baseAudioMime,
  extensionForMime,
  recorderMime,
  recordingClock,
  stripSpeakerLabels,
  voiceNoteFolder,
  voiceNotePath,
} from './voice';

describe('recorderMime', () => {
  it('takes the first type the browser will record', () => {
    expect(recorderMime((mime) => mime === 'audio/webm')).toBe('audio/webm');
    expect(recorderMime(() => true)).toBe('audio/webm;codecs=opus');
  });

  it('returns null when the browser cannot record at all', () => {
    expect(recorderMime(() => false)).toBeNull();
  });
});

describe('baseAudioMime', () => {
  it('drops the codecs neither the bucket nor the transcriber names', () => {
    expect(baseAudioMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseAudioMime('audio/ogg; codecs=opus')).toBe('audio/ogg');
  });

  it('folds the m4a spellings onto the one the transcriber accepts', () => {
    expect(baseAudioMime('audio/x-m4a')).toBe('audio/mp4');
    expect(baseAudioMime('AUDIO/MP4')).toBe('audio/mp4');
  });

  it('falls back to webm rather than passing an unknown type on', () => {
    expect(baseAudioMime('audio/x-something')).toBe('audio/webm');
  });
});

describe('extensionForMime', () => {
  it('names the file after the container that will be stored', () => {
    expect(extensionForMime('audio/webm;codecs=opus')).toBe('webm');
    expect(extensionForMime('audio/mp4')).toBe('m4a');
    expect(extensionForMime('audio/ogg')).toBe('ogg');
  });
});

describe('voice note paths', () => {
  it('keeps one folder per record under the tenant prefix the bucket checks', () => {
    const folder = voiceNoteFolder('tenant-1', 'lead', 'lead-9');
    expect(folder).toBe('tenant-1/voice-notes/lead/lead-9');
    expect(voiceNotePath(folder, 'act-1', 'audio/webm;codecs=opus')).toBe(
      'tenant-1/voice-notes/lead/lead-9/act-1.webm'
    );
    expect(voiceNotePath(folder, 'act-1', 'audio/mp4')).toBe(
      'tenant-1/voice-notes/lead/lead-9/act-1.m4a'
    );
  });

  it('reads the comment id back out of the object name', () => {
    expect(activityIdFromPath('t/voice-notes/lead/l/abc.webm')).toBe('abc');
    expect(activityIdFromPath('t/voice-notes/lead/l/no-extension')).toBeNull();
    expect(activityIdFromPath('t/voice-notes/lead/l/.webm')).toBeNull();
  });
});

describe('recordingClock', () => {
  it('counts in minutes and seconds', () => {
    expect(recordingClock(0)).toBe('0:00');
    expect(recordingClock(9)).toBe('0:09');
    expect(recordingClock(65)).toBe('1:05');
    expect(recordingClock(MAX_VOICE_SECONDS)).toBe('5:00');
  });
});

describe('buildNoteInput with a recording', () => {
  it('keeps the typed words as the note body', () => {
    const input = buildNoteInput('call back at 6', { leadId: 'l-1' }, 'Voice recording');
    expect(input).toMatchObject({
      kind: 'note',
      subject: 'call back at 6',
      description: 'call back at 6',
      lead_id: 'l-1',
    });
  });

  it('saves a recording-only comment under the subject the dictionary gives it', () => {
    const input = buildNoteInput('   ', { leadId: 'l-1' }, 'Voice recording');
    expect(input).toMatchObject({ subject: 'Voice recording', description: null });
  });

  it('still refuses an empty box when no recording is attached', () => {
    expect(buildNoteInput('  ', { leadId: 'l-1' })).toBeNull();
  });

  it('caps the subject at the column limit', () => {
    const input = buildNoteInput('x'.repeat(300), { leadId: 'l-1' });
    expect(input?.subject).toHaveLength(200);
  });
});

describe('stripSpeakerLabels', () => {
  it('drops the tag the transcriber puts in front of a dictation', () => {
    expect(stripSpeakerLabels('المندوب: اتصلت بالعميل')).toBe('اتصلت بالعميل');
    expect(stripSpeakerLabels('  [العميل]: عايز شقة  ')).toBe('عايز شقة');
  });

  it('drops an English tag too', () => {
    expect(stripSpeakerLabels('Speaker: called the customer')).toBe('called the customer');
    expect(stripSpeakerLabels('Rep: called')).toBe('called');
    expect(stripSpeakerLabels('Sales rep : called')).toBe('called');
  });

  it('drops a trailing tag left with nothing after it', () => {
    expect(stripSpeakerLabels('اتصلت بالعميل\nالعميل:')).toBe('اتصلت بالعميل');
  });

  it('keeps a tag inside the body, where it marks a real second voice', () => {
    expect(stripSpeakerLabels('المندوب: أهلا\nالعميل: عايز شقة')).toBe('أهلا\nالعميل: عايز شقة');
  });

  it('never empties a transcript that is only a tag', () => {
    expect(stripSpeakerLabels('المندوب:')).toBe('المندوب:');
  });

  it('leaves a transcript with no tag alone', () => {
    expect(stripSpeakerLabels('اتصلت بالعميل')).toBe('اتصلت بالعميل');
  });
});
