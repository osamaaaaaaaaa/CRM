import { describe, expect, it } from 'vitest';
import { countUnitsByStatus, EMPTY_UNIT_FILTERS, filterUnits } from './types';
import type { Unit } from './types';

function makeUnit(overrides: Partial<Unit>): Unit {
  return {
    id: 'unit-1',
    tenant_id: 'tenant-1',
    project_id: 'project-1',
    code: 'A-101',
    unit_type: 'residential',
    area_sqm: 120,
    bedrooms: 3,
    bathrooms: 2,
    floor: 'الثاني',
    building: 'A',
    price_minor: 250000000,
    currency: 'EGP',
    status: 'available',
    deal_id: null,
    notes: null,
    status_changed_at: '2026-12-16T00:00:00Z',
    created_by: 'user-1',
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
    ...overrides,
  };
}

const units: Unit[] = [
  makeUnit({ id: 'u1', code: 'A-101' }),
  makeUnit({
    id: 'u2',
    code: 'A-102',
    unit_type: 'commercial',
    area_sqm: 80,
    price_minor: 100000000,
    status: 'reserved',
  }),
  makeUnit({
    id: 'u3',
    code: 'B-201',
    project_id: 'project-2',
    building: 'B',
    area_sqm: 200,
    price_minor: 500000000,
    status: 'sold',
  }),
];

describe('filterUnits', () => {
  it('returns every unit when no filter is set', () => {
    expect(filterUnits(units, EMPTY_UNIT_FILTERS)).toHaveLength(3);
  });

  it('filters by project', () => {
    const result = filterUnits(units, { ...EMPTY_UNIT_FILTERS, projectId: 'project-2' });
    expect(result.map((u) => u.code)).toEqual(['B-201']);
  });

  it('filters by type and status together', () => {
    const result = filterUnits(units, {
      ...EMPTY_UNIT_FILTERS,
      type: 'commercial',
      status: 'reserved',
    });
    expect(result.map((u) => u.code)).toEqual(['A-102']);
  });

  it('filters by area range inclusive of the bounds', () => {
    const result = filterUnits(units, { ...EMPTY_UNIT_FILTERS, minArea: '120', maxArea: '200' });
    expect(result.map((u) => u.code).sort()).toEqual(['A-101', 'B-201']);
  });

  it('filters by price range in EGP against piastre amounts', () => {
    const result = filterUnits(units, {
      ...EMPTY_UNIT_FILTERS,
      minPrice: '1000000',
      maxPrice: '2500000',
    });
    expect(result.map((u) => u.code).sort()).toEqual(['A-101', 'A-102']);
  });

  it('matches the search box on code and building', () => {
    expect(filterUnits(units, { ...EMPTY_UNIT_FILTERS, search: 'b-2' }).map((u) => u.code)).toEqual(
      ['B-201']
    );
    expect(filterUnits(units, { ...EMPTY_UNIT_FILTERS, search: 'A' }).map((u) => u.code)).toEqual([
      'A-101',
      'A-102',
    ]);
  });
});

describe('countUnitsByStatus', () => {
  it('counts each status and ignores unknown values', () => {
    const counts = countUnitsByStatus([...units, makeUnit({ id: 'u4', status: 'unknown' })]);
    expect(counts).toEqual({ available: 1, reserved: 1, contracted: 0, sold: 1 });
  });
});
