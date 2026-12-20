import { useMemo, useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useCustomFieldsQuery } from '../../features/customFields/queries';
import {
  useCreateCustomFieldMutation,
  useDeleteCustomFieldMutation,
  useReorderCustomFieldsMutation,
  useUpdateCustomFieldMutation,
} from '../../features/customFields/mutations';
import { fieldsForEntity, nextFieldPosition } from '../../features/customFields/validate';
import { CUSTOM_FIELD_ENTITIES, CUSTOM_FIELD_TYPES } from '../../features/customFields/types';
import type {
  CustomField,
  CustomFieldEntity,
  CustomFieldType,
} from '../../features/customFields/types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ChevronDownIcon, EditIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const MAX_OPTIONS = 20;

function entityLabel(entity: string): string {
  if (entity === 'deal') return ar.customFields.entityDeal;
  if (entity === 'company') return ar.customFields.entityCompany;
  return ar.customFields.entityLead;
}

function typeLabel(type: string): string {
  const key = type as CustomFieldType;
  return ar.customFields.types[key] ?? type;
}

interface Draft {
  id: string | null;
  label: string;
  fieldType: CustomFieldType;
  optionsText: string;
  isRequired: boolean;
  showInList: boolean;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  label: '',
  fieldType: 'text',
  optionsText: '',
  isRequired: false,
  showInList: false,
};

function draftFrom(field: CustomField): Draft {
  return {
    id: field.id,
    label: field.label,
    fieldType: (field.field_type as CustomFieldType) ?? 'text',
    optionsText: field.options.join('\n'),
    isRequired: field.is_required,
    showInList: field.show_in_list,
  };
}

