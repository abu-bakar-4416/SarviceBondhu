import { Plus, RotateCcw } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useI18n } from '../../../i18n';

export interface TechniciansHeaderProps {
  totalCount: number;
  onAddTechnicianClick: () => void;
  isLiveMode?: boolean;
  canManageStaff?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function TechniciansHeader({
  totalCount,
  onAddTechnicianClick,
  isLiveMode = false,
  canManageStaff = true,
  onRefresh,
  isRefreshing = false,
}: TechniciansHeaderProps) {
  const { t, formatNumber } = useI18n();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('techniciansModule.header.title')}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            {totalCount === 1
              ? t('techniciansModule.header.countSingle')
              : t('techniciansModule.header.countPlural', {
                  count: formatNumber(totalCount),
                })}
          </Badge>
          <Badge variant={isLiveMode ? 'success' : 'info'} dot>
            {isLiveMode
              ? t('techniciansModule.live.syncedBadge')
              : t('techniciansModule.header.demoBadge')}
          </Badge>
        </div>

        <p className="text-sm leading-5 text-text-secondary">
          {t('techniciansModule.header.subtitle')}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {isLiveMode && onRefresh && (
          <Button
            variant="secondary"
            size="md"
            leftIcon={
              <RotateCcw
                className={isRefreshing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                aria-hidden="true"
              />
            }
            disabled={isRefreshing}
            onClick={onRefresh}
          >
            {isRefreshing
              ? t('techniciansModule.live.refreshing')
              : t('techniciansModule.live.refreshButton')}
          </Button>
        )}
        {canManageStaff && (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onAddTechnicianClick}
          >
            {isLiveMode
              ? t('techniciansModule.live.inviteButton')
              : t('techniciansModule.header.addButton')}
          </Button>
        )}
      </div>
    </div>
  );
}
