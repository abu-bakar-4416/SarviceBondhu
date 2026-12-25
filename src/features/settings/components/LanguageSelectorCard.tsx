import { Check, Globe } from 'lucide-react';
import {
  SUPPORTED_LOCALES,
  useI18n,
  type SupportedLocale,
} from '../../../i18n';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../components/ui';
import { cn } from '../../../utils/cn';

export interface LanguageSelectorCardProps {
  onLanguageChanged?: (nextLocale: SupportedLocale, noticeText: string) => void;
}

export function LanguageSelectorCard({
  onLanguageChanged,
}: LanguageSelectorCardProps) {
  const { locale, setLocale, t, formatCurrency, formatDate, formatPhone } =
    useI18n();

  const handleSelect = (nextLocale: SupportedLocale) => {
    if (nextLocale === locale) return;
    setLocale(nextLocale);
    const languageLabel =
      nextLocale === 'bn'
        ? t('settings.languageCard.options.bn.nativeLabel')
        : t('settings.languageCard.options.en.nativeLabel');

    // Compute notice in the newly chosen language
    const savedMessage =
      nextLocale === 'bn'
        ? `অ্যাপের ভাষা "${languageLabel}" হিসেবে সেভ করা হয়েছে।`
        : `Application language saved as "${languageLabel}".`;
    onLanguageChanged?.(nextLocale, savedMessage);
  };

  return (
    <Card padded={false}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
              <Globe className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <CardTitle>{t('settings.languageCard.title')}</CardTitle>
              <CardDescription>
                {t('settings.languageCard.description')}
              </CardDescription>
            </div>
          </div>

          <Badge variant="primary">
            {locale === 'bn'
              ? t('settingsModule.languagePreview.bnShort')
              : t('settingsModule.languagePreview.enShort')}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="radiogroup"
          aria-label={t('settings.languageCard.selectorLabel')}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {SUPPORTED_LOCALES.map((optionLocale) => {
            const isSelected = locale === optionLocale;
            const labelKey =
              optionLocale === 'bn'
                ? 'settings.languageCard.options.bn.label'
                : 'settings.languageCard.options.en.label';
            const descKey =
              optionLocale === 'bn'
                ? 'settings.languageCard.options.bn.description'
                : 'settings.languageCard.options.en.description';

            return (
              <button
                key={optionLocale}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleSelect(optionLocale)}
                className={cn(
                  'flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all duration-150',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                  isSelected
                    ? 'border-primary-600 bg-primary-50/70 shadow-xs'
                    : 'border-border-default bg-surface hover:border-border-strong hover:bg-canvas'
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">
                      {t(labelKey)}
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-text-secondary">
                    {t(descKey)}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                    isSelected
                      ? 'border-primary-600 bg-primary-600 text-white'
                      : 'border-border-strong bg-surface text-transparent'
                  )}
                >
                  <Check className="h-3 w-3 stroke-[2.5]" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Live locale formatting preview (BDT currency, date, phone) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-default bg-canvas px-3.5 py-2.5 text-xs text-text-secondary">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span>
              <strong className="font-medium text-text-primary">৳:</strong>{' '}
              {formatCurrency(12500)}
            </span>
            <span>
              <strong className="font-medium text-text-primary">
                {t('settingsModule.languagePreview.datePrefix')}
              </strong>{' '}
              {formatDate('2026-12-24')}
            </span>
            <span>
              <strong className="font-medium text-text-primary">
                {t('settingsModule.languagePreview.phonePrefix')}
              </strong>{' '}
              {formatPhone('01711000101')}
            </span>
          </div>
          <span className="text-[11px] text-text-muted">
            {t('settings.languageCard.helperText')}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