export function CustomFieldsPage({ tenantRole }: { tenantRole: string | null }) {
  const { notify } = useToast();
  const fieldsQuery = useCustomFieldsQuery();
  const createField = useCreateCustomFieldMutation();
  const updateField = useUpdateCustomFieldMutation();
  const deleteField = useDeleteCustomFieldMutation();
  const reorderFields = useReorderCustomFieldsMutation();

  const [entity, setEntity] = useState<CustomFieldEntity>('lead');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CustomField | null>(null);

  const canEdit = tenantRole === 'owner' || tenantRole === 'admin';
  const allFields = useMemo(() => fieldsQuery.data ?? [], [fieldsQuery.data]);
  const entityFields = useMemo(() => fieldsForEntity(allFields, entity), [allFields, entity]);

  if (fieldsQuery.isLoading) return <LoadingState />;
  if (fieldsQuery.isError) {
    if (isPermissionError(fieldsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(fieldsQuery.error)}
        onRetry={() => void fieldsQuery.refetch()}
      />
    );
  }

  function startCreate() {
    setDraft({ ...EMPTY_DRAFT });
    setFormError(null);
  }

  function startEdit(field: CustomField) {
    setDraft(draftFrom(field));
    setFormError(null);
  }

  async function saveDraft() {
    if (!draft) return;
    setFormError(null);

    const label = draft.label.trim();
    if (label.length === 0 || label.length > 80) {
      setFormError(ar.customFields.errorLabel);
      return;
    }

    const options = draft.optionsText
      .split('\n')
      .map((option) => option.trim())
      .filter((option) => option !== '');

    if (draft.fieldType === 'select' && (options.length === 0 || options.length > MAX_OPTIONS)) {
      setFormError(ar.customFields.errorOptions);
      return;
    }

    const duplicated = entityFields.some((field) => field.label === label && field.id !== draft.id);
    if (duplicated) {
      setFormError(ar.customFields.errorDuplicate);
      return;
    }

    const payload = {
      label,
      field_type: draft.fieldType,
      options: draft.fieldType === 'select' ? options : [],
      is_required: draft.isRequired,
      show_in_list: draft.showInList,
    };

    try {
      if (draft.id) {
        await updateField.mutateAsync({ id: draft.id, patch: payload });
        notify(ar.customFields.toastSaved);
      } else {
        await createField.mutateAsync({
          ...payload,
          entity,
          position: nextFieldPosition(allFields, entity),
        });
        notify(ar.customFields.toastCreated);
      }
      setDraft(null);
    } catch (error) {
      setFormError(mapErrorToArabic(error, 'save'));
    }
  }

  async function move(field: CustomField, direction: -1 | 1) {
    const index = entityFields.findIndex((row) => row.id === field.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= entityFields.length) return;

    const next = entityFields.slice();
    const current = next[index];
    const swap = next[target];
    if (!current || !swap) return;
    next[index] = swap;
    next[target] = current;

    try {
      await reorderFields.mutateAsync(next);
      notify(ar.customFields.toastReordered);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;

    try {
      await deleteField.mutateAsync(pendingDelete.id);
      notify(ar.customFields.toastDeleted);
      setPendingDelete(null);
    } catch (error) {
      setPendingDelete(null);
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.customFields.title}</h2>
          <p className="text-xs text-slate-500">{ar.customFields.subtitle}</p>
        </div>
        {canEdit ? (
          <Button onClick={startCreate}>
            <PlusIcon />
            {ar.customFields.addButton}
          </Button>
        ) : null}
      </div>

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {ar.customFields.readOnlyNotice}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {CUSTOM_FIELD_ENTITIES.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setEntity(value);
              setDraft(null);
              setFormError(null);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              entity === value
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900'
            }`}
          >
            {entityLabel(value)}
          </button>
        ))}
      </div>

      {draft ? (
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
          <p className="text-sm font-bold text-slate-900">
            {draft.id ? ar.customFields.editTitle : ar.customFields.newTitle}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={ar.customFields.labelLabel}
              value={draft.label}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
            <SearchableSelect
              label={ar.customFields.typeLabel}
              value={draft.fieldType}
              onChange={(next) =>
                setDraft({
                  ...draft,
                  fieldType: (CUSTOM_FIELD_TYPES as readonly string[]).includes(next)
                    ? (next as CustomFieldType)
                    : 'text',
                })
              }
              options={CUSTOM_FIELD_TYPES.map((type) => ({ value: type, label: typeLabel(type) }))}
            />
          </div>

          {draft.fieldType === 'select' ? (
            <div className="space-y-1.5">
              <Textarea
                label={ar.customFields.optionsLabel}
                rows={4}
                value={draft.optionsText}
                onChange={(event) => setDraft({ ...draft, optionsText: event.target.value })}
              />
              <p className="text-xs text-slate-500">{ar.customFields.optionsHint}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                checked={draft.isRequired}
                onChange={(event) => setDraft({ ...draft, isRequired: event.target.checked })}
              />
              {ar.customFields.requiredLabel}
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                checked={draft.showInList}
                onChange={(event) => setDraft({ ...draft, showInList: event.target.checked })}
              />
              {ar.customFields.showInListLabel}
            </label>
          </div>

          {formError ? <p className="text-xs font-medium text-rose-600">{formError}</p> : null}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              {ar.common.cancel}
            </Button>
            <Button onClick={() => void saveDraft()}>{ar.customFields.saveButton}</Button>
          </div>
        </div>
      ) : null}

      {entityFields.length === 0 ? (
        <EmptyState
          message={fillTemplate(ar.customFields.emptyMessage, { entity: entityLabel(entity) })}
          actionLabel={canEdit ? ar.customFields.addButton : undefined}
          onAction={canEdit ? startCreate : undefined}
        />
      ) : (
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.customFields.tableField}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.customFields.tableType}</th>
                <th className="px-4 py-3 font-semibold text-start">
                  {ar.customFields.tableRequired}
                </th>
                <th className="px-4 py-3 font-semibold text-start">{ar.customFields.tableList}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.customFields.tableOrder}</th>
                {canEdit ? (
                  <th className="px-4 py-3 font-semibold text-end">
                    {ar.customFields.tableActions}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entityFields.map((field, index) => (
                <tr key={field.id} className="hover:bg-blue-50/30">
                  <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                    {field.label}
                    {field.field_type === 'select' ? (
                      <span className="mt-0.5 block text-[11px] font-normal text-slate-400">
                        {field.options.join(ar.common.listSeparator)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {typeLabel(field.field_type)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {field.is_required ? ar.customFields.yes : ar.customFields.no}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {field.show_in_list ? ar.customFields.yes : ar.customFields.no}
                  </td>
                  <td className="px-4 py-3">
                    {canEdit ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={ar.customFields.moveUp}
                          aria-label={ar.customFields.moveUp}
                          disabled={index === 0}
                          onClick={() => void move(field, -1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:text-slate-900 disabled:opacity-40"
                        >
                          <ChevronDownIcon className="h-3.5 w-3.5 rotate-180" />
                        </button>
                        <button
                          type="button"
                          title={ar.customFields.moveDown}
                          aria-label={ar.customFields.moveDown}
                          disabled={index === entityFields.length - 1}
                          onClick={() => void move(field, 1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:text-slate-900 disabled:opacity-40"
                        >
                          <ChevronDownIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs tabular-nums text-slate-500">{index + 1}</span>
                    )}
                  </td>
                  {canEdit ? (
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={ar.common.edit}
                          aria-label={ar.common.edit}
                          onClick={() => startEdit(field)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:text-slate-900"
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          title={ar.common.delete}
                          aria-label={ar.common.delete}
                          onClick={() => setPendingDelete(field)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={ar.customFields.deleteTitle}
        message={fillTemplate(ar.customFields.deleteMessage, {
          field: pendingDelete?.label ?? '',
        })}
        isPending={deleteField.isPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
