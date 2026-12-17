import { useMemo } from 'react';
import { useProjectsQuery } from '../projects/queries';
import { useUnitsQuery } from '../units/queries';
import type { Project } from '../projects/types';
import type { Unit } from '../units/types';
import { useMatchCriteriaQuery } from './queries';
import { rankUnits } from './rank';
import { hasAnyCriteria } from './types';
import type { MatchCriteria, MatchCriteriaValue, MatchRecordKind, MatchUnit } from './types';

/** A saved criteria row as the ranking function reads it. */
export function criteriaValue(saved: MatchCriteria | null | undefined): MatchCriteriaValue {
  return {
    projectId: saved?.project_id ?? null,
    district: saved?.district ?? null,
    budgetFromMinor: saved?.budget_from_minor ?? null,
    budgetToMinor: saved?.budget_to_minor ?? null,
    rooms: saved?.rooms ?? null,
    unitType: saved?.unit_type ?? null,
  };
}

/** The tenant's units as the ranking function sees them, each with its project resolved. */
export function toMatchUnits(units: Unit[], projects: Project[]): MatchUnit[] {
  const byId = new Map(projects.map((project) => [project.id, project]));
  return units.map((unit) => {
    const project = byId.get(unit.project_id);
    return {
      id: unit.id,
      code: unit.code,
      projectId: unit.project_id,
      projectName: project?.name ?? null,
      projectLocation: project?.location ?? null,
      unitType: unit.unit_type,
      bedrooms: unit.bedrooms,
      areaSqm: unit.area_sqm === null ? null : Number(unit.area_sqm),
      priceMinor: unit.price_minor,
      status: unit.status,
    };
  });
}

/**
 * What the record's matching button needs without opening the panel: whether anything is
 * saved, and how many units match. The panel itself ranks the same way, so the number on
 * the button is the number inside it.
 */
export function useMatchSummary(
  kind: MatchRecordKind,
  recordId: string,
  options: { enabled?: boolean } = {}
) {
  const enabled = options.enabled ?? true;
  const criteriaQuery = useMatchCriteriaQuery(kind, recordId);
  const unitsQuery = useUnitsQuery({ enabled });
  const projectsQuery = useProjectsQuery({ enabled });

  const saved = criteriaQuery.data ?? null;
  const criteria = useMemo(() => criteriaValue(saved), [saved]);
  const hasCriteria = hasAnyCriteria(criteria);

  const units = useMemo(
    () => toMatchUnits(unitsQuery.data ?? [], projectsQuery.data ?? []),
    [unitsQuery.data, projectsQuery.data]
  );

  const matches = useMemo(
    () => (hasCriteria ? rankUnits(criteria, units) : []),
    [criteria, units, hasCriteria]
  );

  return { saved, criteria, hasCriteria, matches, count: matches.length };
}
