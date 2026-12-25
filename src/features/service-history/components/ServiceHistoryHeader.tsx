import { History, RotateCcw } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useI18n } from '../../../i18n';

export interface ServiceHistoryHeaderProps {
  totalCount: number;
  isLiveMode?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function ServiceHistoryHeader({
  totalCount,
  isLiveMode = false,
  onRefresh,
  isRefreshing = false,
}: ServiceHistoryHeaderProps) {
  const { t, formatNumber } = useI18n();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('serviceHistoryModule.header.title')}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            <History className="h-3 w-3" aria-hidden="true" />
            {totalCount === 1
              ? t('serviceHistoryModule.header.countSingle')
              : t('serviceHistoryModule.header.countPlural', {
                  count: formatNumber(totalCount),
                })}
          </Badge>
          <Badge variant={isLiveMode ? 'success' : 'info'} dot>
            {isLiveMode
              ? t('serviceHistoryModule.live.syncedBadge')
              : t('serviceHistoryModule.header.demoBadge')}
          </Badge>
        </div>

        <p className="text-sm leading-5 text-text-secondary">
          {t('serviceHistoryModule.header.subtitle')}
        </p>
      </div>

      {isLiveMode && onRefresh && (
        <div className="shrink-0">
          <Button
            variant="secondary"
            size="md"
            disabled={isRefreshing}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onRefresh}
          >
            {isRefreshing
              ? t('serviceHistoryModule.live.refreshing')
              : t('serviceHistoryModule.live.refreshButton')}
          </Button>
        </div>
      )}
    </div>
  );
}
