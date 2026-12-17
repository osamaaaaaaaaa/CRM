import { describe, expect, it } from 'vitest';
import { canManageTenant, canWriteBusiness, isViewer } from './permissions';

describe('member permissions in the UI', () => {
  it('lets every role but the viewer write a business record', () => {
    expect(canWriteBusiness('owner')).toBe(true);
    expect(canWriteBusiness('admin')).toBe(true);
    expect(canWriteBusiness('sales')).toBe(true);
    expect(canWriteBusiness('support')).toBe(true);
    expect(canWriteBusiness('viewer')).toBe(false);
    expect(canWriteBusiness(null)).toBe(false);
  });

  it('keeps company settings for the owner and the admin', () => {
    expect(canManageTenant('owner')).toBe(true);
    expect(canManageTenant('admin')).toBe(true);
    expect(canManageTenant('sales')).toBe(false);
    expect(canManageTenant('support')).toBe(false);
    expect(canManageTenant('viewer')).toBe(false);
  });

  it('recognises the read-only member', () => {
    expect(isViewer('viewer')).toBe(true);
    expect(isViewer('sales')).toBe(false);
  });
});
