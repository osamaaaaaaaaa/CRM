import type { Database } from '../../types/database';

export type Activity = Database['public']['Tables']['activities']['Row'];
export type ActivityInsert = Omit<
  Database['public']['Tables']['activities']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type ActivityUpdate = Omit<
  Database['public']['Tables']['activities']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type ActivityKind = 'call' | 'whatsapp' | 'meeting' | 'email' | 'note' | 'task';
