import type { Database } from '../../types/database';

export type Lead = Database['public']['Tables']['leads']['Row'];
export type LeadInsert = Pick<Database['public']['Tables']['leads']['Insert'], 'name' | 'phone'>;
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';
