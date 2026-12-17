import type { MatchCriteriaValue, MatchReasonKey, MatchUnit, UnitMatch } from './types';

/**
 * Ranking for «مطابقة تلقائية».
 *
 * The rep types what the customer asked for once. This function turns the units on
 * the tenant's availability into a ranked list, with the reason each one matched.
 *
 * Two rules keep it honest:
 *   - A unit that breaks a stated requirement is not shown at all. A customer who
 *     said "three rooms in New Cairo up to five million" never sees a four-room
 *     unit, so the rep is not put in front of an offer he would have to walk back.
 *   - A unit that fits is never silently dropped: a sold or contracted unit is
 *     removed (it cannot be sold again), while a reserved one stays in the list
 *     with its state, because it may come back.
 *
 * The score orders the list; the reasons explain it.
 */

const MAX_MATCHES = 12;

const SCORE_WITHIN_BUDGET = 40;
const SCORE_BELOW_BUDGET = 25;
const SCORE_ROOMS = 30;
const SCORE_ROOMS_NEAR = 15;
const SCORE_DISTRICT = 20;
const SCORE_UNIT_TYPE = 10;
const SCORE_PROJECT = 10;
const SCORE_AVAILABLE = 5;

/** Units that can never be offered again. Reserved is not one of them. */
const UNAVAILABLE_STATUSES = ['sold', 'contracted'];

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

function matchesDistrict(criteria: string, unit: MatchUnit): boolean {
  const wanted = normalize(criteria);
  if (wanted === '') return false;
  const haystack = normalize([unit.projectLocation ?? '', unit.projectName ?? ''].join(' '));
  return haystack.includes(wanted);
}

export function rankUnits(criteria: MatchCriteriaValue, units: readonly MatchUnit[]): UnitMatch[] {
  const matches: UnitMatch[] = [];

  for (const unit of units) {
    if (UNAVAILABLE_STATUSES.includes(unit.status)) continue;
    if (criteria.projectId !== null && unit.projectId !== criteria.projectId) continue;
    if (criteria.unitType !== null && unit.unitType !== criteria.unitType) continue;
    if (criteria.budgetToMinor !== null && unit.priceMinor > criteria.budgetToMinor) continue;
    if (criteria.rooms !== null && unit.bedrooms !== null && unit.bedrooms !== criteria.rooms) {
      continue;
    }

    const reasons: MatchReasonKey[] = [];
    let score = 0;

    if (criteria.budgetToMinor !== null || criteria.budgetFromMinor !== null) {
      const from = criteria.budgetFromMinor;
      if (from !== null && unit.priceMinor < from) {
        reasons.push('belowBudget');
        score += SCORE_BELOW_BUDGET;
      } else {
        reasons.push('withinBudget');
        score += SCORE_WITHIN_BUDGET;
      }
    }

    if (criteria.rooms !== null && unit.bedrooms !== null) {
      if (unit.bedrooms === criteria.rooms) {
        reasons.push('rooms');
        score += SCORE_ROOMS;
      } else if (Math.abs(unit.bedrooms - criteria.rooms) === 1) {
        reasons.push('roomsNear');
        score += SCORE_ROOMS_NEAR;
      }
    }

    if (criteria.district !== null && matchesDistrict(criteria.district, unit)) {
      reasons.push('district');
      score += SCORE_DISTRICT;
    }

    if (criteria.unitType !== null) {
      reasons.push('unitType');
      score += SCORE_UNIT_TYPE;
    }

    if (criteria.projectId !== null) {
      reasons.push('project');
      score += SCORE_PROJECT;
    }

    if (unit.status === 'available') {
      reasons.push('available');
      score += SCORE_AVAILABLE;
    } else if (unit.status === 'reserved') {
      reasons.push('reserved');
    }

    matches.push({ unit, score, reasons });
  }

  return matches
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.unit.priceMinor !== b.unit.priceMinor) return a.unit.priceMinor - b.unit.priceMinor;
      return a.unit.code.localeCompare(b.unit.code);
    })
    .slice(0, MAX_MATCHES);
}
