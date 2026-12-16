import type { Database } from '../../types/database';

export type CallTone = 'متحمس' | 'متردد' | 'رافض' | 'محايد';
export type CallStatus = 'uploaded' | 'transcribing' | 'transcribed' | 'failed' | 'analysed';

export const CALL_TONES: CallTone[] = ['متحمس', 'متردد', 'رافض', 'محايد'];

export interface CallObjection {
  text: string;
  status: 'answered' | 'open';
}

/** The model reading of one call. Every field here is a reading, not a fact. */
export interface CallAnalysis {
  summary?: string;
  objections?: CallObjection[];
  next_step?: string;
  next_step_due?: string;
  tone?: CallTone;
  intent_score?: number;
  tone_reason?: string;
  speakers?: {
    repWords?: number | null;
    customerWords?: number | null;
    talkRatio?: number | null;
    repQuestions?: number | null;
  };
}

export type CallRecording = Database['public']['Tables']['call_recordings']['Row'];

export type CallInsert = Omit<
  Database['public']['Tables']['call_recordings']['Insert'],
  'created_at' | 'updated_at' | 'created_by'
>;

export type CallUpdate = Database['public']['Tables']['call_recordings']['Update'];

/** A call hangs on a lead or on a deal; both carry the tenant so the row and the audio folder agree. */
export interface CallTarget {
  kind: 'lead' | 'deal';
  id: string;
  tenantId: string;
  name: string;
}

export interface RepPerformanceRow {
  rep_id: string;
  rep_name: string;
  calls_total: number;
  calls_analysed: number;
  avg_duration_seconds: number | null;
  avg_talk_ratio: number | null;
  avg_questions: number | null;
  objections_total: number;
  objections_answered: number;
  avg_intent_score: number | null;
  leads_called: number;
  leads_won: number;
}
