import { useQuery } from '@tanstack/react-query';
import { listCustomFieldValues, listCustomFields } from './api';
import type { CustomFieldEntity } from './types';

export const customFieldsKeys = {
  all: ['custom-fields'] as const,
  values: (entity: CustomFieldEntity, recordIds: string[]) =>
    ['custom-field-values', entity, recordIds.slice().sort().join(',')] as const,
};

export function useCustomFieldsQuery() {
  return useQuery({
    queryKey: customFieldsKeys.all,
    queryFn: listCustomFields,
  });
}

/**
 * Every value of one entity in a single read, for a list screen. A list can show hundreds
 * of records, and one `in.(...)` filter with hundreds of ids makes a URL long enough to be
 * refused by a proxy, so the list asks for the entity instead.
 */
export function useEntityCustomFieldValuesQuery(entity: CustomFieldEntity) {
  return useQuery({
    queryKey: ['custom-field-values', entity, 'all'],
    queryFn: () => listCustomFieldValues(entity),
  });
}

export function useCustomFieldValuesQuery(entity: CustomFieldEntity, recordIds: string[]) {
  return useQuery({
    queryKey: customFieldsKeys.values(entity, recordIds),
    queryFn: () => listCustomFieldValues(entity, recordIds),
    enabled: recordIds.length > 0,
  });
}
