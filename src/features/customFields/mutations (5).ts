import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createCustomField,
  deleteCustomField,
  saveFieldOrder,
  setCustomFieldValues,
  updateCustomField,
} from './api';
import { customFieldsKeys } from './queries';
import type {
  CustomField,
  CustomFieldInsert,
  CustomFieldUpdate,
  CustomFieldValueMap,
} from './types';
import type { CustomFieldEntity } from './types';

export function useCreateCustomFieldMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CustomFieldInsert) => createCustomField(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customFieldsKeys.all });
    },
  });
}

export function useUpdateCustomFieldMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CustomFieldUpdate }) =>
      updateCustomField(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customFieldsKeys.all });
    },
  });
}

export function useDeleteCustomFieldMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteCustomField(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customFieldsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['custom-field-values'] });
    },
  });
}

export function useReorderCustomFieldsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (fields: CustomField[]) => saveFieldOrder(fields),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customFieldsKeys.all });
    },
  });
}

export function useSetCustomFieldValuesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      entity,
      recordId,
      values,
    }: {
      entity: CustomFieldEntity;
      recordId: string;
      values: CustomFieldValueMap;
    }) => setCustomFieldValues(entity, recordId, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['custom-field-values'] });
    },
  });
}
