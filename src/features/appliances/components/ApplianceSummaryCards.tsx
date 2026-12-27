import { AlertTriangle, ShieldAlert, ShieldCheck, Tv } from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { ApplianceRecord } from '../types/appliance.types';
import {
  getApplianceAttentionStatus,
  getApplianceWarrantyStatus,
  isWarrantyExpiringSoon,
} from '../utils/applianceHelpers';

export interface ApplianceSummaryCardsProps {
  appliances: ApplianceRecord[];
}

export function ApplianceSummaryCards({ appliances }: ApplianceSummaryCardsProps) {
  const { t, formatNumber } = useI18n();
  const totalAppliances = appliances.length;
  const underWarrantyCount = appliances.filter(
    (a) => getApplianceWarrantyStatus(a) === 'Under Warranty'
  ).length;
  const outOfWarrantyCount = totalAppliances - underWarrantyCount;
  const expiringSoonCount = appliances.filter((a) =>
    isWarrantyExpiringSoon(a)
  ).length;
  const requiringAttentionCount = appliances.filter(
    (a) => getApplianceAttentionStatus(a) === 'Needs Attention'
  ).length;
  const distinctBrandsCount = new Set(appliances.map((a) => a.brand)).size;

  const cards = [
    {
      id: 'total-appliances',
      label: t('appliancesModule.summary.totalAppliances'),
      value: formatNumber(totalAppliances),
      subtext: t('appliancesModule.summary.acrossBrands', {
        count: formatNumber(distinctBrandsCount),
      }),
      icon: Tv,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/15',
    },
    {
      id: 'under-warranty',
      label: t('appliancesModule.summary.underWarranty'),
      value: formatNumber(underWarrantyCount),
      subtext:
        expiringSoonCount > 0
          ? t('appliancesModule.summary.expiringSoon', {
              count: formatNumber(expiringSoonCount),
            })
          : t('appliancesModule.summary.activeCoverage'),
      icon: ShieldCheck,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      id: 'out-of-warranty',
      label: t('appliancesModule.summary.outOfWarranty'),
      value: formatNumber(outOfWarrantyCount),
      subtext: t('appliancesModule.summary.paidServicingApplies'),
      icon: ShieldAlert,
      toneClass: 'bg-subtle text-text-secondary border-border-default',
    },
    {
      id: 'requiring-attention',
      label: t('appliancesModule.summary.requiringAttention'),
      value: formatNumber(requiringAttentionCount),
      subtext: t('appliancesModule.summary.attentionSubtitle'),
      icon: AlertTriangle,
      toneClass: 'bg-warning-bg text-warning-text border-warning-border',
    },
  ];

  return (
    <section aria-label={t('appliancesModule.summary.ariaLabel')}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.id} className="sb-card-hover sb-rise-in p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-medium leading-5 text-text-secondary">
                  {item.label}
                </p>
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                    item.toneClass
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4 stroke-[1.75]" />
                </span>
              </div>

              <p className="mt-3 break-words text-[22px] font-bold leading-8 tracking-tight text-text-primary tabular-nums sm:text-[26px]">
                {item.value}
              </p>

              <p className="mt-1.5 text-xs leading-4 text-text-muted tabular-nums">
                {item.subtext}
              </p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
