import type { Database } from '../../types/database';

export type UnitVisit = Database['public']['Tables']['unit_visits']['Row'];
export type UnitVisitInsert = Omit<
  Database['public']['Tables']['unit_visits']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at' | 'activity_id'
>;
export type VisitStatus = 'scheduled' | 'done' | 'canceled' | 'no_show';
