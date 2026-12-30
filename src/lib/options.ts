import { t } from '../i18n';
import type { SelectOption } from '../components/ui/SearchableSelect';
import {
  getLeadStatusDotClass,
  getStageDotClass,
  getUnitStatusDotClass,
} from '../components/ui/Badge';

export const PRIORITY_OPTIONS: SelectOption[] = [
  { value: 'high', label: t.common.priorities.high, dotClass: 'bg-amber-400' },
  { value: 'medium', label: t.common.priorities.medium, dotClass: 'bg-teal-400' },
  { value: 'low', label: t.common.priorities.low, dotClass: 'bg-zinc-500' },
];

export const LEAD_STATUS_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.statuses) as Array<keyof typeof t.leads.statuses>
).map((key) => ({
  value: key,
  label: t.leads.statuses[key],
  dotClass: getLeadStatusDotClass(key),
}));

export const SOURCE_OPTIONS: SelectOption[] = (
  Object.keys(t.common.sources) as Array<keyof typeof t.common.sources>
).map((key) => ({
  value: key,
  label: t.common.sources[key],
}));

export const LEAD_HEAT_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.heats) as Array<keyof typeof t.leads.heats>
).map((key) => ({
  value: key,
  label: t.leads.heats[key],
  dotClass: key === 'hot' ? 'bg-rose-500' : key === 'warm' ? 'bg-amber-400' : 'bg-sky-400',
}));

export const LEAD_PURPOSE_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.purposes) as Array<keyof typeof t.leads.purposes>
).map((key) => ({ value: key, label: t.leads.purposes[key] }));

export const LEAD_TIMELINE_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.purchaseTimelines) as Array<keyof typeof t.leads.purchaseTimelines>
).map((key) => ({ value: key, label: t.leads.purchaseTimelines[key] }));

export const LEAD_PAYMENT_METHOD_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.paymentMethods) as Array<keyof typeof t.leads.paymentMethods>
).map((key) => ({ value: key, label: t.leads.paymentMethods[key] }));

export const LEAD_PREFERRED_CONTACT_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.preferredContacts) as Array<keyof typeof t.leads.preferredContacts>
).map((key) => ({ value: key, label: t.leads.preferredContacts[key] }));

export const LEAD_PREFERRED_TIME_OPTIONS: SelectOption[] = (
  Object.keys(t.leads.preferredContactTimes) as Array<keyof typeof t.leads.preferredContactTimes>
).map((key) => ({ value: key, label: t.leads.preferredContactTimes[key] }));

export function formatLeadHeatLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.leads.heats;
  return map[value] ?? value;
}

export function formatLeadPurposeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.leads.purposes;
  return map[value] ?? value;
}

export const CITY_OPTIONS: SelectOption[] = (
  Object.keys(t.common.cities) as Array<keyof typeof t.common.cities>
).map((key) => ({
  value: key,
  label: t.common.cities[key],
}));

export const INDUSTRY_OPTIONS: SelectOption[] = (
  Object.keys(t.common.industries) as Array<keyof typeof t.common.industries>
).map((key) => ({
  value: key,
  label: t.common.industries[key],
}));

export const BUSINESS_TYPE_OPTIONS: SelectOption[] = (
  Object.keys(t.businessTypes) as Array<keyof typeof t.businessTypes>
).map((key) => ({
  value: key,
  label: t.businessTypes[key],
}));

export const ACTIVITY_KIND_OPTIONS: SelectOption[] = (
  Object.keys(t.activities.kinds) as Array<keyof typeof t.activities.kinds>
).map((key) => ({
  value: key,
  label: t.activities.kinds[key],
}));

export const ACTIVITY_OUTCOME_OPTIONS: SelectOption[] = [
  { value: '', label: t.common.none },
  ...(Object.keys(t.activities.outcomes) as Array<keyof typeof t.activities.outcomes>).map(
    (key) => ({ value: key, label: t.activities.outcomes[key] })
  ),
];

export const STAGE_COLOR_OPTIONS: SelectOption[] = (
  Object.keys(t.deals.colors) as Array<keyof typeof t.deals.colors>
).map((key) => ({
  value: key,
  label: t.deals.colors[key],
  dotClass: getStageDotClass(key),
}));

export const INVITE_ROLE_OPTIONS: SelectOption[] = [
  { value: 'admin', label: t.team.roles.admin, sublabel: t.team.roleDescriptions.admin },
  { value: 'sales', label: t.team.roles.sales, sublabel: t.team.roleDescriptions.sales },
  { value: 'support', label: t.team.roles.support, sublabel: t.team.roleDescriptions.support },
  { value: 'viewer', label: t.team.roles.viewer, sublabel: t.team.roleDescriptions.viewer },
  {
    value: 'marketing',
    label: t.team.roles.marketing,
    sublabel: t.team.roleDescriptions.marketing,
  },
];

export function formatSourceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.common.sources;
  return map[value] ?? value;
}

export function formatCityLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.common.cities;
  return map[value] ?? value;
}

export function formatBusinessTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.businessTypes;
  return map[value] ?? value;
}

export function formatIndustryLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.common.industries;
  return map[value] ?? value;
}

export function formatActivityKind(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.activities.kinds;
  return map[value] ?? value;
}

export const UNIT_TYPE_OPTIONS: SelectOption[] = (
  Object.keys(t.units.types) as Array<keyof typeof t.units.types>
).map((key) => ({
  value: key,
  label: t.units.types[key],
}));

export const UNIT_STATUS_OPTIONS: SelectOption[] = (
  Object.keys(t.units.statuses) as Array<keyof typeof t.units.statuses>
).map((key) => ({
  value: key,
  label: t.units.statuses[key],
  dotClass: getUnitStatusDotClass(key),
}));

export function formatUnitTypeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.units.types;
  return map[value] ?? value;
}

export function formatUnitStatusLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const map: Record<string, string> = t.units.statuses;
  return map[value] ?? value;
}
