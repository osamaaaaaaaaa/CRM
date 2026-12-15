import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addUnitPhoto, createUnit, deleteUnit, deleteUnitPhoto, updateUnit } from './api';
import { unitsKeys } from './queries';
import { projectsKeys } from '../projects/queries';
import type { UnitInsert, UnitUpdate } from './types';

// A unit's status and price feed the project cards and the availability counts, so every
// unit write drops the project queries as well: that is what makes a status change visible
// everywhere the moment it is saved.
function invalidateUnitSurfaces(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: unitsKeys.all });
  void queryClient.invalidateQueries({ queryKey: unitsKeys.photos });
  void queryClient.invalidateQueries({ queryKey: projectsKeys.all });
}

export function useCreateUnitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UnitInsert) => createUnit(input),
    onSuccess: () => invalidateUnitSurfaces(queryClient),
  });
}

export function useUpdateUnitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UnitUpdate }) => updateUnit(id, patch),
    onSuccess: (_, variables) => {
      invalidateUnitSurfaces(queryClient);
      void queryClient.invalidateQueries({ queryKey: unitsKeys.detail(variables.id) });
    },
  });
}

export function useDeleteUnitMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUnit(id),
    onSuccess: () => invalidateUnitSurfaces(queryClient),
  });
}

export function useAddUnitPhotoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { unit_id: string; path: string; position: number }) => addUnitPhoto(input),
    onSuccess: () => invalidateUnitSurfaces(queryClient),
  });
}

export function useDeleteUnitPhotoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUnitPhoto(id),
    onSuccess: () => invalidateUnitSurfaces(queryClient),
  });
}
