import type { Database } from '../../types/database';

export type UnitHold = Database['public']['Tables']['unit_holds']['Row'];
export type UnitHoldInsert = Omit<
  Database['public']['Tables']['unit_holds']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type HoldStatus = 'active' | 'released' | 'expired' | 'converted';

export interface CreateHoldInput {
  unitId: string;
  hours: number;
  leadId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  note: string | null;
}
