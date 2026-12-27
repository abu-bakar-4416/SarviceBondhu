import { CheckCircle2, Clock, History, XCircle } from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { ServiceJobRecord } from '../../service-jobs';

export interface ServiceHistorySummaryCardsProps {
  serviceJobs: ServiceJobRecord[];
  hideFinancials?: boolean;
}

export function ServiceHistorySummaryCards({
  serviceJobs,
  hideFinancials = false,
}: ServiceHistorySummaryCardsProps) {
  const { t, formatCurrency, formatNumber } = useI18n();
  const totalRecords = serviceJobs.length;
  const completedJobs = serviceJobs.filter((j) => j.status === 'Completed');
  const activeOrHoldJobs = serviceJobs.filter(
    (j) =>
      j.status === 'Pending' ||
      j.status === 'Assigned' ||
      j.status === 'In Progress' ||
      j.status === 'On Hold'
  );
  const cancelledJobs = serviceJobs.filter((j) => j.status === 'Cancelled');

  const completedBilledTotal = completedJobs.reduce(
    (sum, j) => sum + Math.max(0, j.billAmount),
    0
  );
  const settledCount = completedJobs.filter(
    (j) => j.paymentStatus === 'Paid' || j.paymentStatus === 'No Charge'
  ).length;

  const cards = [
    {
      id: 'total-history',
      label: t('serviceHistoryModule.summary.totalRecords'),
      value: formatNumber(totalRecords),
      subtext: t('serviceHistoryModule.summary.derivedLiveSubtext'),
      icon: History,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/15',
    },
    {
      id: 'completed-history',
      label: t('serviceHistoryModule.summary.completedServices'),
      value: formatNumber(completedJobs.length),
      subtext: hideFinancials
        ? t('serviceHistoryModule.summary.completedRestrictedSubtext')
        : t('serviceHistoryModule.summary.completedSubtext', {
            billedAmount: formatCurrency(completedBilledTotal),
            settledCount: formatNumber(settledCount),
          }),
      icon: CheckCircle2,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      id: 'ongoing-history',
      label: t('serviceHistoryModule.summary.ongoingAndHold'),
      value: formatNumber(activeOrHoldJobs.length),
      subtext: t('serviceHistoryModule.summary.ongoingSubtext'),
      icon: Clock,
      toneClass: 'bg-info-bg text-info-text border-info-border',
    },
    {
      id: 'cancelled-history',
      label: t('serviceHistoryModule.summary.cancelledRecords'),
      value: formatNumber(cancelledJobs.length),
      subtext: t('serviceHistoryModule.summary.cancelledSubtext'),
      icon: XCircle,
      toneClass: 'bg-danger-bg text-danger-text border-danger-border',
    },
  ];

  return (
    <section aria-label={t('serviceHistoryModule.summary.ariaLabel')}>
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
