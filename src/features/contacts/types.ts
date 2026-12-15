import type { Database } from '../../types/database';

export type Contact = Database['public']['Tables']['contacts']['Row'];
export type ContactInsert = Omit<
  Database['public']['Tables']['contacts']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type ContactUpdate = Omit<
  Database['public']['Tables']['contacts']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
