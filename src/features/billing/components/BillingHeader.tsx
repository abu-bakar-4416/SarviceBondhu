import { Calendar, FilePlus2, Plus, RotateCcw } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useI18n } from '../../../i18n';

export interface BillingHeaderProps {
  eligibleDueJobsCount: number;
  onRecordPaymentClick: () => void;
  isLiveMode?: boolean;
  canManageBills?: boolean;
  canRecordPayment?: boolean;
  editableBillsCount?: number;
  onManageBillClick?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function BillingHeader({
  eligibleDueJobsCount,
  onRecordPaymentClick,
  isLiveMode = false,
  canManageBills = false,
  canRecordPayment = true,
  editableBillsCount = 0,
  onManageBillClick,
  onRefresh,
  isRefreshing = false,
}: BillingHeaderProps) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('billingModule.header.title')}
          </h2>
          {!isLiveMode && (
            <Badge variant="neutral" className="tabular-nums">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {t('billingModule.header.periodBadge')}
            </Badge>
          )}
          <Badge variant={isLiveMode ? 'success' : 'info'} dot>
            {isLiveMode
              ? t('billingModule.live.syncedBadge')
              : t('billingModule.header.demoBadge')}
          </Badge>
        </div>

        <p className="text-sm leading-5 text-text-secondary">
          {t('billingModule.header.subtitle')}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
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
              ? t('billingModule.live.refreshing')
              : t('billingModule.live.refreshButton')}
          </Button>
        )}

        {isLiveMode && canManageBills && onManageBillClick && (
          <Button
            variant="secondary"
            size="md"
            disabled={editableBillsCount === 0}
            leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
            onClick={onManageBillClick}
          >
            {t('billingModule.live.manageBillButton')}
          </Button>
        )}

        {canRecordPayment && (
          <Button
            variant="primary"
            size="md"
            disabled={eligibleDueJobsCount === 0}
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onRecordPaymentClick}
          >
            {t('billingModule.header.recordPaymentButton')}
          </Button>
        )}
      </div>
    </div>
  );
}
