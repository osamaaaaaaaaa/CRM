import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { CallInsert, CallRecording, CallTarget, CallUpdate, RepPerformanceRow } from './types';

export const CALL_SORTS = ['recorded_at', 'duration_seconds', 'intent_score'] as const;
export type CallSort = (typeof CALL_SORTS)[number];

/** A call row with the lead or deal name the database joined in, so the list needs no name map. */
export type CallListRow = CallRecording & {
  lead: { name: string } | null;
  deal: { title: string } | null;
};

export interface CallListParams {
  page: number;
  pageSize: number;
  sort: CallSort;
  dir: SortDir;
  search: string;
  ownerId: string;
  status: string;
}

/**
 * One page of calls, ordered, searched and filtered by the database.
 *
 * The lead and deal names come from the join, not from a map built out of every lead in the
 * tenant: the old page loaded all 1500 leads to print a name, which is the same capped-fetch
 * mistake as summing in the browser.
 */
export async function listCallsPage(params: CallListParams): Promise<Page<CallListRow>> {
  let query = supabase
    .from('call_recordings')
    .select('*, lead:leads(name), deal:deals(title)', { count: 'exact' });
  if (params.ownerId) query = query.eq('owner_id', params.ownerId);
  if (params.status) query = query.eq('status', params.status);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['title', 'summary'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: (data ?? []) as CallListRow[], total: count ?? 0 };
}

/** How many calls sit in each status, counted by the database. */
export async function countCallsByStatus(ownerId: string): Promise<Record<string, number>> {
  const statuses = ['uploaded', 'transcribing', 'transcribed', 'failed', 'analysed'];
  const head = () => {
    const query = supabase.from('call_recordings').select('id', { count: 'exact', head: true });
    return ownerId ? query.eq('owner_id', ownerId) : query;
  };
  const results = await Promise.all([
    head(),
    ...statuses.map((status) => head().eq('status', status)),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const counts: Record<string, number> = { all: results[0]?.count ?? 0 };
  statuses.forEach((status, index) => {
    counts[status] = results[index + 1]?.count ?? 0;
  });
  return counts;
}

export const CALL_BUCKET = 'call-recordings';
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 7200;

/** Every audio type the bucket accepts, and the extension each file is stored under. */
export const AUDIO_TYPES: { mime: string; extensions: string[] }[] = [
  { mime: 'audio/mp4', extensions: ['m4a', 'mp4'] },
  { mime: 'audio/x-m4a', extensions: ['m4a'] },
  { mime: 'audio/mpeg', extensions: ['mp3'] },
  { mime: 'audio/wav', extensions: ['wav'] },
  { mime: 'audio/ogg', extensions: ['ogg', 'oga'] },
  { mime: 'audio/webm', extensions: ['webm'] },
  { mime: 'audio/aac', extensions: ['aac'] },
  { mime: 'audio/3gpp', extensions: ['3gp'] },
];

const EXTENSION_TO_MIME: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  webm: 'audio/webm',
  aac: 'audio/aac',
  '3gp': 'audio/3gpp',
};

export function fileExtension(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match && match[1] ? match[1].toLowerCase() : 'm4a';
}

/** The mime the bucket will store the file as: the file's own type when we know it, else from its extension. */
export function audioMimeFor(file: File): string {
  const known = AUDIO_TYPES.find((entry) => entry.mime === file.type);
  if (known) return known.mime;
  const fromExtension = EXTENSION_TO_MIME[fileExtension(file.name)];
  if (fromExtension) return fromExtension;
  return file.type || 'audio/mpeg';
}

export function isSupportedAudio(file: File): boolean {
  if (file.type !== '' && AUDIO_TYPES.some((entry) => entry.mime === file.type)) return true;
  return fileExtension(file.name) in EXTENSION_TO_MIME;
}

/** Duration from the browser, used for the row and the two-hour limit before anything is uploaded. */
export function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const value = Number.isFinite(audio.duration) ? Math.round(audio.duration) : null;
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    audio.src = url;
  });
}

function targetColumn(target: CallTarget): 'lead_id' | 'deal_id' {
  return target.kind === 'lead' ? 'lead_id' : 'deal_id';
}

export async function listCallsForTarget(target: CallTarget): Promise<CallRecording[]> {
  const { data, error } = await supabase
    .from('call_recordings')
    .select('*')
    .eq(targetColumn(target), target.id)
    .order('recorded_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data;
}

export async function listCalls(options: { ownerId?: string | null; limit?: number } = {}) {
  let query = supabase
    .from('call_recordings')
    .select('*')
    .order('recorded_at', { ascending: false })
    .limit(options.limit ?? 100);
  if (options.ownerId) query = query.eq('owner_id', options.ownerId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function getCall(id: string): Promise<CallRecording | null> {
  const { data, error } = await supabase
    .from('call_recordings')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createCall(input: CallInsert): Promise<CallRecording> {
  const { data, error } = await supabase.from('call_recordings').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateCall(id: string, patch: CallUpdate): Promise<CallRecording> {
  const { data, error } = await supabase
    .from('call_recordings')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCall(call: CallRecording): Promise<void> {
  if (call.file_path) {
    await supabase.storage.from(CALL_BUCKET).remove([call.file_path]);
  }
  const { error } = await supabase.from('call_recordings').delete().eq('id', call.id);
  if (error) throw error;
}

export async function uploadCallAudio(input: {
  tenantId: string;
  callId: string;
  file: File;
  mimeType: string;
}): Promise<string> {
  const path = `${input.tenantId}/${input.callId}/${input.callId}.${fileExtension(input.file.name)}`;
  const { error } = await supabase.storage.from(CALL_BUCKET).upload(path, input.file, {
    contentType: input.mimeType,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function callAudioUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(CALL_BUCKET).createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export async function fetchRepPerformance(from: string, to: string): Promise<RepPerformanceRow[]> {
  const { data, error } = await supabase.rpc('rep_call_performance', { p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []) as RepPerformanceRow[];
}
