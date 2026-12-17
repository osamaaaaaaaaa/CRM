import { describe, expect, it } from 'vitest';
import { emailLocalPart, nameIndex, personName } from './names';

describe('emailLocalPart', () => {
  it('drops the domain and keeps the handle', () => {
    expect(emailLocalPart('rep@example.com')).toBe('rep');
    expect(emailLocalPart('  rep.sales@example.com  ')).toBe('rep.sales');
  });

  it('keeps a value that is already a handle', () => {
    expect(emailLocalPart('rep')).toBe('rep');
  });

  it('returns nothing for an empty address', () => {
    expect(emailLocalPart(null)).toBe('');
    expect(emailLocalPart('   ')).toBe('');
    expect(emailLocalPart('@example.com')).toBe('@example.com');
  });
});

describe('personName', () => {
  it('takes the name set on the membership first', () => {
    expect(
      personName({ display_name: 'أسامة أحمد', full_name: 'Osama Ahmed', email: 'o@x.com' })
    ).toBe('أسامة أحمد');
  });

  it('falls to the account full name when the membership has none', () => {
    expect(personName({ display_name: null, full_name: 'Osama Ahmed', email: 'o@x.com' })).toBe(
      'Osama Ahmed'
    );
    expect(personName({ display_name: '   ', full_name: '  Osama  ', email: 'o@x.com' })).toBe(
      'Osama'
    );
  });

  it('falls to the handle and never prints the address', () => {
    const name = personName({
      display_name: null,
      full_name: null,
      email: 'rep2.crmtest@example.com',
    });
    expect(name).toBe('rep2.crmtest');
    expect(name).not.toContain('@');
  });

  it('uses the caller fallback when there is nothing to name the person with', () => {
    expect(personName({ display_name: null, email: '' }, 'عضو مش في الفريق')).toBe(
      'عضو مش في الفريق'
    );
    expect(personName(null, 'عضو مش في الفريق')).toBe('عضو مش في الفريق');
  });
});

describe('nameIndex', () => {
  it('maps every member id to a name with no address in it', () => {
    const index = nameIndex([
      { user_id: 'u1', display_name: 'سارة', email: 'sara@example.com' },
      { user_id: 'u2', display_name: null, email: 'ahmed@example.com' },
    ]);
    expect(index.get('u1')).toBe('سارة');
    expect(index.get('u2')).toBe('ahmed');
  });

  it('leaves out a member there is nothing to name', () => {
    const index = nameIndex([{ user_id: 'u3', display_name: null, email: null }]);
    expect(index.has('u3')).toBe(false);
  });
});
