// Outside services the site can use. The admin fills these in under Connections; the API reads
// them from there first and from environment variables second. One list, so the form, the API and
// the docs can't drift apart.

interface SettingField {
  key: string;
  env: string;
  label: string;
  hint?: string;
  /** Secrets are stored encrypted and never shown again. */
  type?: 'secret' | 'switch' | 'number' | 'textarea';
  placeholder?: string;
  /** Must be set before the group works. */
  required?: boolean;
}
interface SettingGroup {
  id: 'payhere' | 'bank' | 'email' | 'whatsapp' | 'assistant' | 'contact';
  title: string;
  /** What works once this is set, and what happens until then. */
  on: string;
  off: string;
  fields: readonly SettingField[];
}

export const SETTING_GROUPS = [
  {
    id: 'payhere',
    title: 'Card payments (PayHere)',
    on: 'Couples pay advances and balances by card. Bookings confirm themselves.',
    off: 'The card option stays hidden from couples until both keys are in.',
    fields: [
      { key: 'payhere_merchant_id', env: 'PAYHERE_MERCHANT_ID', label: 'Merchant ID', required: true, hint: 'PayHere dashboard, Integrations.' },
      { key: 'payhere_secret', env: 'PAYHERE_SECRET', label: 'Merchant secret', type: 'secret', required: true, hint: 'Add your domain under Integrations to get one. Each domain has its own.' },
      { key: 'payhere_sandbox', env: 'PAYHERE_SANDBOX', label: 'Sandbox account', type: 'switch', hint: 'On for test cards from a PayHere sandbox account. Turn it off to take real money.' },
    ],
  },
  {
    id: 'bank',
    title: 'Bank transfers',
    on: 'Couples see your account, send the slip, and an agent confirms it.',
    off: 'Couples are told to pay through their agent.',
    fields: [
      { key: 'bank_name', env: 'BANK_NAME', label: 'Bank', required: true },
      { key: 'bank_branch', env: 'BANK_BRANCH', label: 'Branch' },
      { key: 'bank_account_name', env: 'BANK_ACCOUNT_NAME', label: 'Account name', required: true },
      { key: 'bank_account_number', env: 'BANK_ACCOUNT_NUMBER', label: 'Account number', required: true },
    ],
  },
  {
    id: 'email',
    title: 'Email (SMTP)',
    on: 'Notifications and password reset links go out by email.',
    off: 'People only see notifications on the site, and nobody can reset a forgotten password.',
    fields: [
      { key: 'smtp_host', env: 'SMTP_HOST', label: 'Server', required: true, placeholder: 'smtp.hostinger.com' },
      { key: 'smtp_port', env: 'SMTP_PORT', label: 'Port', type: 'number', placeholder: '465', hint: '465, or 587 if your provider says so.' },
      { key: 'smtp_user', env: 'SMTP_USER', label: 'User name', hint: 'Usually the full email address.' },
      { key: 'smtp_password', env: 'SMTP_PASSWORD', label: 'Password', type: 'secret' },
      { key: 'smtp_from', env: 'SMTP_FROM', label: 'Send from', required: true, placeholder: 'hello@example.com', hint: 'An address your mail server lets you send from.' },
    ],
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp messages',
    on: 'People who turn it on get their notifications on WhatsApp.',
    off: 'The WhatsApp switch in account settings has no effect.',
    fields: [
      { key: 'whatsapp_phone_number_id', env: 'WHATSAPP_PHONE_NUMBER_ID', label: 'Phone number ID', required: true, hint: 'Meta app dashboard, WhatsApp, API setup. It is not the phone number.' },
      { key: 'whatsapp_token', env: 'WHATSAPP_TOKEN', label: 'Access token', type: 'secret', required: true, hint: 'Use a system user token. The one on the API setup page stops working after a day.' },
      { key: 'whatsapp_template', env: 'WHATSAPP_TEMPLATE', label: 'Template name', required: true, placeholder: 'booking_update', hint: 'An approved template with three placeholders: name, news, link.' },
      { key: 'whatsapp_language', env: 'WHATSAPP_LANGUAGE', label: 'Template language', placeholder: 'en' },
    ],
  },
  {
    id: 'assistant',
    title: 'Site assistant',
    on: 'The chat answers freely, using your live vendors, prices and dates.',
    off: 'The chat still works with built-in answers and vendor search.',
    fields: [
      { key: 'assistant_key', env: 'ASSISTANT_API_KEY', label: 'Claude API key', type: 'secret', required: true, hint: 'From platform.claude.com, under API keys. Usage is billed to that account.' },
      { key: 'assistant_model', env: 'ASSISTANT_MODEL', label: 'Model', placeholder: 'claude-opus-5-6' },
      { key: 'assistant_daily_limit', env: 'ASSISTANT_DAILY_LIMIT', label: 'Questions a day', type: 'number', placeholder: '300', hint: 'After this many, the chat goes back to built-in answers until tomorrow.' },
    ],
  },
  {
    id: 'contact',
    title: 'Contact details',
    on: 'Shown in the chat and the footer.',
    off: 'The site shows no way to reach you directly.',
    fields: [
      { key: 'contact_whatsapp', env: 'CONTACT_WHATSAPP', label: 'WhatsApp number', placeholder: '0771234567' },
      { key: 'contact_email', env: 'CONTACT_EMAIL', label: 'Email', placeholder: 'hello@example.com' },
    ],
  },
] as const satisfies readonly SettingGroup[];

export type SettingGroupId = (typeof SETTING_GROUPS)[number]['id'];
export type SettingKey = (typeof SETTING_GROUPS)[number]['fields'][number]['key'];
export const SETTING_FIELDS: readonly (SettingField & { key: SettingKey })[] = SETTING_GROUPS.flatMap((g) => [...g.fields]);
export const SETTING_KEYS: SettingKey[] = SETTING_FIELDS.map((f) => f.key);

/** 0771234567, +94 77 123 4567 or 0094771234567 as 94771234567. Null when it can't be a phone number. */
export function internationalPhone(input: string | null | undefined): string | null {
  const digits = (input ?? '').replace(/[^\d+]/g, '');
  const plain = digits.startsWith('+') ? digits.slice(1) : digits.startsWith('00') ? digits.slice(2) : digits.startsWith('0') && digits.length === 10 ? `94${digits.slice(1)}` : digits.length === 9 && digits.startsWith('7') ? `94${digits}` : digits;
  return /^[1-9]\d{9,14}$/.test(plain) ? plain : null;
}
