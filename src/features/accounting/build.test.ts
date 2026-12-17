import { describe, expect, it } from 'vitest';
import {
  buildExport,
  collectedInRange,
  poundsFromMinor,
  printedMinor,
  quantityFromMilli,
} from './build';
import type { AccountingInvoice, AccountingInvoiceLine, ExportData, ExportRange } from './types';

const RANGE: ExportRange = {
  fromKey: '2026-12-01',
  toKey: '2026-12-16',
  fromIso: '2026-11-30T22:00:00.000Z',
  toIso: '2026-12-16T22:00:00.000Z',
};

let serial = 0;

function invoice(overrides: Partial<AccountingInvoice> = {}): AccountingInvoice {
  serial += 1;
  const subtotal = overrides.subtotal_minor ?? 0;
  const discount = overrides.discount_minor ?? 0;
  const vat = overrides.vat_minor ?? 0;
  return {
    id: overrides.id ?? `inv-${serial}`,
    tenant_id: 'tenant-1',
    number: `INV-2026-${String(serial).padStart(4, '0')}`,
    serial_year: 2026,
    serial_no: serial,
    status: 'draft',
    issue_date: '2026-12-05',
    due_date: null,
    company_id: null,
    contact_id: null,
    deal_id: null,
    currency: 'EGP',
    seller_name: 'رَوافد',
    seller_tax_number: null,
    seller_address: null,
    buyer_name: 'مطاعم النيل',
    buyer_tax_number: null,
    buyer_address: null,
    subtotal_minor: subtotal,
    discount_minor: discount,
    vat_rate_bp: 1400,
    quotation_id: null,
    void_reason: null,
    voided_at: null,
    voided_by: null,
    vat_minor: vat,
    total_minor: overrides.total_minor ?? subtotal - discount + vat,
    paid_at: null,
    notes: null,
    eta_uuid: null,
    eta_status: 'not_sent',
    eta_submitted_at: null,
    owner_id: null,
    created_by: 'user-1',
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T10:00:00.000Z',
    ...overrides,
  };
}

function line(
  invoiceId: string,
  position: number,
  quantityMilli: number,
  unitPriceMinor: number,
  lineTotalMinor: number,
  description = 'بند'
): AccountingInvoiceLine {
  return {
    id: `line-${invoiceId}-${position}`,
    tenant_id: 'tenant-1',
    invoice_id: invoiceId,
    position,
    description,
    item_code: null,
    stock_item_id: null,
    quantity_milli: quantityMilli,
    unit_price_minor: unitPriceMinor,
    line_total_minor: lineTotalMinor,
    created_by: 'user-1',
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T10:00:00.000Z',
  };
}

/** Two line invoices, one of them with a discount, plus one invoice with no lines at all. */
function sampleData(): ExportData {
  const twoLines = invoice({
    id: 'inv-two',
    number: 'INV-2026-0001',
    status: 'sent',
    subtotal_minor: 10_040_050,
    discount_minor: 100_000,
    vat_minor: 1_391_607,
    total_minor: 11_331_657,
    buyer_tax_number: '512-345-678',
    buyer_name: 'شركة النور للتوريدات',
  });
  const oneLine = invoice({
    id: 'inv-one',
    number: 'INV-2026-0002',
    status: 'paid',
    issue_date: '2026-12-10',
    paid_at: '2026-12-14T09:30:00.000Z',
    subtotal_minor: 12_000_000,
    vat_minor: 1_680_000,
    total_minor: 13_680_000,
    buyer_name: 'مخبز السنابل',
  });
  const empty = invoice({
    id: 'inv-empty',
    number: 'INV-2026-0003',
    status: 'draft',
    issue_date: '2026-12-12',
    subtotal_minor: 0,
    vat_minor: 0,
    total_minor: 0,
    buyer_name: 'مطاعم النيل',
  });

  return {
    invoices: [oneLine, empty, twoLines],
    lines: [
      line('inv-two', 10, 3000, 1_250_000, 3_750_000, 'توريد وتركيب ٣ وحدات تكييف'),
      line('inv-two', 20, 1000, 240_050, 240_050, 'صيانة دورية لمدة سنة'),
      line('inv-two', 30, 4000, 1_512_500, 6_050_000, 'تمديد مواسير نحاس'),
      line('inv-one', 10, 1000, 12_000_000, 12_000_000, 'توريد فرن دوار 80 سم'),
    ],
  };
}

