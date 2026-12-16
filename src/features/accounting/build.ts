/**
 * The accounting export, built from the rows the CRM already holds.
 *
 * Nothing here invents a ledger and nothing here re-derives money the database already
 * computed: the file prints `discount_minor`, `vat_minor`, `total_minor` and the line
 * totals exactly as stored, converts piastres to pounds once, and then proves the printed
 * file reconciles to those rows before the screen offers it for download. A failed check
 * blocks the download instead of shipping a plausible wrong total.
 */
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { cairoDateKey } from '../reminders/schedule';
import type {
  AccountingInvoice,
  AccountingInvoiceLine,
  ExportData,
  ExportRange,
  ExportSection,
} from './types';

export type CellValue = string | number;
export type CellFormat = 'text' | 'money' | 'quantity';

export interface ExportTable {
  section: ExportSection;
  sheetName: string;
  /** Arabic file name without the extension, already filled with the range. */
  fileNameBase: string;
  headers: string[];
  formats: CellFormat[];
  rows: CellValue[][];
}

export type ReconciliationKey = keyof typeof ar.accounting.checks;

export interface ReconciliationCheck {
  key: ReconciliationKey;
  ok: boolean;
  /** Piastres, from the database rows. */
  expectedMinor: number;
  /** Piastres, parsed back out of the cells the file will print. */
  printedMinor: number;
}

export interface ExportSummary {
  fromKey: string;
  toKey: string;
  invoiceCount: number;
  lineCount: number;
  invoicesWithoutLines: number;
  draftCount: number;
  invoiceTotalMinor: number;
  vatTotalMinor: number;
  discountTotalMinor: number;
  paidInFileMinor: number;
  receiptCount: number;
  receiptTotalMinor: number;
  customerCount: number;
}

export interface ExportBuild {
  tables: Record<ExportSection, ExportTable>;
  summary: ExportSummary;
  checks: ReconciliationCheck[];
  failedCheck: ReconciliationCheck | null;
}

/** Piastres as pounds: the one conversion the file needs, and the only one it gets. */
export function poundsFromMinor(minor: number): number {
  return Number((minor / 100).toFixed(2));
}

/** Quantity is stored in thousandths; the file shows up to three decimals. */
export function quantityFromMilli(milli: number): number {
  return Number((milli / 1000).toFixed(3));
}

/** Reads a cell back as piastres, so a check proves what the file prints, not the source. */
export function printedMinor(value: CellValue | undefined): number {
  if (typeof value === 'number') return Math.round(value * 100);
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.round(parsed * 100);
  }
  return 0;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function linesByInvoice(lines: AccountingInvoiceLine[]): Map<string, AccountingInvoiceLine[]> {
  const map = new Map<string, AccountingInvoiceLine[]>();
  for (const line of lines) {
    const bucket = map.get(line.invoice_id);
    if (bucket) {
      bucket.push(line);
    } else {
      map.set(line.invoice_id, [line]);
    }
  }
  for (const bucket of map.values()) {
    bucket.sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  }
  return map;
}

function sortInvoices(invoices: AccountingInvoice[]): AccountingInvoice[] {
  return [...invoices].sort((a, b) => {
    if (a.issue_date !== b.issue_date) return a.issue_date < b.issue_date ? -1 : 1;
    return a.serial_no - b.serial_no;
  });
}

/** A paid invoice has no amount column of its own: the whole invoice was collected. */
function paidMinor(invoice: AccountingInvoice): number {
  return invoice.status === 'paid' ? invoice.total_minor : 0;
}

function collectedAtMs(invoice: AccountingInvoice): number | null {
  if (invoice.status !== 'paid' || !invoice.paid_at) return null;
  const ms = Date.parse(invoice.paid_at);
  return Number.isNaN(ms) ? null : ms;
}

/** The invoices whose money arrived inside the range, in the order it arrived. */
export function collectedInRange(
  invoices: AccountingInvoice[],
  range: ExportRange
): AccountingInvoice[] {
  const from = Date.parse(range.fromIso);
  const to = Date.parse(range.toIso);
  return invoices
    .filter((invoice) => {
      const ms = collectedAtMs(invoice);
      return ms !== null && ms >= from && ms < to;
    })
    .sort((a, b) => (collectedAtMs(a) ?? 0) - (collectedAtMs(b) ?? 0));
}

