import type { Database } from '../../types/database';

/**
 * Professional lead fields added by migration
 * 20261230040000_lead_professional_fields.sql. They live here, not in the
 * generated database types, until `npm run db:types` is run against a
 * migrated database; the shapes below mirror the migration exactly.
 */
export interface LeadProfessionalFields {
  campaign_name: string | null;
  interested_project_id: string | null;
  interested_developer: string | null;
  purpose: string | null;
  purchase_timeline: string | null;
  heat: string;
  payment_method: string | null;
  down_payment_minor: number | null;
  monthly_installment_minor: number | null;
  preferred_contact: string | null;
  preferred_contact_time: string | null;
  residence_country: string | null;
  nationality: string | null;
}

export type Lead = Database['public']['Tables']['leads']['Row'] & LeadProfessionalFields;
export type LeadInsert = Omit<
  Database['public']['Tables']['leads']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
> &
  Partial<LeadProfessionalFields>;
export type LeadUpdate = Omit<
  Database['public']['Tables']['leads']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
> &
  Partial<LeadProfessionalFields>;
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';
export type LeadHeat = 'hot' | 'warm' | 'cold';

export interface ConvertLeadParams {
  leadId: string;
  createCompany: boolean;
  createDeal: boolean;
  dealTitle?: string;
  dealAmountMinor?: number;
}
