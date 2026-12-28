import type { ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Wrench,
} from 'lucide-react';
import heroServiceVisual from '../../../assets/hero-service-showcase.jpg';
import { ThemeToggle } from '../../../components/theme/ThemeToggle';
import { Button } from '../../../components/ui';
import { SUPPORTED_LOCALES, useTranslation } from '../../../i18n';
import { isProductionConfigMissing } from '../../../services/supabaseClient';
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
  const canOpenDemo = !isProductionConfigMissing;

  return (
    <div className="flex min-h-dvh flex-col bg-transparent text-text-primary">
      {/* Compact Header with Brand & Bengali/English Toggle */}
      <header className="sticky top-0 z-20 border-b border-border-default/80 bg-surface/88 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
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

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-border-default bg-canvas p-1"
              role="group"
              aria-label={t('settings.languageCard.selectorLabel')}
            >
              <Globe
                className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-text-muted sm:block"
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

            {!isLiveBackendAvailable && canOpenDemo && (
              <Button
                variant="secondary"
                size="sm"
                onClick={enterDemoWorkspace}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                className="hidden sm:inline-flex"
              >
                {t('auth.enterDemoMode')}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Split-screen commercial hero + auth form */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-6 sm:px-6 sm:py-10 lg:py-12">
        <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-stretch lg:gap-8">
          {/* Showcase Hero Panel (shows below form on mobile for fast sign-in, left on desktop) */}
          <section
            aria-label={t('app.name')}
            className="sb-rise-in relative order-2 flex flex-col justify-between overflow-hidden rounded-[28px] border border-primary-900/15 bg-[#08172b] p-6 text-white shadow-[0_26px_64px_-34px_rgba(8,20,38,0.82)] sm:p-8 lg:order-1 lg:p-10"
          >
            <img
              src={heroServiceVisual}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right-bottom opacity-40 mix-blend-lighten"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(158deg,rgba(8,23,43,0.96)_0%,rgba(11,31,58,0.88)_56%,rgba(15,118,110,0.42)_140%)]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-300/45 to-transparent"
              aria-hidden="true"
            />

            <div className="relative space-y-5">
              <p className="text-xs font-semibold tracking-wide text-teal-200">
                {t('auth.showcase.eyebrow')}
              </p>

              <h2 className="max-w-lg text-2xl font-bold leading-tight tracking-tight text-white sm:text-[32px] sm:leading-[1.22]">
                {t('auth.showcase.headline')}
              </h2>

              <p className="max-w-lg text-sm leading-6 text-slate-200/95 sm:text-[15px]">
                {t('auth.showcase.description')}
              </p>

              <ul className="space-y-3 pt-2">
                {(
                  [
                    'auth.showcase.benefitJobs',
                    'auth.showcase.benefitBilling',
                    'auth.showcase.benefitWarranty',
                  ] as const
                ).map((key) => (
                  <li
                    key={key}
                    className="flex items-start gap-2.5 text-sm leading-5 text-slate-100"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-300"
                      aria-hidden="true"
                    />
                    <span>{t(key)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-8 space-y-3 border-t border-white/12 pt-5">
              <p className="text-xs font-medium text-teal-100/90">
                {t('auth.showcase.categoriesLabel')}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  {t('auth.showcase.trustNote')}
                </p>
                {canOpenDemo && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={enterDemoWorkspace}
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                    className="border border-white/20 bg-white/[0.08] text-white hover:border-white/35 hover:bg-white/[0.15] hover:text-white"
                  >
                    {t('auth.enterDemoMode')}
                  </Button>
                )}
              </div>
            </div>
          </section>

          {/* Auth Card Column */}
          <div className="order-1 flex flex-col justify-center space-y-4 lg:order-2">
            {!isLiveBackendAvailable && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl border border-warning-border bg-warning-bg px-4 py-3 text-xs text-warning-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold">{t('auth.configMissingTitle')}</p>
                  <p className="leading-5 opacity-95">{t('auth.configMissingBody')}</p>
                </div>
              </div>
            )}

            <div className="rounded-[28px] border border-border-default/90 bg-surface/95 p-6 shadow-modal backdrop-blur sm:p-8">
              <div className="mb-6 space-y-1.5">
                <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
                  {title}
                </h1>
                <p className="text-sm leading-5 text-text-secondary">{subtitle}</p>
              </div>

              {children}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-text-muted">
              <span>ServiceBondhu · +880 · ৳ BDT</span>
              {canOpenDemo && (
                <button
                  type="button"
                  onClick={enterDemoWorkspace}
                  className="rounded font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600"
                >
                  {t('auth.enterDemoMode')}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
