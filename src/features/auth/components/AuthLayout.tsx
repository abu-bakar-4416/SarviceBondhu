import type { ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Globe, Wrench } from 'lucide-react';
import { SUPPORTED_LOCALES, useTranslation } from '../../../i18n';
import { ThemeToggle } from '../../../components/theme/ThemeToggle';
import { Button } from '../../../components/ui';
import { cn } from '../../../utils/cn';
import { useAuth } from '../context/AuthContext';

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { locale, setLocale, t } = useTranslation();
  const { isLiveBackendAvailable, enterDemoWorkspace } = useAuth();

  return (
    <div className="flex min-h-dvh flex-col bg-transparent text-text-primary">
      {/* Compact Header with Brand & Bengali/English Toggle */}
      <header className="border-b border-border-default/80 bg-surface/88 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 via-primary-600 to-accent-600 text-white shadow-sm ring-1 ring-primary-700/10"
              aria-hidden="true"
            >
              <Wrench className="h-4 w-4 stroke-[1.75]" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight text-text-primary">
                {t('app.name')}
              </p>
              <p className="truncate text-[11px] font-medium text-text-muted">
                {t('auth.brandSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-border-default bg-canvas p-1"
              role="group"
              aria-label={t('settings.languageCard.selectorLabel')}
            >
              <Globe
                className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-text-muted hidden sm:block"
                aria-hidden="true"
              />
              {SUPPORTED_LOCALES.map((loc) => {
                const active = locale === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLocale(loc)}
                    className={cn(
                      'min-h-10 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                      active
                        ? 'bg-primary-600 text-white'
                        : 'text-text-secondary hover:bg-surface hover:text-text-primary'
                    )}
                  >
                    {loc === 'bn' ? t('common.bengali') : t('common.english')}
                  </button>
                );
              })}
            </div>

            {!isLiveBackendAvailable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={enterDemoWorkspace}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {t('auth.enterDemoMode')}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Auth Card Container */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-md space-y-4">
          {!isLiveBackendAvailable && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-xs text-warning-text"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">{t('auth.configMissingTitle')}</p>
                <p className="leading-5 opacity-95">{t('auth.configMissingBody')}</p>
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-border-default/90 bg-surface/95 p-6 shadow-modal backdrop-blur sm:p-8">
            <div className="mb-6 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-text-primary sm:text-2xl">
                {title}
              </h1>
              <p className="text-sm leading-5 text-text-secondary">{subtitle}</p>
            </div>

            {children}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-text-muted">
            <span>ServiceBondhu · +880 · ৳ BDT</span>
            <button
              type="button"
              onClick={enterDemoWorkspace}
              className="font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600 rounded"
            >
              {t('auth.enterDemoMode')}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
