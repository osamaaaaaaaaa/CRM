import { describe, expect, it } from 'vitest';
import {
  BUSINESS_TYPES,
  MODULE_KEYS,
  REAL_ESTATE_MODULES,
  SALES_MODULES,
  isBusinessType,
  isModuleEnabled,
  moduleGroup,
  presetModules,
  sortModules,
  withModuleToggled,
} from './types';

describe('module catalog', () => {
  it('holds fifteen unique keys, the ten sales modules and the five real-estate ones', () => {
    expect(MODULE_KEYS).toHaveLength(15);
    expect(new Set(MODULE_KEYS).size).toBe(15);
    expect(SALES_MODULES).toHaveLength(10);
    expect(REAL_ESTATE_MODULES).toHaveLength(5);
    expect([...SALES_MODULES, ...REAL_ESTATE_MODULES]).toEqual([...MODULE_KEYS]);
  });
});

describe('presets', () => {
  it('turns every module on for a real-estate business', () => {
    expect(presetModules('real_estate')).toEqual([...MODULE_KEYS]);
  });

  it('leaves the real-estate group off for every other type', () => {
    for (const type of BUSINESS_TYPES) {
      if (type === 'real_estate') continue;
      const preset = presetModules(type);
      expect(preset).toEqual([...SALES_MODULES]);
      for (const module of REAL_ESTATE_MODULES) {
        expect(preset).not.toContain(module);
      }
    }
  });

  it('falls back to the sales preset for a type it does not know', () => {
    expect(presetModules(null)).toEqual([...SALES_MODULES]);
    expect(presetModules('retail')).toEqual([...SALES_MODULES]);
  });
});

describe('isBusinessType', () => {
  it('accepts the seven types and nothing else', () => {
    expect(isBusinessType('software')).toBe(true);
    expect(isBusinessType('real_estate')).toBe(true);
    expect(isBusinessType('retail')).toBe(false);
    expect(isBusinessType(null)).toBe(false);
  });
});

describe('isModuleEnabled', () => {
  it('reads the list it is given', () => {
    expect(isModuleEnabled(['units'], 'units')).toBe(true);
    expect(isModuleEnabled(['units'], 'reservations')).toBe(false);
  });

  it('treats an unknown list as everything on, so a slow load never locks the app', () => {
    expect(isModuleEnabled(null, 'units')).toBe(true);
    expect(isModuleEnabled(undefined, 'reports')).toBe(true);
  });

  it('treats an empty list as everything off', () => {
    expect(isModuleEnabled([], 'reports')).toBe(false);
  });
});

describe('withModuleToggled', () => {
  it('adds a module the preset left out, in catalog order', () => {
    expect(withModuleToggled(['reports', 'deals'], 'units')).toEqual(['reports', 'deals', 'units']);
  });

  it('removes a module that was on', () => {
    expect(withModuleToggled(['reports', 'deals'], 'deals')).toEqual(['reports']);
  });

  it('drops a key the catalog does not know instead of storing it', () => {
    expect(withModuleToggled(['reports', 'billing'], 'leads')).toEqual(['reports', 'leads']);
  });

  it('round-trips: toggling twice leaves the list as it was', () => {
    const start = ['reports', 'leads', 'projects'];
    const there = withModuleToggled(start, 'units');
    expect(withModuleToggled(there, 'units')).toEqual(start);
  });
});

describe('sortModules', () => {
  it('orders by the catalog and drops unknown keys', () => {
    expect(sortModules(['units', 'reports', 'billing'])).toEqual(['reports', 'units']);
  });
});

describe('moduleGroup', () => {
  it('puts the five real-estate modules in their own group', () => {
    expect(moduleGroup('units')).toBe('realEstate');
    expect(moduleGroup('leads')).toBe('sales');
  });
});
