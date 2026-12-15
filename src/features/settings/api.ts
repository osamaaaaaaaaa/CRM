import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import type { Database } from '../../types/database';

export type Tenant = Database['public']['Tables']['tenants']['Row'];
export type TenantUpdate = Omit<
  Database['public']['Tables']['tenants']['Update'],
  'id' | 'slug' | 'status' | 'created_at' | 'updated_at'
>;

export const settingsKeys = {
  tenant: ['active_tenant'] as const,
};

export async function getActiveTenant(): Promise<Tenant | null> {
  const { data, error } = await supabase.from('tenants').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateActiveTenant(id: string, patch: TenantUpdate): Promise<Tenant> {
  const { data, error } = await supabase
    .from('tenants')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export function useActiveTenantQuery() {
  return useQuery({
    queryKey: settingsKeys.tenant,
    queryFn: getActiveTenant,
  });
}

export function useUpdateTenantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TenantUpdate }) =>
      updateActiveTenant(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.tenant });
    },
  });
}
