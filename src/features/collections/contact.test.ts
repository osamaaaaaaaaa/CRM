import { describe, expect, it } from 'vitest';
import type { Company } from '../companies/types';
import type { Contact } from '../contacts/types';
import { resolveInvoiceContact, whatsAppLink } from './contact';

function contact(overrides: Partial<Contact> & { id: string }): Contact {
  return {
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    owner_id: null,
    company_id: null,
    name: 'أحمد',
    job_title: null,
    phone: null,
    whatsapp: null,
    email: null,
    city: null,
    source: null,
    notes: null,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

function company(overrides: Partial<Company> & { id: string }): Company {
  return {
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    owner_id: null,
    name: 'شركة النور',
    industry: null,
    city: null,
    address: null,
    phone: null,
    website: null,
    tax_number: null,
    commercial_register: null,
    employees_count: null,
    annual_revenue_minor: null,
    currency: 'EGP',
    logo_path: null,
    notes: null,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

const invoice = {
  buyer_name: 'شركة النور للتوريدات',
  contact_id: 'contact-1',
  company_id: 'company-1',
};

describe('resolveInvoiceContact', () => {
  it('prefers the contact WhatsApp number, then the contact phone, then the company phone', () => {
    const contacts = [contact({ id: 'contact-1', whatsapp: '01098765432', phone: '01011112222' })];
    const companies = [company({ id: 'company-1', phone: '0223456789' })];
    expect(resolveInvoiceContact(invoice, contacts, companies).phone).toBe('+201098765432');

    const phoneOnly = [contact({ id: 'contact-1', phone: '01011112222' })];
    expect(resolveInvoiceContact(invoice, phoneOnly, companies).phone).toBe('+201011112222');

    const mobileOnCompany = [company({ id: 'company-1', phone: '01055556666' })];
    const noneOnContact = [contact({ id: 'contact-1' })];
    expect(resolveInvoiceContact(invoice, noneOnContact, mobileOnCompany).phone).toBe(
      '+201055556666'
    );

    // A landline is not a WhatsApp number, and the shared normaliser only accepts a mobile
    // shape, so the screen offers the copy path instead of a link nobody can answer.
    expect(resolveInvoiceContact(invoice, noneOnContact, companies).phone).toBeNull();
  });

  it('returns no number rather than guessing one', () => {
    const resolved = resolveInvoiceContact(invoice, [contact({ id: 'contact-1' })], []);
    expect(resolved.phone).toBeNull();
    expect(resolved.name).toBe('شركة النور للتوريدات');
  });
});

describe('whatsAppLink', () => {
  it('builds a wa.me click-to-chat link in the international shape for an Egyptian number', () => {
    expect(whatsAppLink('01012345678', 'hello')).toBe('https://wa.me/201012345678?text=hello');
    expect(whatsAppLink('+20 101 234 5678', 'hello')).toBe('https://wa.me/201012345678?text=hello');
    expect(whatsAppLink('00201012345678', 'hello')).toBe('https://wa.me/201012345678?text=hello');
  });

  it('encodes the Arabic message so the link survives the URL', () => {
    const link = whatsAppLink('01012345678', 'فاتورة رقم 7');
    expect(link).toBe(`https://wa.me/201012345678?text=${encodeURIComponent('فاتورة رقم 7')}`);
    expect(link).not.toContain(' ');
  });

  it('refuses to build a link with no usable number', () => {
    expect(whatsAppLink(null, 'hello')).toBeNull();
    expect(whatsAppLink('', 'hello')).toBeNull();
    expect(whatsAppLink('12345', 'hello')).toBeNull();
    expect(whatsAppLink('not a phone', 'hello')).toBeNull();
  });
});
