import { ar } from '../../i18n/ar';
import { formatCustomValue, isEmptyCustomValue } from '../../features/customFields/validate';
import type {
  CustomField,
  CustomFieldValue,
  CustomFieldValueMap,
} from '../../features/customFields/types';

interface CustomFieldValuesProps {
  fields: CustomField[];
  rows: CustomFieldValue[];
  recordId: string;
}

function valueMapFor(rows: CustomFieldValue[], recordId: string): CustomFieldValueMap {
  const values: CustomFieldValueMap = {};

  for (const row of rows) {
    if (row.record_id !== recordId) continue;

    if (row.value_date) {
      values[row.field_id] = row.value_date;
    } else if (row.value_number !== null) {
      values[row.field_id] = String(row.value_number);
    } else {
      values[row.field_id] = row.value_text ?? '';
    }
  }

  return values;
}

export function CustomFieldValues({ fields, rows, recordId }: CustomFieldValuesProps) {
  const values = valueMapFor(rows, recordId);
  const filled = fields.filter((field) => !isEmptyCustomValue(values[field.id]));

  if (filled.length === 0) return null;

  return (
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <p className="text-xs font-semibold text-slate-500">{ar.customFields.sectionTitle}</p>
      <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
        {filled.map((field) => (
          <div key={field.id} className="space-y-1">
            <p className="text-slate-400">{field.label}</p>
            <p className="font-medium text-slate-800">
              {formatCustomValue(field, values[field.id])}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
