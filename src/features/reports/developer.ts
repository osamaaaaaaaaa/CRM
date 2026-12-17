/**
 * «تقرير للمطور» — the per-project funnel a developer asks for every month:
 * how many leads, how many visits, how many reservations, how many contracts,
 * and what share moved from one step to the next.
 *
 * Where each number comes from, and why:
 *   - A lead belongs to a project when the record it came from points at one:
 *     the criteria the rep saved with a project, a visit on one of its units, a
 *     reservation on one of its units, or a deal on one of its units. The schema
 *     has no `leads.project_id`, so this is the honest join instead of a guess.
 *   - A visit, a reservation and a deal are dated by the row that happened
 *     (`scheduled_at`, `created_at`) and counted only inside the range.
 *   - A contract is a deal in a stage marked won. The pipeline already owns that
 *     definition and the reports page uses the same one.
 *   - A step with nothing to divide by reports `null`, not `0%`, so a month with
 *     no visits does not read as a total failure.
 */
import type { Broker } from '../brokers/types';
import type { Deal, PipelineStage } from '../deals/types';
import type { Lead } from '../leads/types';
import type { MatchCriteria } from '../matching/types';
import type { Project } from '../projects/types';
import type { UnitHold } from '../reservations/types';
import type { Unit } from '../units/types';
import type { UnitVisit } from '../visits/types';
import type { RangeBounds } from './range';

export interface DeveloperReportInput {
  projects: readonly Project[];
  units: readonly Unit[];
  visits: readonly UnitVisit[];
  holds: readonly UnitHold[];
  deals: readonly Deal[];
  stages: readonly PipelineStage[];
  leads: readonly Lead[];
  criteria: readonly MatchCriteria[];
  brokers: readonly Broker[];
  /** `user_id` to something a person reads, already resolved by the screen. */
  repName: (userId: string | null) => string;
}

export interface DeveloperConversions {
  leadsToVisits: number | null;
  visitsToReservations: number | null;
  reservationsToDeals: number | null;
  leadsToDeals: number | null;
}

export interface DeveloperRow {
  projectId: string;
  projectName: string;
  developer: string | null;
  leads: number;
  visits: number;
  visitsDone: number;
  reservations: number;
  dealsWon: number;
  dealsValueMinor: number;
  conversions: DeveloperConversions;
}

export interface DeveloperBreakdownRow {
  key: string;
  label: string;
  visits: number;
  reservations: number;
  dealsWon: number;
  dealsValueMinor: number;
}

export interface DeveloperReport {
  rows: DeveloperRow[];
  totals: DeveloperRow;
  reps: DeveloperBreakdownRow[];
  brokers: DeveloperBreakdownRow[];
}

