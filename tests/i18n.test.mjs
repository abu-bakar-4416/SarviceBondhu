import test from 'node:test';
import assert from 'node:assert/strict';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';
import { interpolate, resolveTranslation } from '../src/i18n/translator.ts';
import {
  isSupportedLocale,
  readStoredLocale,
  writeStoredLocale,
} from '../src/i18n/storage.ts';
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY } from '../src/i18n/types.ts';
import {
  formatBDT,
  formatCurrencyBDT,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPhoneNumber,
  formatTime,
  toAsciiDigits,
  toBdTelHref,
  toBengaliDigits,
} from '../src/utils/formatters.ts';

function collectLeafKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(nextKey);
    } else if (v && typeof v === 'object') {
      keys.push(...collectLeafKeys(v, nextKey));
    }
  }
  return keys.sort();
}

test('Default locale is Bengali (bn) and bn/en dictionaries have identical leaf keys', () => {
  assert.equal(DEFAULT_LOCALE, 'bn');

  const bnKeys = collectLeafKeys(bnMessages);
  const enKeys = collectLeafKeys(enMessages);
  assert.deepEqual(bnKeys, enKeys);
  assert.ok(bnKeys.length > 50);

  // Ensure key everyday Bangla workshop terms exist cleanly
  assert.ok(bnMessages.nav.customers.label.includes('কাস্টমার'));
  assert.ok(bnMessages.nav.jobs.label.includes('সার্ভিস'));
  assert.ok(bnMessages.nav.technicians.label.includes('টেকনিশিয়ান'));
  assert.ok(bnMessages.nav.billing.label.includes('পেমেন্ট'));
  assert.ok(/[\u0980-\u09FF]/.test(bnMessages.settings.languageCard.options.en.description));
});

test('Translation resolution, interpolation, and safe missing-key fallback', () => {
  assert.equal(resolveTranslation('bn', 'nav.dashboard.label'), 'ড্যাশবোর্ড');
  assert.equal(resolveTranslation('en', 'nav.dashboard.label'), 'Dashboard');

  assert.equal(
    interpolate('Resend in {{seconds}}s ({{count}})', { seconds: 45, count: 2 }),
    'Resend in 45s (2)'
  );
  assert.equal(
    resolveTranslation('bn', 'auth.resendOtpAfter', { seconds: 30 }),
    '30 সেকেন্ড পর আবার পাঠানো যাবে'
  );

  // Simulate missing key in bn falling back safely to en
  const partialCatalog = {
    bn: { greetings: { hello: '' } },
    en: { greetings: { hello: 'Hello {{name}}' } },
  };
  const origWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    assert.equal(
      resolveTranslation('bn', 'greetings.hello', { name: 'Karim' }, undefined, partialCatalog),
      'Hello Karim'
    );
    assert.equal(
      resolveTranslation('bn', 'nonexistent.key', undefined, 'Safe Fallback', partialCatalog),
      'Safe Fallback'
    );
    assert.equal(
      resolveTranslation('bn', 'completely.unknown', undefined, undefined, partialCatalog),
      'completely.unknown'
    );
    assert.ok(warnings.length >= 1);
  } finally {
    console.warn = origWarn;
  }
});

test('Locale storage reads default bn, validates values, and persists across reloads', () => {
  assert.equal(isSupportedLocale('bn'), true);
  assert.equal(isSupportedLocale('en'), true);
  assert.equal(isSupportedLocale('fr'), false);

  const memoryStore = new Map();
  const origWindow = globalThis.window;

  globalThis.window = {
    localStorage: {
      getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
      setItem: (key, value) => memoryStore.set(key, String(value)),
    },
  };

  try {
    // Unset -> defaults to 'bn'
    assert.equal(readStoredLocale(), 'bn');

    // Invalid stored value -> safe fallback 'bn'
    memoryStore.set(LOCALE_STORAGE_KEY, 'invalid-locale');
    assert.equal(readStoredLocale(), 'bn');

    // Persist 'en' and reload
    writeStoredLocale('en');
    assert.equal(readStoredLocale(), 'en');

    // Persist 'bn' and reload
    writeStoredLocale('bn');
    assert.equal(readStoredLocale(), 'bn');
  } finally {
    globalThis.window = origWindow;
  }
});

test('Locale formatting utilities format BDT currency, numbers, dates, times, and BD phones', () => {
  // Numbers & Currency (bn vs en)
  assert.equal(formatNumber(12500, { locale: 'en' }), '12,500');
  assert.equal(formatNumber(12500, { locale: 'bn' }), '১২,৫০০');
  assert.equal(formatNumber(12500, { locale: 'bn', useBengaliDigits: false }), '12,500');

  assert.equal(formatCurrencyBDT(12500, { locale: 'en' }), '৳ 12,500');
  assert.equal(formatCurrencyBDT(12500, { locale: 'bn' }), '৳ ১২,৫০০');
  assert.equal(formatCurrencyBDT(-500, { locale: 'en' }), '-৳ 500');
  assert.equal(formatBDT(2500, 'en'), '৳ 2,500');
  assert.equal(formatBDT(Number.NaN, 'en'), '৳ 0');

  // Dates & Times in Asia/Dhaka
  const bnDate = formatDate('2026-12-24', { locale: 'bn' });
  const enDate = formatDate('2026-12-24', { locale: 'en' });
  assert.ok(bnDate.includes('২০২৬') && bnDate.includes('২৪'));
  assert.ok(enDate.includes('2026') && enDate.includes('24'));

  const enTime = formatTime('2026-12-24T08:30:00Z', { locale: 'en' }); // 14:30 BDT -> 2:30 pm
  assert.match(enTime.toLowerCase(), /2:30\s*pm/);
  const bnDateTime = formatDateTime('2026-12-24T08:30:00Z', { locale: 'bn' });
  assert.ok(bnDateTime.includes('২৪') && bnDateTime.includes('২:৩০'));

  // Phone digits conversion, display formatting, and ASCII tel: href
  assert.equal(toAsciiDigits('০১৭১১-০০০১০১'), '01711-000101');
  assert.equal(toBengaliDigits('01711-000101'), '০১৭১১-০০০১০১');
  assert.equal(formatPhoneNumber('01711000101', { locale: 'en' }), '01711-000101');
  assert.equal(formatPhoneNumber('01711000101', { locale: 'bn' }), '০১৭১১-০০০১০১');
  assert.equal(
    formatPhoneNumber('+8801711000101', { locale: 'en', withCountryCode: true }),
    '+880 1711-000101'
  );
  assert.equal(toBdTelHref('০১৭১১-০০০১০১'), 'tel:+8801711000101');
});
