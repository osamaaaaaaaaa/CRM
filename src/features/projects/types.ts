import type { Database } from '../../types/database';

export type Project = Database['public']['Tables']['projects']['Row'];
export type ProjectInsert = Omit<
  Database['public']['Tables']['projects']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type ProjectUpdate = Omit<
  Database['public']['Tables']['projects']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
