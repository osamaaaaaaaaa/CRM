import { describe, expect, it } from 'vitest';
import { displayStatus, isEditable, isOverdue, todayInCairo } from './status';

const sent = { status: 'sent', due_date: '2026-12-20' };
const paid = { status: 'paid', due_date: '2026-12-01' };
const draft = { status: 'draft', due_date: '2026-12-01' };

describe('todayInCairo', () => {
  it('formats a date as yyyy-mm-dd on Cairo wall clock', () => {
    expect(todayInCairo(new Date('2026-12-15T22:30:00Z'))).toBe('2026-12-16');
    expect(todayInCairo(new Date('2026-12-15T09:00:00Z'))).toBe('2026-12-15');
  });
});

describe('isOverdue', () => {
  it('is true only for a sent invoice whose due date has passed', () => {
    expect(isOverdue(sent, '2026-12-21')).toBe(true);
    expect(isOverdue(sent, '2026-12-20')).toBe(false);
    expect(isOverdue(sent, '2026-12-19')).toBe(false);
  });

  it('is false for a draft or a paid invoice, whenever it is due', () => {
    expect(isOverdue(draft, '2027-01-01')).toBe(false);
    expect(isOverdue(paid, '2027-01-01')).toBe(false);
  });

  it('is false when there is no due date', () => {
    expect(isOverdue({ status: 'sent', due_date: null }, '2027-01-01')).toBe(false);
  });
});

describe('displayStatus', () => {
  it('shows overdue for a late sent invoice and the stored status otherwise', () => {
    expect(displayStatus(sent, '2026-12-25')).toBe('overdue');
    expect(displayStatus(sent, '2026-12-01')).toBe('sent');
    expect(displayStatus(paid, '2027-01-01')).toBe('paid');
    expect(displayStatus(draft, '2027-01-01')).toBe('draft');
  });
});

describe('isEditable', () => {
  it('only a draft can be edited', () => {
    expect(isEditable({ status: 'draft' })).toBe(true);
    expect(isEditable({ status: 'sent' })).toBe(false);
    expect(isEditable({ status: 'paid' })).toBe(false);
  });
});
