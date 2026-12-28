import {
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  RefreshCw,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import heroServiceVisual from '../../../assets/hero-service-showcase.jpg';
import type { NavRouteId } from '../../../components/layout';
import { Badge } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DashboardBusinessInfo } from '../types/dashboard.types';

export interface DashboardHeroMetrics {
  completedJobs: number;
  totalJobs: number;
  activeJobs: number;
  totalDue: number | null;
  totalCustomers: number;
  totalAppliances: number;
  hideFinancials?: boolean;
}

export interface DashboardHeaderProps {
  business: DashboardBusinessInfo;
  onNewJobClick: () => void;
  onNavigate?: (route: NavRouteId) => void;
  metrics?: DashboardHeroMetrics;
  isLiveMode?: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  canCreateJob?: boolean;
}

export function DashboardHeader({
  business,
  onNewJobClick,
  onNavigate,
  metrics,
  isLiveMode = false,
  isRefreshing = false,
  onRefresh,
  canCreateJob = true,
}: DashboardHeaderProps) {
  const { t, formatCurrency, formatNumber } = useI18n();

  const totalJobs = Math.max(0, metrics?.totalJobs ?? 0);
  const completedJobs = Math.max(0, Math.min(metrics?.completedJobs ?? 0, totalJobs || 0));
  const completionPct =
    totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 0;
  const activeJobs = Math.max(0, metrics?.activeJobs ?? 0);
  const hideFinancials = Boolean(metrics?.hideFinancials);

  return (
    <section
      aria-label={business.shopName}
      className="sb-rise-in relative overflow-hidden rounded-[28px] border border-primary-900/20 bg-[#08172b] text-white shadow-[0_26px_64px_-34px_rgba(8,20,38,0.82)]"
    >
      {/* Subtle studio visual blended into the right edge of the hero */}
      <img
        src={heroServiceVisual}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-45 mix-blend-lighten sm:opacity-55"
      />
      {/* Directional navy gradient scrim ensures effortless typography contrast */}
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(102deg,rgba(8,23,43,0.98)_0%,rgba(11,31,58,0.92)_46%,rgba(11,31,58,0.58)_100%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#08172b]/80 to-transparent"
        aria-hidden="true"
      />
      {/* Restrained hairline top edge accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-300/45 to-transparent"
        aria-hidden="true"
      />

      <div className="relative grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.28fr)_minmax(300px,0.72fr)] lg:items-center lg:gap-8 lg:p-8">
        {/* Left column: headline, context, primary actions, quick routes */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-teal-200/95">
            <span className="tracking-wide">{t('dashboard.header.eyebrow')}</span>
            {isLiveMode ? (
              <Badge
                variant="success"
                dot
                className="border-emerald-400/30 bg-emerald-500/15 text-emerald-100"
              >
                {t('app.liveSyncedBadge')}
              </Badge>
            ) : (
              <Badge
                variant="info"
                dot
                className="border-sky-300/30 bg-sky-400/15 text-sky-100"
              >
                {t('app.demoDataBadge')}
              </Badge>
            )}
          </div>

          <div className="space-y-2">
            <h1 className="max-w-2xl text-2xl font-bold leading-tight tracking-tight text-white sm:text-[32px] sm:leading-[1.2]">
              {t('dashboard.header.welcome', { shopName: business.shopName })}
            </h1>
            <p className="max-w-xl text-sm leading-6 text-slate-200/95 sm:text-[15px]">
              {business.summaryNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-teal-300/90" aria-hidden="true" />
              {business.dateLabel}
            </span>
            {business.cityLabel ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-teal-300/90" aria-hidden="true" />
                {business.cityLabel}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {canCreateJob && (
              <button
                type="button"
                onClick={onNewJobClick}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#0b1f3a] shadow-[0_14px_30px_-14px_rgba(255,255,255,0.55)] transition-all duration-150 select-none hover:bg-slate-100 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Plus className="h-4 w-4 shrink-0 stroke-[2.2]" aria-hidden="true" />
                <span>{t('topbar.newJobButton')}</span>
              </button>
            )}

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('jobs')}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-all duration-150 select-none hover:border-white/40 hover:bg-white/[0.16] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{t('dashboard.header.viewJobsAction')}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}

            {isLiveMode && onRefresh && (
              <button
                type="button"
                disabled={isRefreshing}
                onClick={onRefresh}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/18 bg-transparent px-4 py-2.5 text-sm font-semibold text-slate-100 transition-all duration-150 select-none hover:bg-white/[0.12] hover:text-white active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isRefreshing
                    ? t('dashboard.liveStates.refreshing')
                    : t('dashboard.liveStates.refresh')}
                </span>
              </button>
            )}
          </div>

          {onNavigate && (
            <nav
              aria-label={t('dashboard.header.quickActionsAria')}
              className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-3.5 text-xs font-medium text-slate-200"
            >
              {!hideFinancials && (
                <button
                  type="button"
                  onClick={() => onNavigate('billing')}
                  className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-slate-200 transition-colors hover:text-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Wallet className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                  {t('dashboard.header.quickBilling')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-slate-200 transition-colors hover:text-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Users className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                {t('dashboard.header.quickCustomers')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('technicians')}
                className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-slate-200 transition-colors hover:text-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Wrench className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                {t('dashboard.header.quickTechnicians')}
              </button>
            </nav>
          )}
        </div>

        {/* Right column: restrained translucent operational snapshot panel */}
        {metrics ? (
          <div className="rounded-2xl border border-white/15 bg-[#08172b]/65 p-4 backdrop-blur-md sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-200">
                {t('dashboard.header.pulseTitle')}
              </p>
              <span className="text-xs font-semibold text-teal-200 tabular-nums">
                {formatNumber(completionPct)}%
              </span>
            </div>

            <div className="mt-3 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] text-slate-300">
                  {t('dashboard.header.pulseCompletionLabel')}
                </span>
                <span className="text-[11px] font-medium text-slate-200 tabular-nums">
                  {t('dashboard.header.pulseCompletionSubtext', {
                    completed: formatNumber(completedJobs),
                    total: formatNumber(totalJobs),
                  })}
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-white/15"
                role="progressbar"
                aria-valuenow={completionPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('dashboard.header.pulseCompletionLabel')}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5">
              <div>
                <p className="text-[11px] text-slate-300">
                  {hideFinancials
                    ? t('dashboard.header.pulseAssignedLabel')
                    : t('dashboard.header.pulseActiveLabel')}
                </p>
                <p className="mt-0.5 text-xl font-bold text-white tabular-nums">
                  {formatNumber(hideFinancials ? totalJobs : activeJobs)}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-slate-300">
                  {hideFinancials
                    ? t('dashboard.header.pulseAppliancesLabel')
                    : t('dashboard.header.pulseDueLabel')}
                </p>
                <p
                  className={`mt-0.5 text-xl font-bold tabular-nums ${
                    !hideFinancials && (metrics.totalDue ?? 0) > 0
                      ? 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {hideFinancials
                    ? formatNumber(metrics.totalAppliances)
                    : formatCurrency(metrics.totalDue ?? 0)}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-300">
              <span className="whitespace-nowrap shrink-0">
                {t('dashboard.header.pulseCustomersLabel')}:{' '}
                <strong className="font-semibold text-white tabular-nums">
                  {formatNumber(metrics.totalCustomers)}
                </strong>
              </span>
              {!isLiveMode && (
                <span className="whitespace-nowrap font-medium text-teal-200/90">
                  {t('dashboard.header.demoPulseNote')}
                </span>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
