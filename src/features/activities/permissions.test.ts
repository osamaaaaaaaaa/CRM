import { describe, expect, it } from 'vitest';
import { canWriteFollowUp } from './permissions';

describe('canWriteFollowUp', () => {
  it('lets the four writing roles add a note', () => {
    for (const role of ['owner', 'admin', 'sales', 'support']) {
      expect(canWriteFollowUp(role)).toBe(true);
    }
  });

  it('keeps the composer away from a viewer', () => {
    expect(canWriteFollowUp('viewer')).toBe(false);
  });

  it('is false with no role at all, which is what a stale session looks like', () => {
    expect(canWriteFollowUp(null)).toBe(false);
    expect(canWriteFollowUp(undefined)).toBe(false);
    expect(canWriteFollowUp('')).toBe(false);
  });
});
