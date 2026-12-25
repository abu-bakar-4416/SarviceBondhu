import { bnMessages } from './locales/bn.ts';
import { enMessages } from './locales/en.ts';
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
  type TranslationKey,
  type TranslationMessages,
  type TranslationParams,
} from './types.ts';

export const TRANSLATION_CATALOG: Record<SupportedLocale, TranslationMessages> = {
  bn: bnMessages,
  en: enMessages,
};

const warnedMissingKeys = new Set<string>();

function getByDotPath(obj: unknown, dotPath: string): string | undefined {
  if (!obj || typeof obj !== 'object' || !dotPath) {
    return undefined;
  }

  let current: unknown = obj;
  for (const segment of dotPath.split('.')) {
    if (!current || typeof current !== 'object' || !(segment in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return typeof current === 'string' && current.length > 0 ? current : undefined;
}

export function interpolate(
  template: string,
  params?: TranslationParams
): string {
  if (!params) {
    return template;
  }

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    if (key in params) {
      return String(params[key]);
    }
    return match;
  });
}

/**
 * Resolves a translation key cleanly with deterministic fallback:
 * 1) active locale dictionary
 * 2) fallback English dictionary ('en') or default ('bn')
 * 3) explicit caller fallback or raw key
 */
export function resolveTranslation(
  locale: SupportedLocale,
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string,
  catalog: Partial<Record<SupportedLocale, unknown>> = TRANSLATION_CATALOG
): string {
  const primaryTemplate = getByDotPath(catalog[locale], key);
  if (primaryTemplate !== undefined) {
    return interpolate(primaryTemplate, params);
  }

  const secondaryLocale: SupportedLocale =
    locale === 'en' ? DEFAULT_LOCALE : 'en';
  const fallbackTemplate = getByDotPath(catalog[secondaryLocale], key);

  const warnId = `${locale}:${key}`;
  if (
    typeof console !== 'undefined' &&
    typeof console.warn === 'function' &&
    !warnedMissingKeys.has(warnId)
  ) {
    warnedMissingKeys.add(warnId);
    console.warn(`[i18n] Missing translation for "${key}" in locale "${locale}".`);
  }

  if (fallbackTemplate !== undefined) {
    return interpolate(fallbackTemplate, params);
  }

  return interpolate(fallback ?? key, params);
}