interface InvoiceTableResult {
  table: ExportTable;
  /** The line rows only, without the blank row and the total row. */
  dataRows: CellValue[][];
  /** One entry per invoice, holding the row the invoice's header amounts sit on. */
  perInvoice: { invoice: AccountingInvoice; row: CellValue[] }[];
}

function buildInvoiceTable(
  invoices: AccountingInvoice[],
  lines: Map<string, AccountingInvoiceLine[]>,
  range: ExportRange
): InvoiceTableResult {
  const headers = [
    ar.accounting.headers.invoiceNumber,
    ar.accounting.headers.date,
    ar.accounting.headers.customer,
    ar.accounting.headers.taxNumber,
    ar.accounting.headers.lineDescription,
    ar.accounting.headers.quantity,
    ar.accounting.headers.unitPrice,
    ar.accounting.headers.discount,
    ar.accounting.headers.vat,
    ar.accounting.headers.total,
    ar.accounting.headers.paid,
    ar.accounting.headers.currency,
  ];
  const formats: CellFormat[] = [
    'text',
    'text',
    'text',
    'text',
    'text',
    'quantity',
    'money',
    'money',
    'money',
    'money',
    'money',
    'text',
  ];

  const dataRows: CellValue[][] = [];
  const perInvoice: { invoice: AccountingInvoice; row: CellValue[] }[] = [];

  for (const invoice of invoices) {
    const invoiceLines = lines.get(invoice.id) ?? [];

    // Daftra and Qeyd both fold rows sharing an invoice number into one invoice and want
    // the invoice's own data repeated on every row, so the header is written per line.
    const header: CellValue[] = [
      invoice.number,
      invoice.issue_date,
      invoice.buyer_name,
      invoice.buyer_tax_number ?? '',
      '',
      '',
      '',
      poundsFromMinor(invoice.discount_minor),
      poundsFromMinor(invoice.vat_minor),
      poundsFromMinor(invoice.total_minor),
      poundsFromMinor(paidMinor(invoice)),
      invoice.currency,
    ];

    if (invoiceLines.length === 0) {
      // An invoice with no lines still exists and must not vanish from the file, or the
      // total row would stop matching the invoices the screen counted.
      const row: CellValue[] = [...header];
      dataRows.push(row);
      perInvoice.push({ invoice, row });
      continue;
    }

    invoiceLines.forEach((line, index) => {
      const row: CellValue[] = [...header];
      row[4] = line.description;
      row[5] = quantityFromMilli(line.quantity_milli);
      row[6] = poundsFromMinor(line.unit_price_minor);
      dataRows.push(row);
      if (index === 0) perInvoice.push({ invoice, row });
    });
  }

  const totalRow: CellValue[] = new Array<CellValue>(headers.length).fill('');
  totalRow[4] = ar.accounting.totalRow;
  totalRow[7] = poundsFromMinor(sum(invoices.map((invoice) => invoice.discount_minor)));
  totalRow[8] = poundsFromMinor(sum(invoices.map((invoice) => invoice.vat_minor)));
  totalRow[9] = poundsFromMinor(sum(invoices.map((invoice) => invoice.total_minor)));
  totalRow[10] = poundsFromMinor(sum(invoices.map(paidMinor)));

  return {
    table: {
      section: 'invoices',
      sheetName: ar.accounting.sheetNames.invoices,
      fileNameBase: fillTemplate(ar.accounting.fileNames.invoices, {
        from: range.fromKey,
        to: range.toKey,
      }),
      headers,
      formats,
      rows: [...dataRows, new Array<CellValue>(headers.length).fill(''), totalRow],
    },
    dataRows,
    perInvoice,
  };
}

interface ReceiptTableResult {
  table: ExportTable;
  dataRows: CellValue[][];
}

