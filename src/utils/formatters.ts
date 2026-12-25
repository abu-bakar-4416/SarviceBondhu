import { readStoredLocale } from '../i18n/storage.ts';
import type { SupportedLocale } from '../i18n/types.ts';

export const BANGLADESH_TIMEZONE = 'Asia/Dhaka';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export interface NumberFormatOptions {
  locale?: SupportedLocale;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useBengaliDigits?: boolean;
}

export interface DateFormatOptions {
  locale?: SupportedLocale;
  timeZone?: string;
  monthFormat?: 'short' | 'long' | 'numeric';
  includeYear?: boolean;
  useBengaliDigits?: boolean;
}

export interface PhoneFormatOptions {
  locale?: SupportedLocale;
  withCountryCode?: boolean;
  useBengaliDigits?: boolean;
}

export function getIntlLocaleTag(
  locale: SupportedLocale,
  useBengaliDigits?: boolean
): string {
  if (locale === 'bn') {
    return useBengaliDigits === false ? 'bn-BD-u-nu-latn' : 'bn-BD';
  }
  return 'en-BD';
}

export function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (char) => {
    const idx = BENGALI_DIGITS.indexOf(char as (typeof BENGALI_DIGITS)[number]);
    return idx >= 0 ? String(idx) : char;
  });
}

export function toBengaliDigits(input: string): string {
  return input.replace(/[0-9]/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

/**
 * Formats numbers using Bangladesh locale grouping (`bn-BD` or `en-BD`).
 */
export function formatNumber(
  value: number,
  options: NumberFormatOptions = {}
): string {
  const locale = options.locale ?? readStoredLocale();
  const safeValue = Number.isFinite(value) ? value : 0;
  const tag = getIntlLocaleTag(locale, options.useBengaliDigits);

  return new Intl.NumberFormat(tag, {
    minimumFractionDigits: options.minimumFractionDigits ?? 0,
    maximumFractionDigits: options.maximumFractionDigits ?? 0,
  }).format(safeValue);
}

/**
 * Formats Bangladeshi Taka currency amounts cleanly with the ৳ symbol.
 */
export function formatCurrencyBDT(
  amount: number,
  options: NumberFormatOptions = {}
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeAmount < 0;
  const formatted = formatNumber(Math.abs(safeAmount), options);
  return isNegative ? `-৳ ${formatted}` : `৳ ${formatted}`;
}

/**
 * Backward-compatible helper used across existing modules; adapts automatically
 * to the active UI locale when no explicit locale option is passed.
 */
export function formatBDT(
  amount: number,
  localeOrOptions?: SupportedLocale | NumberFormatOptions
): string {
  const options: NumberFormatOptions =
    typeof localeOrOptions === 'string'
      ? { locale: localeOrOptions }
      : (localeOrOptions ?? {});
  return formatCurrencyBDT(amount, options);
}

function parseDateInput(value: Date | string | number): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    // Preserve calendar day when given pure YYYY-MM-DD by pinning to midday UTC
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);
      return new Date(Date.UTC(year, month, day, 6, 0, 0));
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

export function formatDate(
  value: Date | string | number,
  options: DateFormatOptions = {}
): string {
  const parsed = parseDateInput(value);
  if (!parsed) {
    return typeof value === 'string' ? value : '';
  }

  const locale = options.locale ?? readStoredLocale();
  const tag = getIntlLocaleTag(locale, options.useBengaliDigits);

  return new Intl.DateTimeFormat(tag, {
    timeZone: options.timeZone ?? BANGLADESH_TIMEZONE,
    day: '2-digit',
    month: options.monthFormat ?? 'short',
    year: options.includeYear === false ? undefined : 'numeric',
  }).format(parsed);
}

export function formatTime(
  value: Date | string | number,
  options: DateFormatOptions = {}
): string {
  const parsed = parseDateInput(value);
  if (!parsed) {
    return typeof value === 'string' ? value : '';
  }

  const locale = options.locale ?? readStoredLocale();
  const tag = getIntlLocaleTag(locale, options.useBengaliDigits);

  return new Intl.DateTimeFormat(tag, {
    timeZone: options.timeZone ?? BANGLADESH_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

export function formatDateTime(
  value: Date | string | number,
  options: DateFormatOptions = {}
): string {
  const parsed = parseDateInput(value);
  if (!parsed) {
    return typeof value === 'string' ? value : '';
  }

  return `${formatDate(parsed, options)}, ${formatTime(parsed, options)}`;
}

/**
 * Normalizes Bangladeshi mobile numbers (accepting Bengali or ASCII digits)
 * to local 11-digit 01XXXXXXXXX when valid.
 */
export function normalizeBangladeshiPhone(raw: string): string {
  const asciiDigits = toAsciiDigits(raw).replace(/\D/g, '');
  if (asciiDigits.startsWith('8801') && asciiDigits.length === 13) {
    return asciiDigits.slice(2);
  }
  return asciiDigits;
}

export function formatPhoneNumber(
  raw: string,
  options: PhoneFormatOptions = {}
): string {
  const locale = options.locale ?? readStoredLocale();
  const normalized = normalizeBangladeshiPhone(raw);

  let formattedAscii = raw.trim();
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    const grouped = `${normalized.slice(0, 5)}-${normalized.slice(5)}`;
    formattedAscii = options.withCountryCode
      ? `+880 ${normalized.slice(1, 5)}-${normalized.slice(5)}`
      : grouped;
  }

  const showBengali =
    options.useBengaliDigits ?? (locale === 'bn' && !options.withCountryCode);
  return showBengali ? toBengaliDigits(formattedAscii) : formattedAscii;
}

/**
 * Always produces an ASCII E.164 tel: URI even when displayed in Bengali digits.
 */
export function toBdTelHref(raw: string): string {
  const normalized = normalizeBangladeshiPhone(raw);
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    return `tel:+88${normalized}`;
  }
  const clean = toAsciiDigits(raw).replace(/[^\d+]/g, '');
  return `tel:${clean}`;
}
