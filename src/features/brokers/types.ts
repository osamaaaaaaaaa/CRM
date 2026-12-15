import type { Database } from '../../types/database';

export type Broker = Database['public']['Tables']['brokers']['Row'];
export type BrokerInsert = Omit<
  Database['public']['Tables']['brokers']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type CommissionType = 'percent' | 'amount';
