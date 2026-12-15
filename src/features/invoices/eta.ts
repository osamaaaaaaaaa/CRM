import type { Invoice, InvoiceLine } from './types';
import { minorToDecimalString, quantityMilliToDecimalString } from './totals';

/**
 * Egypt e-invoicing (ETA) readiness.
 *
 * Nothing here talks to the Tax Authority. It answers two questions the UI asks: does this
 * invoice carry every field the ETA document needs, and what does that document look like?
 * Submitting for real needs the seller's own tax registration, an ETA account and a
 * registered digital signature, which the business does not have yet.
 */

export type EtaMissingField =
  | 'seller_name'
  | 'seller_tax_number'
  | 'buyer_name'
  | 'buyer_tax_number'
  | 'lines'
  | 'line_item_code';

export interface EtaReadiness {
  ready: boolean;
  missing: EtaMissingField[];
}

export interface EtaDocumentLine {
  description: string;
  itemCode: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
}

export interface EtaDocument {
  documentType: 'I';
  documentTypeVersion: '1.0';
  dateTimeIssued: string;
  internalId: string;
  issuer: {
    name: string;
    taxRegistrationNumber: string;
    address: string | null;
  };
  receiver: {
    name: string;
    taxRegistrationNumber: string;
    address: string | null;
  };
  currency: 'EGP';
  totalSalesAmount: string;
  totalDiscountAmount: string;
  netAmount: string;
  totalAmount: string;
  taxTotals: { taxType: 'T1'; amount: string }[];
  invoiceLines: EtaDocumentLine[];
  notes: string | null;
}

function isBlank(value: string | null | undefined): boolean {
  return !value || value.trim().length === 0;
}

/** Which of the fields the ETA document needs are still empty on this invoice. */
export function etaReadiness(
  invoice: Pick<Invoice, 'seller_name' | 'seller_tax_number' | 'buyer_name' | 'buyer_tax_number'>,
  lines: readonly Pick<InvoiceLine, 'item_code'>[]
): EtaReadiness {
  const missing: EtaMissingField[] = [];

  if (isBlank(invoice.seller_name)) missing.push('seller_name');
  if (isBlank(invoice.seller_tax_number)) missing.push('seller_tax_number');
  if (isBlank(invoice.buyer_name)) missing.push('buyer_name');
  if (isBlank(invoice.buyer_tax_number)) missing.push('buyer_tax_number');
  if (lines.length === 0) {
    missing.push('lines');
  } else if (lines.some((line) => isBlank(line.item_code))) {
    missing.push('line_item_code');
  }

  return { ready: missing.length === 0, missing };
}

/** The ETA-shaped document for this invoice, built from the stored row and lines. */
export function buildEtaDocument(invoice: Invoice, lines: readonly InvoiceLine[]): EtaDocument {
  const ordered = [...lines].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)
  );

  return {
    documentType: 'I',
    documentTypeVersion: '1.0',
    dateTimeIssued: `${invoice.issue_date}T00:00:00Z`,
    internalId: invoice.number,
    issuer: {
      name: invoice.seller_name,
      taxRegistrationNumber: invoice.seller_tax_number ?? '',
      address: invoice.seller_address,
    },
    receiver: {
      name: invoice.buyer_name,
      taxRegistrationNumber: invoice.buyer_tax_number ?? '',
      address: invoice.buyer_address,
    },
    currency: 'EGP',
    totalSalesAmount: minorToDecimalString(invoice.subtotal_minor),
    totalDiscountAmount: minorToDecimalString(invoice.discount_minor),
    netAmount: minorToDecimalString(invoice.subtotal_minor - invoice.discount_minor),
    totalAmount: minorToDecimalString(invoice.total_minor),
    taxTotals: [{ taxType: 'T1', amount: minorToDecimalString(invoice.vat_minor) }],
    invoiceLines: ordered.map((line) => ({
      description: line.description,
      itemCode: line.item_code ?? '',
      quantity: quantityMilliToDecimalString(line.quantity_milli),
      unitPrice: minorToDecimalString(line.unit_price_minor),
      lineTotal: minorToDecimalString(line.line_total_minor),
    })),
    notes: invoice.notes,
  };
}
