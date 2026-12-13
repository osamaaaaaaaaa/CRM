import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { z } from 'zod';

export function zodResolver<T extends FieldValues>(schema: z.ZodType<T>): Resolver<T> {
  return async (values) => {
    const result = schema.safeParse(values);
    if (result.success) {
      return { values: result.data, errors: {} };
    }

    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (key && !(key in errors)) {
        errors[key] = { type: issue.code, message: issue.message };
      }
    }

    return {
      values: {},
      // Maps flat Zod first-level field errors to RHF's FieldErrors<T> shape.
      errors: errors as FieldErrors<T>,
    };
  };
}
