import type { Database } from '../../types/database';

export type PipelineStage = Database['public']['Tables']['pipeline_stages']['Row'];
export type PipelineStageInsert = Omit<
  Database['public']['Tables']['pipeline_stages']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type PipelineStageUpdate = Omit<
  Database['public']['Tables']['pipeline_stages']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;

export type Deal = Database['public']['Tables']['deals']['Row'];
export type DealInsert = Omit<
  Database['public']['Tables']['deals']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type DealUpdate = Omit<
  Database['public']['Tables']['deals']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
