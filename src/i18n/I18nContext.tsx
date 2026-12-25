import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  formatCurrencyBDT,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPhoneNumber,
  formatTime,
  type DateFormatOptions,
  type NumberFormatOptions,
  type PhoneFormatOptions,
} from '../utils/formatters';
import {
  isSupportedLocale,
  readStoredLocale,
  writeStoredLocale,
} from './storage';
import { resolveTranslation } from './translator';
import {
  LOCALE_STORAGE_KEY,
  type SupportedLocale,
  type TranslationKey,
  type TranslationParams,
} from './types';

export interface I18nContextValue {
  locale: SupportedLocale;
  setLocale: (nextLocale: SupportedLocale) => void;
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string;
  formatNumber: (value: number, options?: Omit<NumberFormatOptions, 'locale'>) => string;
  formatCurrency: (amount: number, options?: Omit<NumberFormatOptions, 'locale'>) => string;
  formatDate: (
    value: Date | string | number,
    options?: Omit<DateFormatOptions, 'locale'>
  ) => string;
  formatTime: (
    value: Date | string | number,
    options?: Omit<DateFormatOptions, 'locale'>
  ) => string;
  formatDateTime: (
    value: Date | string | number,
    options?: Omit<DateFormatOptions, 'locale'>
  ) => string;
  formatPhone: (raw: string, options?: Omit<PhoneFormatOptions, 'locale'>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: SupportedLocale;
}) {
  const [locale, setLocaleState] = useState<SupportedLocale>(
    () => initialLocale ?? readStoredLocale()
  );

  const setLocale = useCallback((nextLocale: SupportedLocale) => {
    setLocaleState(nextLocale);
    writeStoredLocale(nextLocale);
  }, []);

  const t = useCallback(
    (
      key: TranslationKey | (string & {}),
      params?: TranslationParams,
      fallback?: string
    ) => resolveTranslation(locale, key, params, fallback),
    [locale]
  );

  // Synchronize HTML lang attribute and document title on locale change
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.title = resolveTranslation(locale, 'app.documentTitle');
    }
  }, [locale]);

  // Keep multiple browser tabs synchronized when language changes in Settings
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOCALE_STORAGE_KEY && isSupportedLocale(event.newValue)) {
        setLocaleState(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      formatNumber: (num, opts) => formatNumber(num, { ...opts, locale }),
      formatCurrency: (amt, opts) => formatCurrencyBDT(amt, { ...opts, locale }),
      formatDate: (val, opts) => formatDate(val, { ...opts, locale }),
      formatTime: (val, opts) => formatTime(val, { ...opts, locale }),
      formatDateTime: (val, opts) => formatDateTime(val, { ...opts, locale }),
      formatPhone: (raw, opts) => formatPhoneNumber(raw, { ...opts, locale }),
    }),
    [locale, setLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider.');
  }
  return ctx;
}

export function useTranslation() {
  const { locale, setLocale, t } = useI18n();
  return { locale, setLocale, t };
}
