/**
 * Fills `{name}` placeholders in an Arabic string so a translator keeps whole
 * sentences in `src/i18n/ar.ts` instead of having the UI glue fragments
 * together.
 */
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) => {
    const value = values[key];
    return value === undefined ? placeholder : String(value);
  });
}
