import { Calendar, Plus, RefreshCw } from 'lucide-react';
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
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('dashboard.header.welcome', { shopName: business.shopName })}
          </h2>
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

        <p className="text-sm leading-5 text-text-secondary">
          {business.summaryNote}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            {business.dateLabel}
          </span>
          {business.cityLabel ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{business.cityLabel}</span>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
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
