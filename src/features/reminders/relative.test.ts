import { describe, expect, it } from 'vitest';
import { relativeDueLabel } from './relative';

const NOW = new Date('2026-12-15T15:00:00.000Z');

describe('relativeDueLabel', () => {
  it('names minutes in the past', () => {
    expect(relativeDueLabel('2026-12-15T14:55:00.000Z', NOW)).toContain('5');
    expect(relativeDueLabel('2026-12-15T14:55:00.000Z', NOW)).toContain('قبل');
  });

  it('switches to hours once the gap passes an hour', () => {
    const label = relativeDueLabel('2026-12-15T17:00:00.000Z', NOW);
    expect(label).toContain('خلال');
    expect(label).toContain('ساعتين');
  });

  it('switches to days after a day', () => {
    const label = relativeDueLabel('2026-12-18T15:00:00.000Z', NOW);
    expect(label).toContain('3');
  });

  it('returns an empty label when there is no due time', () => {
    expect(relativeDueLabel(null, NOW)).toBe('');
    expect(relativeDueLabel('nonsense', NOW)).toBe('');
  });
});
