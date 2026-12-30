import { describe, expect, it } from 'vitest';
import { INTEGRATIONS, configDefaults, integrationDef, missingRequiredFields } from './catalog';

describe('integration catalog', () => {
  it('asks every provider for at least one setting and one key', () => {
    for (const def of INTEGRATIONS) {
      expect(def.config.some((field) => field.required)).toBe(true);
      expect(def.secrets.some((field) => field.required)).toBe(true);
    }
  });

  it('marks every secret field as a secret and no config field as one', () => {
    for (const def of INTEGRATIONS) {
      for (const field of def.secrets) expect(field.secret).toBe(true);
      for (const field of def.config) expect(field.secret).toBeUndefined();
    }
  });

  it('names each provider once', () => {
    const ids = INTEGRATIONS.map((def) => def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reports a blank required setting', () => {
    const def = integrationDef('paymob');
    const missing = missingRequiredFields(
      def,
      { integration_id: '123', iframe_id: '' },
      { api_key: 'k', hmac_secret: 'h' },
      {}
    );
    expect(missing.map((field) => field.key)).toEqual(['iframe_id']);
  });

  it('accepts an empty key field when a key is already saved', () => {
    const def = integrationDef('whatsapp');
    const missing = missingRequiredFields(
      def,
      { phone_number_id: '111' },
      { token: '', app_secret: '' },
      { token: '…a1b2', app_secret: '…c3d4' }
    );
    expect(missing).toEqual([]);
  });

  it('still requires a key that was never saved', () => {
    const def = integrationDef('whatsapp');
    const missing = missingRequiredFields(def, { phone_number_id: '111' }, {}, {});
    expect(missing.map((field) => field.key)).toEqual(['token', 'app_secret']);
  });

  it('opens a form on the stored value, then the default', () => {
    const def = integrationDef('fawry');
    expect(configDefaults(def, {}).payment_method).toBe('PayAtFawry');
    expect(configDefaults(def, { payment_method: 'CARD' }).payment_method).toBe('CARD');
  });

  it('gives a webhook path only to the providers that call back', () => {
    const withWebhook = INTEGRATIONS.filter((def) => def.webhook !== null).map(
      (def) => def.webhook
    );
    expect(withWebhook).toEqual(['whatsapp', 'paymob', 'fawry']);
  });
});
