import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import type { Database } from '../../types/database';

export type ProjectUnitType = Database['public']['Tables']['project_unit_types']['Row'];
export type ProjectPaymentPlan = Database['public']['Tables']['project_payment_plans']['Row'];
export type ProjectMaterial = Database['public']['Tables']['project_materials']['Row'];

export const projectLibraryKeys = {
  unitTypes: (projectId: string) => ['projects', projectId, 'unit_types'] as const,
  plans: (projectId: string) => ['projects', projectId, 'payment_plans'] as const,
  materials: (projectId: string) => ['projects', projectId, 'materials'] as const,
};

export function useProjectUnitTypesQuery(projectId: string | undefined) {
  return useQuery({
    queryKey: projectLibraryKeys.unitTypes(projectId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_unit_types')
        .select('*')
        .eq('project_id', projectId ?? '')
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(projectId),
  });
}

export function useProjectPaymentPlansQuery(projectId: string | undefined) {
  return useQuery({
    queryKey: projectLibraryKeys.plans(projectId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_payment_plans')
        .select('*')
        .eq('project_id', projectId ?? '')
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(projectId),
  });
}

export function useProjectMaterialsQuery(projectId: string | undefined) {
  return useQuery({
    queryKey: projectLibraryKeys.materials(projectId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_materials')
        .select('*')
        .eq('project_id', projectId ?? '')
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(projectId),
  });
}

function useInvalidateProject(projectId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: projectLibraryKeys.unitTypes(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectLibraryKeys.plans(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectLibraryKeys.materials(projectId) });
  };
}

export function useAddProjectUnitTypeMutation(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: async (input: {
      name: string;
      unit_type: string;
      bedrooms: number | null;
      area_from_sqm: number | null;
      area_to_sqm: number | null;
      price_from_minor: number;
      price_per_sqm_minor: number | null;
      notes: string | null;
    }) => {
      const { error } = await supabase
        .from('project_unit_types')
        .insert({ ...input, project_id: projectId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useAddProjectPaymentPlanMutation(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: async (input: {
      name: string;
      down_payment_bp: number;
      years: number;
      installments_per_year: number;
      notes: string | null;
    }) => {
      const { error } = await supabase
        .from('project_payment_plans')
        .insert({ ...input, project_id: projectId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useAddProjectMaterialMutation(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: async (input: { title: string; kind: string; url: string }) => {
      const { error } = await supabase
        .from('project_materials')
        .insert({ ...input, project_id: projectId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteProjectLibraryRowMutation(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: async (input: {
      table: 'project_unit_types' | 'project_payment_plans' | 'project_materials';
      id: string;
    }) => {
      const { error } = await supabase.from(input.table).delete().eq('id', input.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
