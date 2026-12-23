import { formatLKR, type FactValue } from '@wedding/shared';
import type { FactField } from './templates';

export { formatLKR };

const number = new Intl.NumberFormat('en-LK');

/** "LKR 4,800 per head" */
export function formatPrice(amount: number, unit?: string): string {
  return unit ? `${formatLKR(amount)} ${unit}` : formatLKR(amount);
}

/** Formats one template fact for display, or returns null when the vendor has not filled it in. */
export function formatFact(field: FactField, value: FactValue | undefined): string | null {
  if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return null;
  switch (field.format) {
    case 'money':
      return typeof value === 'number' ? formatLKR(value) : String(value);
    case 'number':
      return typeof value === 'number' ? `${number.format(value)}${field.suffix ? ` ${field.suffix}` : ''}` : String(value);
    case 'yesno':
      return value === true ? 'Yes' : value === false ? 'No' : String(value);
    case 'list':
      return Array.isArray(value) ? value.join(', ') : String(value);
    default:
      return Array.isArray(value) ? value.join(', ') : String(value);
  }
}

/** "1 hall" / "3 halls" */
export function plural(count: number, one: string, many: string): string {
  return `${number.format(count)} ${count === 1 ? one : many}`;
}

const instant = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
/** "12 Feb 2027, 9:12 am", always on Sri Lankan time. */
export const formatWhen = (iso: string): string => instant.format(new Date(iso));

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: 'numeric', minute: '2-digit', hour12: true });
export const formatTime = (iso: string): string => clock.format(new Date(iso));

/** "in 5 hours", "2 hours ago". */
export function formatUntil(iso: string, now = Date.now()): string {
  const hours = (new Date(iso).getTime() - now) / 3_600_000;
  const rel = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
  if (Math.abs(hours) < 1) return rel.format(Math.round(hours * 60), 'minute');
  if (Math.abs(hours) < 48) return rel.format(Math.round(hours), 'hour');
  return rel.format(Math.round(hours / 24), 'day');
}

type Priced = { pricing: 'flat' | 'per_guest' | 'per_unit'; priceUnit: string | null };
/** What a price counts: "per guest", "per kilo", or nothing for one price per booking. */
export const priceUnit = ({ pricing, priceUnit: unit }: Priced): string | undefined => (pricing === 'per_guest' ? 'per guest' : (unit ?? undefined));

/** "Cakes & Food" reads better as "Cakes and Food" in sentences. */
export const spoken = (label: string): string => label.replace('&', 'and');
