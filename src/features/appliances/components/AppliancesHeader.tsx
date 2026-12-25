import { Plus } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useI18n } from '../../../i18n';

export interface AppliancesHeaderProps {
  totalCount: number;
  onAddApplianceClick: () => void;
  isLiveMode?: boolean;
  shopName?: string;
  canManageAppliances?: boolean;
}

export function AppliancesHeader({
  totalCount,
  onAddApplianceClick,
  isLiveMode = false,
  shopName,
  canManageAppliances = true,
}: AppliancesHeaderProps) {
  const { t, formatNumber } = useI18n();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('appliancesModule.header.title')}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            {t('appliancesModule.header.count', {
              count: formatNumber(totalCount),
            })}
          </Badge>
          {isLiveMode ? (
            <Badge variant="success" dot>
              {shopName
                ? `${shopName} · ${t('appliancesModule.live.syncedBadge')}`
                : t('appliancesModule.live.syncedBadge')}
            </Badge>
          ) : (
            <Badge variant="info" dot>
              {t('appliancesModule.header.demoBadge')}
            </Badge>
          )}
        </div>

        <p className="text-sm leading-5 text-text-secondary">
          {t('appliancesModule.header.subtitle')}
        </p>
      </div>

      {canManageAppliances && (
        <div className="flex shrink-0 items-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onAddApplianceClick}
          >
            {t('appliancesModule.header.addButton')}
          </Button>
        </div>
      )}
    </div>
  );
}
