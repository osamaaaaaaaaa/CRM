import type { Database } from '../../types/database';

export type Lead = Database['public']['Tables']['leads']['Row'];
export type LeadInsert = Omit<
  Database['public']['Tables']['leads']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type LeadUpdate = Omit<
  Database['public']['Tables']['leads']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';

export interface ConvertLeadParams {
  leadId: string;
  createCompany: boolean;
  createDeal: boolean;
  dealTitle?: string;
  dealAmountMinor?: number;
}