describe('money and quantity printing', () => {
  it('prints piastres as pounds with two decimals', () => {
    expect(poundsFromMinor(4_434_657)).toBe(44_346.57);
    expect(poundsFromMinor(240_050)).toBe(2_400.5);
    expect(poundsFromMinor(0)).toBe(0);
  });

  it('reads a printed cell back to the exact piastre', () => {
    expect(printedMinor(44_346.57)).toBe(4_434_657);
    expect(printedMinor(2_400.5)).toBe(240_050);
    expect(printedMinor('44,346.57')).toBe(0);
    expect(printedMinor('')).toBe(0);
    expect(printedMinor(undefined)).toBe(0);
  });

  it('keeps a fractional quantity in thousandths', () => {
    expect(quantityFromMilli(1500)).toBe(1.5);
    expect(quantityFromMilli(1000)).toBe(1);
    expect(quantityFromMilli(250)).toBe(0.25);
  });
});

describe('buildExport', () => {
  it('writes one row per line and repeats the invoice header on every row', () => {
    const build = buildExport(sampleData(), RANGE);
    const rows = build.tables.invoices.rows;
    const twoLineRows = rows.filter((row) => row[0] === 'INV-2026-0001');

    expect(twoLineRows).toHaveLength(3);
    for (const row of twoLineRows) {
      expect(row[1]).toBe('2026-12-05');
      expect(row[2]).toBe('شركة النور للتوريدات');
      expect(row[3]).toBe('512-345-678');
      expect(row[7]).toBe(1000);
      expect(row[8]).toBe(13_916.07);
      expect(row[9]).toBe(113_316.57);
      expect(row[11]).toBe('EGP');
    }
    expect(twoLineRows.map((row) => row[4])).toEqual([
      'توريد وتركيب ٣ وحدات تكييف',
      'صيانة دورية لمدة سنة',
      'تمديد مواسير نحاس',
    ]);
    expect(twoLineRows.map((row) => row[5])).toEqual([3, 1, 4]);
    expect(twoLineRows.map((row) => row[6])).toEqual([12_500, 2_400.5, 15_125]);
  });

  it('counts each invoice once in the total row, however many lines it has', () => {
    const build = buildExport(sampleData(), RANGE);
    const rows = build.tables.invoices.rows;
    const totalRow = rows[rows.length - 1] ?? [];

    expect(totalRow[4]).toBe('الإجمالي (كل فاتورة مرة واحدة)');
    expect(totalRow[9]).toBe(250_116.57);
    expect(totalRow[8]).toBe(30_716.07);
    expect(totalRow[7]).toBe(1000);
    expect(totalRow[10]).toBe(136_800);

    const expected = 11_331_657 + 13_680_000;
    expect(printedMinor(totalRow[9])).toBe(expected);
    expect(build.summary.invoiceTotalMinor).toBe(expected);
    expect(build.failedCheck).toBeNull();
  });

  it('keeps an invoice with no lines in the file instead of dropping its amount', () => {
    const build = buildExport(sampleData(), RANGE);
    const rows = build.tables.invoices.rows;
    const emptyRows = rows.filter((row) => row[0] === 'INV-2026-0003');

    expect(emptyRows).toHaveLength(1);
    expect(emptyRows[0]?.[4]).toBe('');
    expect(build.summary.invoicesWithoutLines).toBe(1);
    expect(build.summary.invoiceCount).toBe(3);
  });

  it('dates a receipt by the day the money came in, not the day of the invoice', () => {
    const build = buildExport(sampleData(), RANGE);
    const rows = build.tables.collections.rows;

    expect(rows[0]?.[0]).toBe('RCPT-INV-2026-0002');
    expect(rows[0]?.[1]).toBe('2026-12-14');
    expect(rows[0]?.[4]).toBe('INV-2026-0002');
    expect(rows[0]?.[6]).toBe(136_800);
    expect(build.summary.receiptCount).toBe(1);
    expect(build.summary.receiptTotalMinor).toBe(13_680_000);
  });

  it('exports a collection whose invoice was issued outside the range', () => {
    const old = invoice({
      id: 'inv-old',
      number: 'INV-2026-0029',
      status: 'paid',
      issue_date: '2026-09-01',
      paid_at: '2026-12-15T20:29:41.000Z',
      subtotal_minor: 3_000_000,
      vat_minor: 0,
      total_minor: 3_000_000,
      buyer_name: 'شركة النيل',
    });
    const data: ExportData = {
      invoices: [old],
      lines: [line('inv-old', 10, 1000, 3_000_000, 3_000_000, 'توريد أجهزة')],
    };

    const collected = collectedInRange(data.invoices, RANGE);
    expect(collected.map((entry) => entry.number)).toEqual(['INV-2026-0029']);

    const build = buildExport(data, RANGE);
    expect(build.tables.invoices.rows.filter((row) => row[0] === 'INV-2026-0029')).toHaveLength(0);
    expect(build.tables.collections.rows[0]?.[1]).toBe('2026-12-15');
    expect(build.failedCheck).toBeNull();
  });

  it('leaves a collection outside the range out of the receipts file', () => {
    const data = sampleData();
    const build = buildExport(data, {
      ...RANGE,
      fromKey: '2026-12-15',
      fromIso: '2026-12-14T22:00:00.000Z',
    });
    expect(build.summary.receiptCount).toBe(0);
    expect(build.summary.receiptTotalMinor).toBe(0);
    const totalRow = build.tables.collections.rows[build.tables.collections.rows.length - 1] ?? [];
    expect(printedMinor(totalRow[6])).toBe(0);
  });

  it('groups customers by name and tax number and sums them to the invoice total', () => {
    const build = buildExport(sampleData(), RANGE);
    const rows = build.tables.customers.rows;
    const names = rows.slice(0, -2).map((row) => row[0]);

    expect(names).toEqual(['شركة النور للتوريدات', 'مخبز السنابل', 'مطاعم النيل']);
    expect(build.summary.customerCount).toBe(3);
    const totalRow = rows[rows.length - 1] ?? [];
    expect(printedMinor(totalRow[3])).toBe(build.summary.invoiceTotalMinor);
    expect(printedMinor(totalRow[4])).toBe(build.summary.paidInFileMinor);
    expect(build.failedCheck).toBeNull();
  });

  it('fails loudly when a line total does not add up to its invoice subtotal', () => {
    const data = sampleData();
    data.lines = data.lines.map((entry) =>
      entry.invoice_id === 'inv-one' ? { ...entry, line_total_minor: 11_000_000 } : entry
    );
    const build = buildExport(data, RANGE);

    expect(build.failedCheck?.key).toBe('lineMath');
  });

  it('fails loudly when an invoice total is not subtotal minus discount plus VAT', () => {
    const data = sampleData();
    data.invoices = data.invoices.map((entry) =>
      entry.id === 'inv-one' ? { ...entry, total_minor: 13_000_000 } : entry
    );
    const build = buildExport(data, RANGE);

    expect(build.failedCheck?.key).toBe('invoiceMath');
  });

  it('runs every reconciliation check on a clean export', () => {
    const build = buildExport(sampleData(), RANGE);
    expect(build.checks.map((check) => check.key)).toEqual([
      'lineMath',
      'invoiceMath',
      'invoiceTotal',
      'invoiceVat',
      'invoiceDiscount',
      'invoicePaid',
      'receipts',
      'customers',
    ]);
    expect(build.checks.every((check) => check.ok)).toBe(true);
  });

  it('keeps the invoice table importable: 12 columns, Arabic headers, one total row', () => {
    const build = buildExport(sampleData(), RANGE);
    const table = build.tables.invoices;

    expect(table.headers).toEqual([
      'رقم الفاتورة',
      'التاريخ',
      'اسم العميل',
      'الرقم الضريبي',
      'وصف البند',
      'الكمية',
      'سعر الوحدة',
      'الخصم',
      'ضريبة القيمة المضافة',
      'الإجمالي',
      'المبلغ المدفوع',
      'العملة',
    ]);
    expect(table.formats).toHaveLength(table.headers.length);
    for (const row of table.rows) {
      expect(row).toHaveLength(table.headers.length);
    }
  });
});
