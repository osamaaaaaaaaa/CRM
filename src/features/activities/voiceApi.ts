import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { VOICE_BUCKET, activityIdFromPath, baseAudioMime, voiceNotePath } from './voice';

/**
 * The audio behind a voice comment: up before the note is inserted, read back by the log
 * as a short-lived signed URL. Nothing here decides who may write — the bucket's policy
 * does that, the same one the call log uses.
 */

export async function uploadVoiceNote(input: {
  folder: string;
  activityId: string;
  blob: Blob;
  mimeType: string;
}): Promise<string> {
  const path = voiceNotePath(input.folder, input.activityId, input.mimeType);
  const { error } = await supabase.storage.from(VOICE_BUCKET).upload(path, input.blob, {
    contentType: baseAudioMime(input.mimeType),
    upsert: true,
  });
  if (error) throw error;
  return path;
}

/** Takes an orphan back out: the audio is stored before the note, so a failed insert must undo it. */
export async function removeVoiceNote(path: string): Promise<void> {
  const { error } = await supabase.storage.from(VOICE_BUCKET).remove([path]);
  if (error) throw error;
}

/** One listing per record: comment id → object path. */
export async function listVoiceNotes(folder: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.storage.from(VOICE_BUCKET).list(folder, { limit: 200 });
  if (error) throw error;
  const found: Record<string, string> = {};
  for (const item of data ?? []) {
    const path = `${folder}/${item.name}`;
    const activityId = activityIdFromPath(path);
    if (activityId) found[activityId] = path;
  }
  return found;
}

export async function voiceNoteUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(VOICE_BUCKET).createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export function voiceNotesKey(folder: string): readonly string[] {
  return ['voice_notes', folder];
}

export function useVoiceNotesQuery(folder: string | null) {
  return useQuery({
    queryKey: voiceNotesKey(folder ?? ''),
    queryFn: () => listVoiceNotes(folder ?? ''),
    enabled: Boolean(folder),
    staleTime: 30_000,
  });
}
