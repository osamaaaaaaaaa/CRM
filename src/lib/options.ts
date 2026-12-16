import { ar } from '../i18n/ar';
import type { SelectOption } from '../components/ui/SearchableSelect';
import {
  getLeadStatusDotClass,
  getStageDotClass,
  getUnitStatusDotClass,
} from '../components/ui/Badge';

export const PRIORITY_OPTIONS: SelectOption[] = [
  { value: 'high', label: ar.common.priorities.high, dotClass: 'bg-amber-400' },
  { value: 'medium', label: ar.common.priorities.medium, dotClass: 'bg-teal-400' },
  { value: 'low', label: ar.common.priorities.low, dotClass: 'bg-zinc-500' },
];

export const LEAD_STATUS_OPTIONS: SelectOption[] = (
  Object.keys(ar.leads.statuses) as Array<keyof typeof ar.leads.statuses>
).map((key) => ({
  value: key,
  label: ar.leads.statuses[key],
  dotClass: getLeadStatusDotClass(key),
}));

export const SOURCE_OPTIONS: SelectOption[] = (
  Object.keys(ar.common.sources) as Array<keyof typeof ar.common.sources>
).map((key) => ({
  value: key,
  label: ar.common.sources[key],
}));

export const CITY_OPTIONS: SelectOption[] = (
  Object.keys(ar.common.cities) as Array<keyof typeof ar.common.cities>
).map((key) => ({
  value: key,
  label: ar.common.cities[key],
}));

export const INDUSTRY_OPTIONS: SelectOption[] = (
  Object.keys(ar.common.industries) as Array<keyof typeof ar.common.industries>
).map((key) => ({
  value: key,
  label: ar.common.industries[key],
}));

export const BUSINESS_TYPE_OPTIONS: SelectOption[] = (
  Object.keys(ar.businessTypes) as Array<keyof typeof ar.businessTypes>
).map((key) => ({
  value: key,
  label: ar.businessTypes[key],
}));

export const ACTIVITY_KIND_OPTIONS: SelectOption[] = (
  Object.keys(ar.activities.kinds) as Array<keyof typeof ar.activities.kinds>
).map((key) => ({
  value: key,
  label: ar.activities.kinds[key],
}));

export const STAGE_COLOR_OPTIONS: SelectOption[] = (
  Object.keys(ar.deals.colors) as Array<keyof typeof ar.deals.colors>
).map((key) => ({
  value: key,
  label: ar.deals.colors[key],
  dotClass: getStageDotClass(key),
}));

export const INVITE_ROLE_OPTIONS: SelectOption[] = [
  { value: 'admin', label: ar.team.roles.admin, sublabel: ar.team.roleDescriptions.admin },
  { value: 'sales', label: ar.team.roles.sales, sublabel: ar.team.roleDescriptions.sales },
  { value: 'support', label: ar.team.roles.support, sublabel: ar.team.roleDescriptions.support },
  { value: 'viewer', label: ar.team.roles.viewer, sublabel: ar.team.roleDescriptions.viewer },
];

export function formatSourceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.common.sources;
  return map[value] ?? value;
}

export function formatCityLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.common.cities;
  return map[value] ?? value;
}

export function formatBusinessTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.businessTypes;
  return map[value] ?? value;
}

export function formatIndustryLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.common.industries;
  return map[value] ?? value;
}

export function formatActivityKind(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.activities.kinds;
  return map[value] ?? value;
}

export const UNIT_TYPE_OPTIONS: SelectOption[] = (
  Object.keys(ar.units.types) as Array<keyof typeof ar.units.types>
).map((key) => ({
  value: key,
  label: ar.units.types[key],
}));

export const UNIT_STATUS_OPTIONS: SelectOption[] = (
  Object.keys(ar.units.statuses) as Array<keyof typeof ar.units.statuses>
).map((key) => ({
  value: key,
  label: ar.units.statuses[key],
  dotClass: getUnitStatusDotClass(key),
}));

export function formatUnitTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.units.types;
  return map[value] ?? value;
}

export function formatUnitStatusLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = ar.units.statuses;
  return map[value] ?? value;
}
