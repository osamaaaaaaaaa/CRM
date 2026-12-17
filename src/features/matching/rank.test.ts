import { describe, expect, it } from 'vitest';
import { rankUnits } from './rank';
import type { MatchCriteriaValue, MatchUnit } from './types';

const CRITERIA: MatchCriteriaValue = {
  projectId: null,
  district: null,
  budgetFromMinor: null,
  budgetToMinor: null,
  rooms: null,
  unitType: null,
};

function unit(over: Partial<MatchUnit> & { id: string; code: string }): MatchUnit {
  return {
    projectId: 'project-1',
    projectName: 'كمبوند النيل',
    projectLocation: 'التجمع الخامس',
    unitType: 'residential',
    bedrooms: 3,
    areaSqm: 150,
    priceMinor: 450_000_000,
    status: 'available',
    ...over,
  };
}

const UNITS: MatchUnit[] = [
  unit({ id: 'u1', code: 'A-101' }),
  unit({ id: 'u2', code: 'A-102', bedrooms: 4, priceMinor: 700_000_000 }),
  unit({ id: 'u3', code: 'A-103', bedrooms: 2, priceMinor: 300_000_000 }),
  unit({
    id: 'u4',
    code: 'B-201',
    projectId: 'project-2',
    projectName: 'كمبوند المعادي',
    projectLocation: 'المعادي',
    priceMinor: 420_000_000,
  }),
  unit({ id: 'u5', code: 'A-104', status: 'reserved' }),
  unit({ id: 'u6', code: 'A-105', status: 'sold' }),
  unit({ id: 'u7', code: 'A-106', unitType: 'commercial', bedrooms: null }),
];

describe('rankUnits', () => {
  it('never offers a sold or contracted unit, but keeps a reserved one with its state', () => {
    const matches = rankUnits(CRITERIA, UNITS);
    const codes = matches.map((match) => match.unit.code);
    expect(codes).not.toContain('A-105');
    expect(codes).toContain('A-104');
    const reserved = matches.find((match) => match.unit.code === 'A-104');
    expect(reserved?.reasons).toContain('reserved');
  });

  it('drops a unit above the budget instead of showing a near miss', () => {
    const matches = rankUnits({ ...CRITERIA, budgetToMinor: 500_000_000 }, UNITS);
    expect(matches.map((match) => match.unit.code)).not.toContain('A-102');
    expect(matches.every((match) => match.unit.priceMinor <= 500_000_000)).toBe(true);
  });

  it('drops a unit with the wrong number of rooms when rooms were asked for', () => {
    const matches = rankUnits({ ...CRITERIA, rooms: 3 }, UNITS);
    expect(
      matches.every((match) => match.unit.bedrooms === 3 || match.unit.bedrooms === null)
    ).toBe(true);
    expect(matches.map((match) => match.unit.code)).not.toContain('A-102');
  });

  it('drops a unit in another project when a project was chosen', () => {
    const matches = rankUnits({ ...CRITERIA, projectId: 'project-2' }, UNITS);
    expect(matches.map((match) => match.unit.code)).toEqual(['B-201']);
    expect(matches[0]?.reasons).toContain('project');
  });

  it('drops a unit of another type when a type was chosen', () => {
    const matches = rankUnits({ ...CRITERIA, unitType: 'commercial' }, UNITS);
    expect(matches.map((match) => match.unit.code)).toEqual(['A-106']);
  });

  it('says why each match matched', () => {
    const matches = rankUnits(
      {
        ...CRITERIA,
        district: 'التجمع',
        rooms: 3,
        budgetFromMinor: 400_000_000,
        budgetToMinor: 500_000_000,
        unitType: 'residential',
      },
      UNITS
    );
    const best = matches[0];
    expect(best?.unit.code).toBe('A-101');
    expect(best?.reasons).toEqual(
      expect.arrayContaining(['withinBudget', 'rooms', 'district', 'unitType', 'available'])
    );
  });

  it('marks a unit cheaper than the range as below budget rather than within it', () => {
    const matches = rankUnits(
      { ...CRITERIA, budgetFromMinor: 400_000_000, budgetToMinor: 500_000_000 },
      [unit({ id: 'cheap', code: 'C-1', priceMinor: 200_000_000 })]
    );
    expect(matches[0]?.reasons).toContain('belowBudget');
    expect(matches[0]?.reasons).not.toContain('withinBudget');
  });

  it('ranks the better fit first and the cheaper one first on a tie', () => {
    const matches = rankUnits({ ...CRITERIA, rooms: 3, budgetToMinor: 500_000_000 }, [
      unit({ id: 'x', code: 'X-1', bedrooms: 3, priceMinor: 480_000_000 }),
      unit({ id: 'y', code: 'Y-1', bedrooms: 3, priceMinor: 410_000_000 }),
    ]);
    expect(matches.map((match) => match.unit.code)).toEqual(['Y-1', 'X-1']);
  });

  it('returns everything sellable when nothing was asked for', () => {
    const matches = rankUnits(CRITERIA, UNITS);
    // Seven units, one of them sold: the other six are still offerable.
    expect(matches).toHaveLength(6);
    expect(matches[0]?.reasons).toEqual(['available']);
  });

  it('keeps a unit whose rooms are unknown rather than hiding it', () => {
    const matches = rankUnits({ ...CRITERIA, rooms: 3 }, [
      unit({ id: 'z', code: 'Z-1', bedrooms: null }),
    ]);
    expect(matches.map((match) => match.unit.code)).toEqual(['Z-1']);
    expect(matches[0]?.reasons).not.toContain('rooms');
  });

  it('caps the list at twelve so the screen stays readable', () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      unit({ id: `m${index}`, code: `M-${index}` })
    );
    expect(rankUnits(CRITERIA, many)).toHaveLength(12);
  });

  it('finds the district through the project name and location, in either spelling', () => {
    const matches = rankUnits({ ...CRITERIA, district: 'المعادى' }, [
      unit({
        id: 'd1',
        code: 'D-1',
        projectId: 'project-3',
        projectName: 'كمبوند المعادي',
        projectLocation: 'المعادي',
      }),
    ]);
    expect(matches[0]?.reasons).toContain('district');
  });
});
