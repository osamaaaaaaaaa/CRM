import { describe, expect, it } from 'vitest';
import {
  allowedStatusMoves,
  canConvert,
  displayStatus,
  isConverted,
  isEditable,
  isExpired,
} from './status';

const TODAY = '2026-12-15';

function quotation(
  overrides: Partial<{ status: string; valid_until: string | null; invoice_id: string | null }>
) {
  return {
    status: 'draft',
    valid_until: null,
    invoice_id: null,
    ...overrides,
  };
}

describe('quotation status', () => {
  it('treats a draft as a draft, expired or not', () => {
    expect(displayStatus(quotation({ status: 'draft', valid_until: '2026-01-01' }), TODAY)).toBe(
      'draft'
    );
    expect(isExpired(quotation({ status: 'draft', valid_until: '2026-01-01' }), TODAY)).toBe(false);
  });

  it('derives expired from a sent quotation whose validity date has passed', () => {
    expect(displayStatus(quotation({ status: 'sent', valid_until: '2026-12-14' }), TODAY)).toBe(
      'expired'
    );
    expect(isExpired(quotation({ status: 'sent', valid_until: '2026-12-14' }), TODAY)).toBe(true);
  });

  it('keeps a sent quotation valid on its last day and with no validity date', () => {
    expect(displayStatus(quotation({ status: 'sent', valid_until: TODAY }), TODAY)).toBe('sent');
    expect(displayStatus(quotation({ status: 'sent', valid_until: null }), TODAY)).toBe('sent');
  });

  it('never expires an accepted or rejected quotation', () => {
    expect(displayStatus(quotation({ status: 'accepted', valid_until: '2026-01-01' }), TODAY)).toBe(
      'accepted'
    );
    expect(displayStatus(quotation({ status: 'rejected', valid_until: '2026-01-01' }), TODAY)).toBe(
      'rejected'
    );
  });

  it('allows editing only while the quotation is a draft and not converted', () => {
    expect(isEditable(quotation({ status: 'draft' }))).toBe(true);
    expect(isEditable(quotation({ status: 'sent' }))).toBe(false);
    expect(isEditable(quotation({ status: 'draft', invoice_id: 'inv-1' }))).toBe(false);
  });

  it('converts only an accepted quotation that has no invoice yet', () => {
    expect(canConvert(quotation({ status: 'accepted' }))).toBe(true);
    expect(canConvert(quotation({ status: 'accepted', invoice_id: 'inv-1' }))).toBe(false);
    expect(canConvert(quotation({ status: 'draft' }))).toBe(false);
    expect(canConvert(quotation({ status: 'rejected' }))).toBe(false);
    expect(isConverted(quotation({ invoice_id: 'inv-1' }))).toBe(true);
    expect(isConverted(quotation({}))).toBe(false);
  });

  it('offers only the moves the database accepts', () => {
    expect(allowedStatusMoves(quotation({ status: 'draft' }))).toEqual(['sent']);
    expect(allowedStatusMoves(quotation({ status: 'sent' }))).toEqual([
      'accepted',
      'rejected',
      'draft',
    ]);
    expect(allowedStatusMoves(quotation({ status: 'accepted' }))).toEqual(['rejected']);
    expect(allowedStatusMoves(quotation({ status: 'rejected' }))).toEqual(['sent']);
    expect(allowedStatusMoves(quotation({ status: 'accepted', invoice_id: 'inv-1' }))).toEqual([]);
  });
});
