import { t } from '../../i18n';
import type { ProviderId } from './types';

/**
 * What each integration needs, in the order the screen asks for it.
 *
 * `config` is the non-secret half: an id, a subdomain, an environment. `secrets` is the
 * half that is written once and never read back. The screen draws the form from this list,
 * and the edge function validates against its own copy of the same required keys, so a
 * tenant cannot save a connection with a blank key by posting JSON by hand.
 */
export interface IntegrationField {
  key: string;
  label: string;
  required: boolean;
  secret?: boolean;
  ltr?: boolean;
  placeholder?: string;
  help?: string;
  kind?: 'text' | 'select';
  options?: { value: string; label: string }[];
  defaultValue?: string;
}

export interface IntegrationDef {
  id: ProviderId;
  name: string;
  vendor: string;
  summary: string;
  config: IntegrationField[];
  secrets: IntegrationField[];
  features: string[];
  needs: string;
  webhook: string | null;
}

const ENVIRONMENT_FIELD: IntegrationField = {
  key: 'environment',
  label: t.integrationsCatalog.environmentLabel,
  required: true,
  kind: 'select',
  defaultValue: 'production',
  options: [
    { value: 'production', label: t.integrationsCatalog.environmentProduction },
    { value: 'sandbox', label: t.integrationsCatalog.environmentSandbox },
  ],
};

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: 'whatsapp',
    name: t.integrationsCatalog.whatsappName,
    vendor: 'Meta — WhatsApp Business Cloud API',
    summary: t.integrationsCatalog.whatsappSummary,
    config: [
      {
        key: 'phone_number_id',
        label: 'Phone number ID',
        required: true,
        ltr: true,
        placeholder: '123456789012345',
        help: t.integrationsCatalog.whatsappPhoneHelp,
      },
      { key: 'waba_id', label: 'WABA ID', required: false, ltr: true },
      {
        key: 'api_version',
        label: t.integrationsCatalog.whatsappApiVersionLabel,
        required: false,
        ltr: true,
        defaultValue: 'v23.0',
        placeholder: 'v23.0',
      },
      {
        key: 'verify_token',
        label: 'Verify token (Webhook)',
        required: false,
        ltr: true,
        help: t.integrationsCatalog.whatsappVerifyHelp,
      },
    ],
    secrets: [
      {
        key: 'token',
        label: 'Permanent access token',
        required: true,
        secret: true,
        ltr: true,
        help: t.integrationsCatalog.whatsappTokenHelp,
      },
      {
        key: 'app_secret',
        label: 'App secret',
        required: false,
        secret: true,
        ltr: true,
        help: t.integrationsCatalog.whatsappAppSecretHelp,
      },
    ],
    features: [
      t.integrationsCatalog.whatsappFeatureOne,
      t.integrationsCatalog.whatsappFeatureTwo,
      t.integrationsCatalog.whatsappFeatureThree,
    ],
    needs: t.integrationsCatalog.whatsappNeeds,
    webhook: 'whatsapp',
  },
  {
    id: 'paymob',
    name: 'Paymob',
    vendor: 'Accept',
    summary: t.integrationsCatalog.paymobSummary,
    config: [
      { key: 'integration_id', label: 'Integration ID', required: true, ltr: true },
      {
        key: 'iframe_id',
        label: 'Iframe ID',
        required: true,
        ltr: true,
        help: t.integrationsCatalog.paymobIframeHelp,
      },
    ],
    secrets: [
      { key: 'api_key', label: 'API key', required: true, secret: true, ltr: true },
      {
        key: 'hmac_secret',
        label: 'HMAC secret',
        required: true,
        secret: true,
        ltr: true,
        help: t.integrationsCatalog.paymobHmacHelp,
      },
    ],
    features: [
      t.integrationsCatalog.paymobFeatureOne,
      t.integrationsCatalog.paymobFeatureTwo,
      t.integrationsCatalog.paymobFeatureThree,
    ],
    needs: t.integrationsCatalog.paymobNeeds,
    webhook: 'paymob',
  },
  {
    id: 'fawry',
    name: t.integrationsCatalog.fawryName,
    vendor: 'FawryPay',
    summary: t.integrationsCatalog.fawrySummary,
    config: [
      { key: 'merchant_code', label: 'Merchant code', required: true, ltr: true },
      ENVIRONMENT_FIELD,
      {
        key: 'payment_method',
        label: t.integrationsCatalog.fawryMethodLabel,
        required: true,
        kind: 'select',
        defaultValue: 'PayAtFawry',
        options: [
          { value: 'PayAtFawry', label: t.integrationsCatalog.fawryMethodReference },
          { value: 'CARD', label: t.integrationsCatalog.fawryMethodCard },
        ],
      },
    ],
    secrets: [
      {
        key: 'secure_key',
        label: 'Secure key',
        required: true,
        secret: true,
        ltr: true,
        help: t.integrationsCatalog.fawrySecureHelp,
      },
    ],
    features: [t.integrationsCatalog.fawryFeatureOne, t.integrationsCatalog.fawryFeatureTwo],
    needs: t.integrationsCatalog.fawryNeeds,
    webhook: 'fawry',
  },
  {
    id: 'eta',
    name: t.integrationsCatalog.etaName,
    vendor: t.integrationsCatalog.etaVendor,
    summary: t.integrationsCatalog.etaSummary,
    config: [
      { key: 'client_id', label: 'Client ID', required: true, ltr: true },
      {
        key: 'tax_registration_number',
        label: t.integrationsCatalog.etaTaxLabel,
        required: true,
        ltr: true,
        placeholder: '700000000',
      },
      ENVIRONMENT_FIELD,
      {
        key: 'activity_code',
        label: t.integrationsCatalog.etaActivityLabel,
        required: false,
        ltr: true,
        placeholder: '4620',
        help: t.integrationsCatalog.etaActivityHelp,
      },
    ],
    secrets: [
      { key: 'client_secret', label: 'Client secret', required: true, secret: true, ltr: true },
    ],
    features: [
      t.integrationsCatalog.etaFeatureOne,
      t.integrationsCatalog.etaFeatureTwo,
      t.integrationsCatalog.etaFeatureThree,
    ],
    needs: t.integrationsCatalog.etaNeeds,
    webhook: null,
  },
  {
    id: 'daftra',
    name: t.integrationsCatalog.daftraName,
    vendor: 'Daftra',
    summary: t.integrationsCatalog.daftraSummary,
    config: [
      {
        key: 'subdomain',
        label: 'Subdomain',
        required: true,
        ltr: true,
        placeholder: 'company',
        help: t.integrationsCatalog.daftraSubdomainHelp,
      },
    ],
    secrets: [{ key: 'api_key', label: 'API key', required: true, secret: true, ltr: true }],
    features: [t.integrationsCatalog.daftraFeatureOne, t.integrationsCatalog.daftraFeatureTwo],
    needs: t.integrationsCatalog.daftraNeeds,
    webhook: null,
  },
  {
    id: 'qeed',
    name: 'Qeed',
    vendor: 'Qeed',
    summary: t.integrationsCatalog.qeedSummary,
    config: [
      {
        key: 'base_url',
        label: 'Base URL',
        required: true,
        ltr: true,
        placeholder: 'https://api.example.com',
      },
      {
        key: 'customers_path',
        label: t.integrationsCatalog.qeedCustomersPath,
        required: false,
        ltr: true,
        defaultValue: '/customers',
      },
      {
        key: 'invoices_path',
        label: t.integrationsCatalog.qeedInvoicesPath,
        required: false,
        ltr: true,
        defaultValue: '/invoices',
      },
      {
        key: 'payments_path',
        label: t.integrationsCatalog.qeedPaymentsPath,
        required: false,
        ltr: true,
        defaultValue: '/payments',
      },
    ],
    secrets: [
      {
        key: 'api_key',
        label: 'API key',
        required: true,
        secret: true,
        ltr: true,
        help: t.integrationsCatalog.qeedKeyHelp,
      },
    ],
    features: [t.integrationsCatalog.qeedFeatureOne, t.integrationsCatalog.qeedFeatureTwo],
    needs: t.integrationsCatalog.qeedNeeds,
    webhook: null,
  },
];

export function integrationDef(id: ProviderId): IntegrationDef {
  const found = INTEGRATIONS.find((item) => item.id === id);
  if (!found) throw new Error(`unknown provider: ${id}`);
  return found;
}

/** The fields a save must fill before the screen posts anything. */
export function missingRequiredFields(
  def: IntegrationDef,
  config: Record<string, string>,
  secrets: Record<string, string>,
  savedSecrets: Record<string, string>
): IntegrationField[] {
  const missing: IntegrationField[] = [];
  for (const field of def.config) {
    if (!field.required) continue;
    if ((config[field.key] ?? '').trim() === '') missing.push(field);
  }
  for (const field of def.secrets) {
    if (!field.required) continue;
    const typed = (secrets[field.key] ?? '').trim();
    const alreadySaved = Boolean(savedSecrets[field.key]);
    if (typed === '' && !alreadySaved) missing.push(field);
  }
  return missing;
}

/** The defaults a form opens with, so an unset select is not blank. */
export function configDefaults(
  def: IntegrationDef,
  saved: Record<string, string>
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of def.config) {
    values[field.key] = saved[field.key] ?? field.defaultValue ?? '';
  }
  return values;
}
