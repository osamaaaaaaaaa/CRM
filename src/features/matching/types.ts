import type { Database } from '../../types/database';

export type MatchCriteria = Database['public']['Tables']['match_criteria']['Row'];

/** Which record the criteria hang on: exactly one of these is set on a row. */
export type MatchRecordKind = 'lead' | 'deal' | 'contact';

export interface MatchCriteriaInput {
  projectId: string | null;
  district: string | null;
  budgetFromMinor: number | null;
  budgetToMinor: number | null;
  rooms: number | null;
  unitType: string | null;
  note: string | null;
}

/** The criteria as the ranking function reads them: camel case, no database ids to guess. */
export interface MatchCriteriaValue {
  projectId: string | null;
  district: string | null;
  budgetFromMinor: number | null;
  budgetToMinor: number | null;
  rooms: number | null;
  unitType: string | null;
}

/** A unit as the ranking function sees it, with its project already resolved. */
export interface MatchUnit {
  id: string;
  code: string;
  projectId: string;
  projectName: string | null;
  projectLocation: string | null;
  unitType: string;
  bedrooms: number | null;
  areaSqm: number | null;
  priceMinor: number;
  status: string;
}

/** Why a unit matched, as keys the screen renders from `ar.ts`. */
export type MatchReasonKey =
  | 'withinBudget'
  | 'belowBudget'
  | 'rooms'
  | 'roomsNear'
  | 'district'
  | 'unitType'
  | 'project'
  | 'available'
  | 'reserved';

export interface UnitMatch {
  unit: MatchUnit;
  score: number;
  reasons: MatchReasonKey[];
}

export const EMPTY_CRITERIA: MatchCriteriaInput = {
  projectId: null,
  district: null,
  budgetFromMinor: null,
  budgetToMinor: null,
  rooms: null,
  unitType: null,
  note: null,
};

export function hasAnyCriteria(value: MatchCriteriaValue): boolean {
  return (
    value.projectId !== null ||
    (value.district !== null && value.district.trim() !== '') ||
    value.budgetFromMinor !== null ||
    value.budgetToMinor !== null ||
    value.rooms !== null ||
    value.unitType !== null
  );
}