function buildReceiptTable(collected: AccountingInvoice[], range: ExportRange): ReceiptTableResult {
  const headers = [
    ar.accounting.headers.receiptNumber,
    ar.accounting.headers.date,
    ar.accounting.headers.customer,
    ar.accounting.headers.taxNumber,
    ar.accounting.headers.invoiceRef,
    ar.accounting.headers.description,
    ar.accounting.headers.amount,
    ar.accounting.headers.currency,
  ];
  const formats: CellFormat[] = ['text', 'text', 'text', 'text', 'text', 'text', 'money', 'text'];

  const dataRows: CellValue[][] = collected.map((invoice) => [
    fillTemplate(ar.accounting.receiptNumber, { number: invoice.number }),
    invoice.paid_at ? cairoDateKey(new Date(invoice.paid_at)) : '',
    invoice.buyer_name,
    invoice.buyer_tax_number ?? '',
    invoice.number,
    fillTemplate(ar.accounting.receiptNote, { number: invoice.number }),
    poundsFromMinor(invoice.total_minor),
    invoice.currency,
  ]);

  const totalRow: CellValue[] = new Array<CellValue>(headers.length).fill('');
  totalRow[5] = ar.accounting.totalRow;
  totalRow[6] = poundsFromMinor(sum(collected.map((invoice) => invoice.total_minor)));

  return {
    table: {
      section: 'collections',
      sheetName: ar.accounting.sheetNames.collections,
      fileNameBase: fillTemplate(ar.accounting.fileNames.collections, {
        from: range.fromKey,
        to: range.toKey,
      }),
      headers,
      formats,
      rows: [...dataRows, new Array<CellValue>(headers.length).fill(''), totalRow],
    },
    dataRows,
  };
}

interface CustomerAggregate {
  name: string;
  taxNumber: string;
  invoiceCount: number;
  totalMinor: number;
  paidMinor: number;
  currency: string;
}