function pct(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function inRange(iso: string | null, bounds: RangeBounds): boolean {
  if (!iso) return false;
  const value = new Date(iso).getTime();
  if (Number.isNaN(value)) return false;
  return value >= new Date(bounds.fromIso).getTime() && value < new Date(bounds.toIso).getTime();
}

function emptyRow(project: Project): DeveloperRow {
  return {
    projectId: project.id,
    projectName: project.name,
    developer: project.developer,
    leads: 0,
    visits: 0,
    visitsDone: 0,
    reservations: 0,
    dealsWon: 0,
    dealsValueMinor: 0,
    conversions: {
      leadsToVisits: null,
      visitsToReservations: null,
      reservationsToDeals: null,
      leadsToDeals: null,
    },
  };
}

function withConversions(row: DeveloperRow): DeveloperRow {
  return {
    ...row,
    conversions: {
      leadsToVisits: pct(row.visits, row.leads),
      visitsToReservations: pct(row.reservations, row.visits),
      reservationsToDeals: pct(row.dealsWon, row.reservations),
      leadsToDeals: pct(row.dealsWon, row.leads),
    },
  };
}

export function buildDeveloperReport(
  input: DeveloperReportInput,
  bounds: RangeBounds
): DeveloperReport {
  const unitProject = new Map<string, string>();
  for (const unit of input.units) unitProject.set(unit.id, unit.project_id);

  const leadOwner = new Map<string, string | null>();
  for (const lead of input.leads) leadOwner.set(lead.id, lead.owner_id);

  const criteriaProjectByLead = new Map<string, string>();
  for (const row of input.criteria) {
    if (row.lead_id !== null && row.project_id !== null) {
      criteriaProjectByLead.set(row.lead_id, row.project_id);
    }
  }

  const rows = new Map<string, DeveloperRow>();
  for (const project of input.projects) rows.set(project.id, emptyRow(project));

  /** Every lead that touched a project inside the range, per project. */
  const leadsByProject = new Map<string, Set<string>>();
  const addLead = (projectId: string, leadId: string | null): void => {
    if (leadId === null) return;
    const bucket = leadsByProject.get(projectId) ?? new Set<string>();
    bucket.add(leadId);
    leadsByProject.set(projectId, bucket);
  };

  // Leads whose saved criteria name the project, created inside the range.
  for (const lead of input.leads) {
    if (!inRange(lead.created_at, bounds)) continue;
    const projectId = criteriaProjectByLead.get(lead.id);
    if (projectId) addLead(projectId, lead.id);
  }

  const reps = new Map<string, DeveloperBreakdownRow>();
  const repRow = (key: string, label: string): DeveloperBreakdownRow => {
    const existing = reps.get(key);
    if (existing) return existing;
    const created: DeveloperBreakdownRow = {
      key,
      label,
      visits: 0,
      reservations: 0,
      dealsWon: 0,
      dealsValueMinor: 0,
    };
    reps.set(key, created);
    return created;
  };

  for (const visit of input.visits) {
    if (!inRange(visit.scheduled_at, bounds)) continue;
    const projectId = visit.unit_id !== null ? (unitProject.get(visit.unit_id) ?? null) : null;
    const resolved = projectId ?? criteriaProjectByLead.get(visit.lead_id) ?? null;
    if (resolved === null) continue;
    const row = rows.get(resolved);
    if (!row) continue;
    row.visits += 1;
    if (visit.status === 'done') row.visitsDone += 1;
    addLead(resolved, visit.lead_id);
    const rep = repRow(
      visit.assigned_to ?? 'unassigned',
      visit.assigned_to ? input.repName(visit.assigned_to) : ''
    );
    rep.visits += 1;
  }

  for (const hold of input.holds) {
    if (!inRange(hold.created_at, bounds)) continue;
    const projectId = unitProject.get(hold.unit_id) ?? null;
    if (projectId === null) continue;
    const row = rows.get(projectId);
    if (!row) continue;
    row.reservations += 1;
    addLead(projectId, hold.lead_id);
    // A reservation is the customer's, so it counts for the rep who owns the lead.
    const ownerId = hold.lead_id === null ? null : (leadOwner.get(hold.lead_id) ?? null);
    const rep = repRow(ownerId ?? 'unassigned', ownerId ? input.repName(ownerId) : '');
    rep.reservations += 1;
  }

  const wonStageIds = new Set(
    input.stages.filter((stage) => stage.is_won).map((stage) => stage.id)
  );

  const brokers = new Map<string, DeveloperBreakdownRow>();
  for (const deal of input.deals) {
    if (!inRange(deal.created_at, bounds)) continue;
    if (!wonStageIds.has(deal.stage_id)) continue;
    const projectId = deal.unit_id !== null ? (unitProject.get(deal.unit_id) ?? null) : null;
    if (projectId === null) continue;
    const row = rows.get(projectId);
    if (!row) continue;
    row.dealsWon += 1;
    row.dealsValueMinor += deal.amount_minor;
    addLead(projectId, deal.lead_id);

    const rep = repRow(
      deal.owner_id ?? 'unassigned',
      deal.owner_id ? input.repName(deal.owner_id) : ''
    );
    rep.dealsWon += 1;
    rep.dealsValueMinor += deal.amount_minor;

    if (deal.broker_id !== null) {
      const broker = input.brokers.find((item) => item.id === deal.broker_id);
      const key = `broker:${deal.broker_id}`;
      const existing = brokers.get(key) ?? {
        key,
        label: broker?.name ?? '',
        visits: 0,
        reservations: 0,
        dealsWon: 0,
        dealsValueMinor: 0,
      };
      existing.dealsWon += 1;
      existing.dealsValueMinor += deal.amount_minor;
      brokers.set(key, existing);
    }
  }

  for (const [projectId, leadIds] of leadsByProject) {
    const row = rows.get(projectId);
    if (row) row.leads = leadIds.size;
  }

  const finished = [...rows.values()]
    .map(withConversions)
    .sort((a, b) => b.dealsWon - a.dealsWon || b.visits - a.visits || b.leads - a.leads);

  const totals: DeveloperRow = {
    projectId: 'all',
    projectName: '',
    developer: null,
    leads: finished.reduce((sum, row) => sum + row.leads, 0),
    visits: finished.reduce((sum, row) => sum + row.visits, 0),
    visitsDone: finished.reduce((sum, row) => sum + row.visitsDone, 0),
    reservations: finished.reduce((sum, row) => sum + row.reservations, 0),
    dealsWon: finished.reduce((sum, row) => sum + row.dealsWon, 0),
    dealsValueMinor: finished.reduce((sum, row) => sum + row.dealsValueMinor, 0),
    conversions: {
      leadsToVisits: null,
      visitsToReservations: null,
      reservationsToDeals: null,
      leadsToDeals: null,
    },
  };

  return {
    rows: finished,
    totals: withConversions(totals),
    reps: [...reps.values()].sort((a, b) => b.dealsWon - a.dealsWon || b.visits - a.visits),
    brokers: [...brokers.values()].sort((a, b) => b.dealsValueMinor - a.dealsValueMinor),
  };
}
