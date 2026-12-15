import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createContact, deleteContact, updateContact } from './api';
import { contactsKeys } from './queries';
import type { ContactInsert, ContactUpdate } from './types';

export function useCreateContactMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ContactInsert) => createContact(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contactsKeys.all });
    },
  });
}

export function useUpdateContactMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ContactUpdate }) => updateContact(id, patch),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: contactsKeys.all });
      void queryClient.invalidateQueries({ queryKey: contactsKeys.detail(variables.id) });
    },
  });
}

export function useDeleteContactMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteContact(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contactsKeys.all });
    },
  });
}
