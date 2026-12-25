import { toAsciiDigits } from '../../../utils/formatters';

/**
 * Normalizes a Bangladeshi mobile input string to an 11-digit local format (01XXXXXXXXX)
 * when possible, stripping spaces, hyphens, Bengali digits, and +88 / 880 prefixes.
 */
export function normalizeBdPhone(raw: string): string {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidBdMobile(raw: string): boolean {
  const normalized = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function formatBdPhoneDisplay(raw: string): string {
  const normalized = normalizeBdPhone(raw);
  if (normalized.length === 11) {
    return `${normalized.slice(0, 5)}-${normalized.slice(5)}`;
  }
  return raw.trim();
}
