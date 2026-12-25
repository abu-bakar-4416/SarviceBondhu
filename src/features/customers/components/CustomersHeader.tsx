import { Plus } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import { useI18n } from '../../../i18n';

export interface CustomersHeaderProps {
  totalCount: number;
  onAddCustomerClick: () => void;
  isLiveMode?: boolean;
  shopName?: string;
  canCreateCustomer?: boolean;
}

export function CustomersHeader({
  totalCount,
  onAddCustomerClick,
  isLiveMode = false,
  shopName,
  canCreateCustomer = true,
}: CustomersHeaderProps) {
  const { locale, t, formatNumber } = useI18n();
  const formattedCount = formatNumber(totalCount);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
            {t('customers.header.title')}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            {locale === 'en' && totalCount === 1
              ? '1 customer'
              : t('customers.header.countBadge', { count: formattedCount })}
          </Badge>
          {isLiveMode ? (
            <Badge variant="success" dot>
              {shopName
                ? `${shopName} · ${t('customers.live.syncedBadge')}`
                : t('customers.live.syncedBadge')}
            </Badge>
          ) : (
            <Badge variant="info" dot>
              {t('app.demoDataBadge')}
            </Badge>
          )}
        </div>

        <p className="text-sm leading-5 text-text-secondary">
          {t('customers.header.subtitle')}
        </p>
      </div>

      {canCreateCustomer && (
        <div className="flex shrink-0 items-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onAddCustomerClick}
          >
            {t('customers.header.addCustomerButton')}
          </Button>
        </div>
      )}
    </div>
  );
}
