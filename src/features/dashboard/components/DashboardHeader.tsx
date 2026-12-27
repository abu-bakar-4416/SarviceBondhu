import { Calendar, Plus, RefreshCw, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import type { DashboardBusinessInfo } from '../types/dashboard.types';

export interface DashboardHeaderProps {
  business: DashboardBusinessInfo;
  onNewJobClick: () => void;
  isLiveMode?: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  canCreateJob?: boolean;
}

export function DashboardHeader({
  business,
  onNewJobClick,
  isLiveMode = false,
  isRefreshing = false,
  onRefresh,
  canCreateJob = true,
}: DashboardHeaderProps) {
  const { t } = useTranslation();

  return (
    <div className="sb-rise-in relative overflow-hidden rounded-3xl border border-primary-900/10 bg-[linear-gradient(135deg,#0b1f3a_0%,#12366b_58%,#0f766e_135%)] p-5 text-white shadow-[0_24px_55px_-32px_rgba(8,20,38,0.75)] sm:p-6 lg:flex-row lg:items-start lg:justify-between flex flex-col gap-5">
      <div className="sb-hero-glow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-accent-500/25 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-primary-500/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:36px_36px] [mask-image:linear-gradient(to_right,black,transparent_78%)]" aria-hidden="true" />
      <div className="relative min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-white sm:text-[28px] sm:leading-9">
            {t('dashboard.header.welcome', { shopName: business.shopName })}
          </h1>
          {isLiveMode ? (
            <Badge variant="success" dot>
              {t('app.liveSyncedBadge')}
            </Badge>
          ) : (
            <Badge variant="info" dot>
              {t('app.demoDataBadge')}
            </Badge>
          )}
        </div>

        <p className="max-w-2xl text-sm leading-6 text-slate-200">
          {business.summaryNote}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-medium text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            {business.dateLabel}
          </span>
          {business.cityLabel ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{business.cityLabel}</span>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2 pt-3" aria-label={t('dashboard.header.valuePropsAria')}>
          {[Wrench, ShieldCheck, Sparkles].map((Icon, index) => (
            <span key={index} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-sm">
              <Icon className="h-3.5 w-3.5 text-teal-200" aria-hidden="true" />
              {t((['dashboard.header.valueJobs','dashboard.header.valueWarranty','dashboard.header.valueBilling'] as const)[index])}
            </span>
          ))}
        </div>
      </div>

      <div className="relative flex shrink-0 flex-wrap items-center gap-2.5">
        {isLiveMode && onRefresh && (
          <Button
            variant="secondary"
            size="md"
            disabled={isRefreshing}
            onClick={onRefresh}
            leftIcon={
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            }
          >
            {isRefreshing
              ? t('dashboard.liveStates.refreshing')
              : t('dashboard.liveStates.refresh')}
          </Button>
        )}

        {canCreateJob && (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onNewJobClick}
          >
            {t('topbar.newJobButton')}
          </Button>
        )}
      </div>
    </div>
  );
}
