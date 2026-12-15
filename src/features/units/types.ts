import type { Database } from '../../types/database';

export type Unit = Database['public']['Tables']['units']['Row'];
export type UnitPhoto = Database['public']['Tables']['unit_photos']['Row'];

export type UnitInsert = Omit<
  Database['public']['Tables']['units']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at' | 'status_changed_at'
>;
export type UnitUpdate = Omit<
  Database['public']['Tables']['units']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at' | 'status_changed_at'
>;

export type UnitType = 'residential' | 'commercial' | 'administrative';
export type UnitStatus = 'available' | 'reserved' | 'contracted' | 'sold';

export const UNIT_TYPE_VALUES: UnitType[] = ['residential', 'commercial', 'administrative'];
export const UNIT_STATUS_VALUES: UnitStatus[] = ['available', 'reserved', 'contracted', 'sold'];

export interface UnitFilters {
  search: string;
  projectId: string;
  type: string;
  status: string;
  minArea: string;
  maxArea: string;
  minPrice: string;
  maxPrice: string;
}

export const EMPTY_UNIT_FILTERS: UnitFilters = {
  search: '',
  projectId: '',
  type: '',
  status: '',
  minArea: '',
  maxArea: '',
  minPrice: '',
  maxPrice: '',
};

// Pure filter used by the availability screen and by its unit test, so the numbers a
// salesperson types (area in m², price in EGP) are compared in one place.
export function filterUnits(units: Unit[], filters: UnitFilters): Unit[] {
  const q = filters.search.trim().toLowerCase();
  const minArea = filters.minArea.trim() === '' ? null : Number(filters.minArea);
  const maxArea = filters.maxArea.trim() === '' ? null : Number(filters.maxArea);
  const minPriceEgp = filters.minPrice.trim() === '' ? null : Number(filters.minPrice);
  const maxPriceEgp = filters.maxPrice.trim() === '' ? null : Number(filters.maxPrice);
  const minPriceMinor = minPriceEgp === null ? null : Math.round(minPriceEgp * 100);
  const maxPriceMinor = maxPriceEgp === null ? null : Math.round(maxPriceEgp * 100);

  return units.filter((unit) => {
    if (filters.projectId && unit.project_id !== filters.projectId) return false;
    if (filters.type && unit.unit_type !== filters.type) return false;
    if (filters.status && unit.status !== filters.status) return false;
    if (minArea !== null && Number.isFinite(minArea) && (unit.area_sqm ?? 0) < minArea) {
      return false;
    }
    if (maxArea !== null && Number.isFinite(maxArea) && (unit.area_sqm ?? 0) > maxArea) {
      return false;
    }
    if (
      minPriceMinor !== null &&
      Number.isFinite(minPriceMinor) &&
      unit.price_minor < minPriceMinor
    ) {
      return false;
    }
    if (
      maxPriceMinor !== null &&
      Number.isFinite(maxPriceMinor) &&
      unit.price_minor > maxPriceMinor
    ) {
      return false;
    }
    if (!q) return true;
    return (
      unit.code.toLowerCase().includes(q) ||
      (unit.building?.toLowerCase().includes(q) ?? false) ||
      (unit.floor?.toLowerCase().includes(q) ?? false)
    );
  });
}

export function countUnitsByStatus(units: Unit[]): Record<UnitStatus, number> {
  const counts: Record<UnitStatus, number> = {
    available: 0,
    reserved: 0,
    contracted: 0,
    sold: 0,
  };
  for (const unit of units) {
    const status = unit.status as UnitStatus;
    if (status in counts) counts[status] += 1;
  }
  return counts;
}
