import type { Database } from '../../types/database';

export type Company = Database['public']['Tables']['companies']['Row'];
export type CompanyInsert = Omit<
  Database['public']['Tables']['companies']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type CompanyUpdate = Omit<
  Database['public']['Tables']['companies']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