function aggregateCustomers(invoices: AccountingInvoice[]): CustomerAggregate[] {
  const byCustomer = new Map<string, CustomerAggregate>();
  for (const invoice of invoices) {
    const taxNumber = invoice.buyer_tax_number ?? '';
    const key = `${invoice.buyer_name}\u0000${taxNumber}`;
    const current = byCustomer.get(key);
    if (current) {
      current.invoiceCount += 1;
      current.totalMinor += invoice.total_minor;
      current.paidMinor += paidMinor(invoice);
    } else {
      byCustomer.set(key, {
        name: invoice.buyer_name,
        taxNumber,
        invoiceCount: 1,
        totalMinor: invoice.total_minor,
        paidMinor: paidMinor(invoice),
        currency: invoice.currency,
      });
    }
  }
  return [...byCustomer.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function buildCustomerTable(customers: CustomerAggregate[], range: ExportRange): ExportTable {
  const headers = [
    ar.accounting.headers.customerName,
    ar.accounting.headers.taxNumber,
    ar.accounting.headers.invoicesCount,
    ar.accounting.headers.invoicesTotal,
    ar.accounting.headers.paidTotal,
    ar.accounting.headers.outstanding,
    ar.accounting.headers.currency,
  ];
  const formats: CellFormat[] = ['text', 'text', 'quantity', 'money', 'money', 'money', 'text'];

  const rows: CellValue[][] = customers.map((customer) => [
    customer.name,
    customer.taxNumber,
    customer.invoiceCount,
    poundsFromMinor(customer.totalMinor),
    poundsFromMinor(customer.paidMinor),
    poundsFromMinor(customer.totalMinor - customer.paidMinor),
    customer.currency,
  ]);

  const totalRow: CellValue[] = new Array<CellValue>(headers.length).fill('');
  totalRow[2] = sum(customers.map((customer) => customer.invoiceCount));
  totalRow[3] = poundsFromMinor(sum(customers.map((customer) => customer.totalMinor)));
  totalRow[4] = poundsFromMinor(sum(customers.map((customer) => customer.paidMinor)));
  totalRow[5] = poundsFromMinor(
    sum(customers.map((customer) => customer.totalMinor - customer.paidMinor))
  );
  rows.push(new Array<CellValue>(headers.length).fill(''), totalRow);

  return {
    section: 'customers',
    sheetName: ar.accounting.sheetNames.customers,
    fileNameBase: fillTemplate(ar.accounting.fileNames.customers, {
      from: range.fromKey,
      to: range.toKey,
    }),
    headers,
    formats,
    rows,
  };
}

/**
 * Builds the three tables and the checks that prove them. Never throws: a broken number is
 * a failed check the screen can name, not a blank page.
 */
export function buildExport(data: ExportData, range: ExportRange): ExportBuild {
  const invoices = sortInvoices(data.invoices);
  const lines = linesByInvoice(data.lines);
  // The invoice file is "invoices issued in the period"; the receipts file is "money that
  // arrived in the period". A September invoice collected in December belongs in the second
  // file only, so the invoice table is narrowed to the issue dates inside the range.
  const issued = invoices.filter(
    (invoice) => invoice.issue_date >= range.fromKey && invoice.issue_date <= range.toKey
  );
  const collected = collectedInRange(invoices, range);

  const invoiceResult = buildInvoiceTable(issued, lines, range);
  const receiptResult = buildReceiptTable(collected, range);
  const customers = aggregateCustomers(issued);
  const customerTable = buildCustomerTable(customers, range);

  const invoiceTotal = sum(issued.map((invoice) => invoice.total_minor));
  const vatTotal = sum(issued.map((invoice) => invoice.vat_minor));
  const discountTotal = sum(issued.map((invoice) => invoice.discount_minor));
  const paidInFile = sum(issued.map(paidMinor));
  const receiptTotal = sum(collected.map((invoice) => invoice.total_minor));

  const lineMathBroken = issued.some((invoice) => {
    const invoiceLines = lines.get(invoice.id) ?? [];
    return sum(invoiceLines.map((line) => line.line_total_minor)) !== invoice.subtotal_minor;
  });
  const invoiceMathBroken = issued.some(
    (invoice) =>
      invoice.subtotal_minor - invoice.discount_minor + invoice.vat_minor !== invoice.total_minor
  );

  const printedTotal = sum(invoiceResult.perInvoice.map((entry) => printedMinor(entry.row[9])));
  const printedVat = sum(invoiceResult.perInvoice.map((entry) => printedMinor(entry.row[8])));
  const printedDiscount = sum(invoiceResult.perInvoice.map((entry) => printedMinor(entry.row[7])));
  const printedPaid = sum(invoiceResult.perInvoice.map((entry) => printedMinor(entry.row[10])));
  const printedReceipts = sum(receiptResult.dataRows.map((row) => printedMinor(row[6])));
  const printedCustomers = sum(
    customers.map((customer) => printedMinor(poundsFromMinor(customer.totalMinor)))
  );

  const checks: ReconciliationCheck[] = [
    { key: 'lineMath', ok: !lineMathBroken, expectedMinor: 0, printedMinor: 0 },
    { key: 'invoiceMath', ok: !invoiceMathBroken, expectedMinor: 0, printedMinor: 0 },
    {
      key: 'invoiceTotal',
      ok: printedTotal === invoiceTotal,
      expectedMinor: invoiceTotal,
      printedMinor: printedTotal,
    },
    {
      key: 'invoiceVat',
      ok: printedVat === vatTotal,
      expectedMinor: vatTotal,
      printedMinor: printedVat,
    },
    {
      key: 'invoiceDiscount',
      ok: printedDiscount === discountTotal,
      expectedMinor: discountTotal,
      printedMinor: printedDiscount,
    },
    {
      key: 'invoicePaid',
      ok: printedPaid === paidInFile,
      expectedMinor: paidInFile,
      printedMinor: printedPaid,
    },
    {
      key: 'receipts',
      ok: printedReceipts === receiptTotal,
      expectedMinor: receiptTotal,
      printedMinor: printedReceipts,
    },
    {
      key: 'customers',
      ok: printedCustomers === invoiceTotal,
      expectedMinor: invoiceTotal,
      printedMinor: printedCustomers,
    },
  ];

  return {
    tables: {
      invoices: invoiceResult.table,
      collections: receiptResult.table,
      customers: customerTable,
    },
    summary: {
      fromKey: range.fromKey,
      toKey: range.toKey,
      invoiceCount: issued.length,
      lineCount: sum(issued.map((invoice) => (lines.get(invoice.id) ?? []).length)),
      invoicesWithoutLines: issued.filter((invoice) => (lines.get(invoice.id) ?? []).length === 0)
        .length,
      draftCount: issued.filter((invoice) => invoice.status === 'draft').length,
      invoiceTotalMinor: invoiceTotal,
      vatTotalMinor: vatTotal,
      discountTotalMinor: discountTotal,
      paidInFileMinor: paidInFile,
      receiptCount: collected.length,
      receiptTotalMinor: receiptTotal,
      customerCount: customers.length,
    },
    checks,
    failedCheck: checks.find((check) => !check.ok) ?? null,
  };
}
