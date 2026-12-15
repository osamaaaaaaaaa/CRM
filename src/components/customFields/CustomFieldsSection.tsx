import { ar } from '../../i18n/ar';
import { Input } from '../ui/Input';
import { SearchableSelect } from '../ui/SearchableSelect';
import type {
  CustomField,
  CustomFieldValueMap,
  CustomValueErrors,
} from '../../features/customFields/types';

interface CustomFieldsSectionProps {
  fields: CustomField[];
  values: CustomFieldValueMap;
  errors: CustomValueErrors;
  onChange: (fieldId: string, value: string) => void;
  disabled?: boolean;
}

function errorLabel(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return ar.customFields.valueErrors[code as keyof typeof ar.customFields.valueErrors];
}

export function CustomFieldsSection({
  fields,
  values,
  errors,
  onChange,
  disabled = false,
}: CustomFieldsSectionProps) {
  if (fields.length === 0) return null;

  return (
    <div className="space-y-4">
      <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
        {ar.customFields.sectionTitle}
      </h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `custom-field-${field.id}`;
          const value = values[field.id] ?? '';
          const error = errorLabel(errors[field.id]);
          const label = field.is_required ? `${field.label} *` : field.label;

          if (field.field_type === 'select') {
            return (
              <SearchableSelect
                key={field.id}
                label={label}
                value={value}
                disabled={disabled}
                onChange={(next) => onChange(field.id, next)}
                error={error}
                options={[
                  { value: '', label: ar.common.none },
                  ...field.options.map((option) => ({ value: option, label: option })),
                ]}
              />
            );
          }

          return (
            <Input
              key={field.id}
              id={id}
              name={id}
              label={label}
              value={value}
              disabled={disabled}
              error={error}
              dir={field.field_type === 'text' ? undefined : 'ltr'}
              type={
                field.field_type === 'number'
                  ? 'number'
                  : field.field_type === 'date'
                    ? 'date'
                    : 'text'
              }
              step={field.field_type === 'number' ? '0.0001' : undefined}
              onChange={(event) => onChange(field.id, event.target.value)}
            />
          );
        })}
      </div>
    </div>
  );
}
