import { describe, expect, it } from 'vitest';
import { buildEtaDocument, etaReadiness } from './eta';
import type { Invoice, InvoiceLine } from './types';

const invoice: Invoice = {
  id: 'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d1d1',
  tenant_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  number: 'INV-2026-0007',
  serial_year: 2026,
  serial_no: 7,
  status: 'sent',
  issue_date: '2026-12-15',
  due_date: '2026-12-30',
  company_id: null,
  contact_id: null,
  deal_id: null,
  currency: 'EGP',
  seller_name: 'شركة رَوافد',
  seller_tax_number: '123-456-789',
  seller_address: 'القاهرة',
  buyer_name: 'شركة النور',
  buyer_tax_number: '987-654-321',
  buyer_address: 'الجيزة',
  subtotal_minor: 183500,
  discount_minor: 10000,
  vat_rate_bp: 1400,
  quotation_id: null,
  void_reason: null,
  voided_at: null,
  voided_by: null,
  vat_minor: 24300,
  total_minor: 197800,
  paid_at: null,
  notes: 'دفعة مقدمة',
  eta_uuid: null,
  eta_status: 'not_sent',
  eta_submitted_at: null,
  owner_id: null,
  created_by: '11111111-1111-1111-1111-111111111111',
  created_at: '2026-12-15T10:00:00Z',
  updated_at: '2026-12-15T10:00:00Z',
};

function line(overrides: Partial<InvoiceLine> = {}): InvoiceLine {
  return {
    id: 'e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1',
    tenant_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    invoice_id: invoice.id,
    position: 10,
    description: 'خدمة تركيب',
    item_code: 'EG-100',
    stock_item_id: null,
    quantity_milli: 1500,
    unit_price_minor: 100100,
    line_total_minor: 150150,
    created_by: '11111111-1111-1111-1111-111111111111',
    created_at: '2026-12-15T10:00:00Z',
    updated_at: '2026-12-15T10:00:00Z',
    ...overrides,
  };
}

describe('etaReadiness', () => {
  it('is ready when both tax numbers and every item code are there', () => {
    expect(etaReadiness(invoice, [line()])).toEqual({ ready: true, missing: [] });
  });

  it('names the missing buyer tax number', () => {
    const readiness = etaReadiness({ ...invoice, buyer_tax_number: null }, [line()]);
    expect(readiness.ready).toBe(false);
    expect(readiness.missing).toContain('buyer_tax_number');
  });

  it('names the missing seller tax number and an empty line list', () => {
    const readiness = etaReadiness({ ...invoice, seller_tax_number: '  ' }, []);
    expect(readiness.missing).toContain('seller_tax_number');
    expect(readiness.missing).toContain('lines');
  });

  it('names an item code that is still empty', () => {
    const readiness = etaReadiness(invoice, [line(), line({ item_code: null })]);
    expect(readiness.missing).toEqual(['line_item_code']);
  });
});

describe('buildEtaDocument', () => {
  it('carries the totals as exact decimal strings', () => {
    const document = buildEtaDocument(invoice, [line()]);

    expect(document.internalId).toBe('INV-2026-0007');
    expect(document.totalSalesAmount).toBe('1835.00');
    expect(document.totalDiscountAmount).toBe('100.00');
    expect(document.netAmount).toBe('1735.00');
    expect(document.totalAmount).toBe('1978.00');
    expect(document.taxTotals).toEqual([{ taxType: 'T1', amount: '243.00' }]);
  });

  it('orders the lines and writes the quantity as a decimal', () => {
    const document = buildEtaDocument(invoice, [
      line({ position: 20, description: 'بند تاني', quantity_milli: 1000 }),
      line({ position: 10 }),
    ]);

    expect(document.invoiceLines.map((l) => l.description)).toEqual(['خدمة تركيب', 'بند تاني']);
    expect(document.invoiceLines[0]).toEqual({
      description: 'خدمة تركيب',
      itemCode: 'EG-100',
      quantity: '1.5',
      unitPrice: '1001.00',
      lineTotal: '1501.50',
    });
  });

  it('keeps the seller and buyer blocks it was given', () => {
    const document = buildEtaDocument(invoice, [line()]);

    expect(document.issuer.name).toBe('شركة رَوافد');
    expect(document.receiver.taxRegistrationNumber).toBe('987-654-321');
    expect(document.currency).toBe('EGP');
  });
});
