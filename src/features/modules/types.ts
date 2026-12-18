/**
 * Which modules a tenant has, and the preset each business type starts on.
 *
 * The database owns the truth: `tenants.enabled_modules`, filled by the preset trigger in
 * `supabase/migrations/20261216021100_tenant_business_type_modules.sql`. This file names the
 * same keys, groups them for the nav and the settings screen, and mirrors the presets so the
 * settings screen can show what a change turns on before it is saved. The two lists are kept
 * in step by `types.test.ts` and by `supabase/tests/tenant_modules_test.sql`.
 */

export const MODULE_KEYS = [
  'reports',
  'forecast',
  'leads',
  'deals',
  'quotations',
  'invoices',
  'collections',
  'automation',
  'custom_fields',
  'email',
  'projects',
  'units',
  'reservations',
  'brokers',
  'visits',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const BUSINESS_TYPES = [
  'real_estate',
  'software',
  'trading',
  'services',
  'contracting',
  'education',
  'other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** The ten modules every business type keeps, whether or not it sells property. */
export const SALES_MODULES: readonly ModuleKey[] = [
  'reports',
  'forecast',
  'leads',
  'deals',
  'quotations',
  'invoices',
  'collections',
  'automation',
  'custom_fields',
  'email',
];

/** The five modules only the real-estate type starts with. */
export const REAL_ESTATE_MODULES: readonly ModuleKey[] = [
  'projects',
  'units',
  'reservations',
  'brokers',
  'visits',
];

export function isBusinessType(value: string | null | undefined): value is BusinessType {
  return typeof value === 'string' && (BUSINESS_TYPES as readonly string[]).includes(value);
}

export function isModuleKey(value: string | null | undefined): value is ModuleKey {
  return typeof value === 'string' && (MODULE_KEYS as readonly string[]).includes(value);
}

/** The modules a business type starts on. Mirrors `public.modules_for_business_type()`. */
export function presetModules(businessType: string | null | undefined): ModuleKey[] {
  if (businessType === 'real_estate') return [...MODULE_KEYS];
  return [...SALES_MODULES];
}

/** Drops anything the catalog does not know and puts the list back in catalog order. */
export function sortModules(modules: readonly string[] | null | undefined): ModuleKey[] {
  const known = new Set((modules ?? []).filter(isModuleKey));
  return MODULE_KEYS.filter((key) => known.has(key));
}

/**
 * A tenant whose module list has not loaded yet is not a tenant with no modules: reading an
 * unknown list as "everything off" would flash a locked app on every page load.
 */
export function isModuleEnabled(
  modules: readonly string[] | null | undefined,
  module: ModuleKey
): boolean {
  if (modules === null || modules === undefined) return true;
  return modules.includes(module);
}

/** One module on or off, in catalog order, with anything unknown dropped. */
export function withModuleToggled(
  modules: readonly string[] | null | undefined,
  module: ModuleKey
): ModuleKey[] {
  const known = new Set((modules ?? []).filter(isModuleKey));
  if (known.has(module)) known.delete(module);
  else known.add(module);
  return MODULE_KEYS.filter((key) => known.has(key));
}

export function moduleGroup(module: ModuleKey): 'sales' | 'realEstate' {
  return REAL_ESTATE_MODULES.includes(module) ? 'realEstate' : 'sales';
}
