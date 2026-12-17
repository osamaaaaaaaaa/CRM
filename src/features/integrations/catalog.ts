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
  label: 'البيئة',
  required: true,
  kind: 'select',
  defaultValue: 'production',
  options: [
    { value: 'production', label: 'الإنتاج' },
    { value: 'sandbox', label: 'التجربة' },
  ],
};

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: 'whatsapp',
    name: 'واتساب بزنس',
    vendor: 'Meta — WhatsApp Business Cloud API',
    summary: 'تبعت رسالة من جوه النظام على رقم العميل، والرد يرجع يتسجل على نفس السجل.',
    config: [
      {
        key: 'phone_number_id',
        label: 'Phone number ID',
        required: true,
        ltr: true,
        placeholder: '123456789012345',
        help: 'من WhatsApp Manager ← API Setup. مش رقم الموبايل نفسه.',
      },
      { key: 'waba_id', label: 'WABA ID', required: false, ltr: true },
      {
        key: 'api_version',
        label: 'إصدار الـAPI',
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
        help: 'كلمة سر تختارها انت وتحطها في إعداد الـWebhook عند ميتا.',
      },
    ],
    secrets: [
      {
        key: 'token',
        label: 'Permanent access token',
        required: true,
        secret: true,
        ltr: true,
        help: 'توكن من System User في Business Settings، مش التوكن المؤقت اللي في لوحة التجربة.',
      },
      {
        key: 'app_secret',
        label: 'App secret',
        required: false,
        secret: true,
        ltr: true,
        help: 'اختياري. بيتحقق إن الإشعارات جاية من ميتا فعلاً.',
      },
    ],
    features: [
      'إرسال رسالة نصية على العميل من ليد أو صفقة أو فاتورة، وتتسجل على السجل.',
      'الرد الوارد من العميل ينزل على نفس السجل في السجل الزمني.',
      'كل رسالة بحالة التوصيل والخطأ لو حصل.',
    ],
    needs:
      'حساب WhatsApp Business معتمد ورقم مربوط بيه. الرسالة النصية الحرة مسموحة ٢٤ ساعة من آخر رسالة من العميل، وبعدها لازم قالب معتمد.',
    webhook: 'whatsapp',
  },
  {
    id: 'paymob',
    name: 'Paymob',
    vendor: 'Accept',
    summary: 'لينك دفع على الفاتورة، والإشعار يعلّمها مدفوعة بالمرجع.',
    config: [
      { key: 'integration_id', label: 'Integration ID', required: true, ltr: true },
      {
        key: 'iframe_id',
        label: 'Iframe ID',
        required: true,
        ltr: true,
        help: 'من لوحة Paymob ← Developers ← iFrames.',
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
        help: 'بيه نتحقق من توقيع الإشعار قبل ما نعلّم الفاتورة مدفوعة.',
      },
    ],
    features: [
      'لينك دفع بالمبلغ على أي فاتورة غير مدفوعة.',
      'إشعار Paymob يتحقق توقيعه، والفاتورة تتعلم مدفوعة بالمرجع وطريقة الدفع.',
      'كل محاولة بحالتها في سجل الطلبات.',
    ],
    needs: 'حساب Paymob مفعّل للتحصيل، والـIntegration ID والـIframe من حساب الشركة.',
    webhook: 'paymob',
  },
  {
    id: 'fawry',
    name: 'فوري',
    vendor: 'FawryPay',
    summary: 'رقم مرجعي أو لينك دفع على الفاتورة، والإشعار يعلّمها مدفوعة.',
    config: [
      { key: 'merchant_code', label: 'Merchant code', required: true, ltr: true },
      ENVIRONMENT_FIELD,
      {
        key: 'payment_method',
        label: 'طريقة الدفع',
        required: true,
        kind: 'select',
        defaultValue: 'PayAtFawry',
        options: [
          { value: 'PayAtFawry', label: 'رقم مرجعي يدفع في أي فرع فوري' },
          { value: 'CARD', label: 'كارت أونلاين' },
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
        help: 'مفتاح التوقيع من حساب التاجر عند فوري.',
      },
    ],
    features: [
      'رقم مرجعي أو لينك دفع على الفاتورة.',
      'إشعار فوري (Server Notification v2) يتحقق توقيعه، والفاتورة تتعلم مدفوعة.',
    ],
    needs: 'حساب تاجر عند فوري مع الـMerchant code والـSecure key.',
    webhook: 'fawry',
  },
  {
    id: 'eta',
    name: 'الفاتورة الإلكترونية',
    vendor: 'مصلحة الضرائب المصرية (ETA)',
    summary: 'نبعت مستند الفاتورة للمصلحة، ونحفظ الـUUID والـQR والرد.',
    config: [
      { key: 'client_id', label: 'Client ID', required: true, ltr: true },
      {
        key: 'tax_registration_number',
        label: 'الرقم الضريبي للشركة',
        required: true,
        ltr: true,
        placeholder: '700000000',
      },
      ENVIRONMENT_FIELD,
      {
        key: 'activity_code',
        label: 'كود النشاط (Taxpayer activity code)',
        required: false,
        ltr: true,
        placeholder: '4620',
        help: 'كود النشاط اللي المصلحة مسجلاه للشركة.',
      },
    ],
    secrets: [
      { key: 'client_secret', label: 'Client secret', required: true, secret: true, ltr: true },
    ],
    features: [
      'اختبار الاتصال بالمصلحة.',
      'بناء مستند الفاتورة من بيانات الفاتورة وبنودها.',
      'إرسال المستند وحفظ رد المصلحة: الـUUID والـQR والأخطاء.',
    ],
    needs:
      'المصلحة بتقبل المستند بعد توقيعه بشهادة الختم الإلكتروني للشركة، ومن غيرها الطلب بيترفض ورسالة المصلحة بتظهر زي ما هي.',
    webhook: null,
  },
  {
    id: 'daftra',
    name: 'دفترة',
    vendor: 'Daftra',
    summary: 'العملاء والفواتير والمدفوعات تروح لدفترة.',
    config: [
      {
        key: 'subdomain',
        label: 'Subdomain',
        required: true,
        ltr: true,
        placeholder: 'company',
        help: 'الجزء اللي قبل .daftara.com في رابط حسابكم.',
      },
    ],
    secrets: [{ key: 'api_key', label: 'API key', required: true, secret: true, ltr: true }],
    features: ['اختبار الاتصال بقراءة أول عميل.', 'تصدير العملاء والفواتير والمدفوعات.'],
    needs: 'مفتاح API من دفترة (Settings ← API) مع صلاحية على clients و invoice.',
    webhook: null,
  },
  {
    id: 'qeed',
    name: 'Qeed',
    vendor: 'Qeed',
    summary: 'تصدير العملاء والفواتير والمدفوعات لـQeed.',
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
        label: 'مسار العملاء',
        required: false,
        ltr: true,
        defaultValue: '/customers',
      },
      {
        key: 'invoices_path',
        label: 'مسار الفواتير',
        required: false,
        ltr: true,
        defaultValue: '/invoices',
      },
      {
        key: 'payments_path',
        label: 'مسار المدفوعات',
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
        help: 'بيتبعت في هيدر Authorization: Bearer.',
      },
    ],
    features: [
      'اختبار الاتصال بالعنوان المحفوظ، وبيقول رد Qeed زي ما هو.',
      'تصدير العملاء والفواتير والمدفوعات على المسارات المحفوظة.',
    ],
    needs: 'اضبط المسارات من توثيق Qeed. لو مش متأكد منها، استخدم تصدير المحاسبة من النظام.',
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
