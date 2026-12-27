import { AlertCircle, Banknote, Clock, Receipt } from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { ServiceJobRecord } from '../../service-jobs';
import type { LiveJobFinancialSummary } from '../services/billingApi';
import type { PaymentRecord } from '../types/billing.types';
import { computeBillingSummary } from '../utils/billingHelpers';

export interface BillingSummaryCardsProps {
  serviceJobs: ServiceJobRecord[];
  payments: PaymentRecord[];
  liveFinancialSummaries?: LiveJobFinancialSummary[];
}

export function BillingSummaryCards({
  serviceJobs,
  payments,
  liveFinancialSummaries,
}: BillingSummaryCardsProps) {
  const { t, formatCurrency, formatNumber } = useI18n();

  const summary = liveFinancialSummaries
    ? (() => {
        const activeRows = liveFinancialSummaries.filter(
          (row) => row.job_status !== 'Cancelled'
        );
        const totalBilled = activeRows.reduce(
          (sum, row) => sum + Number(row.effective_final_bill ?? 0),
          0
        );
        const totalCollected = activeRows.reduce(
          (sum, row) => sum + Number(row.total_paid ?? 0),
          0
        );
        const outstandingRows = activeRows.filter(
          (row) => Number(row.due_amount ?? 0) > 0
        );
        const outstandingDue = outstandingRows.reduce(
          (sum, row) => sum + Number(row.due_amount ?? 0),
          0
        );
        const partialJobsCount = activeRows.filter(
          (row) =>
            row.job_payment_status === 'Partial' ||
            row.job_payment_status === 'Advance Collected'
        ).length;
        const unpaidJobsCount = activeRows.filter(
          (row) => row.job_payment_status === 'Unpaid'
        ).length;
        const paidJobsCount = activeRows.filter(
          (row) => row.job_payment_status === 'Paid'
        ).length;
        const noChargeJobsCount = activeRows.filter(
          (row) => row.job_payment_status === 'No Charge'
        ).length;
        const billableJobsCount = activeRows.filter(
          (row) => Number(row.effective_final_bill ?? 0) > 0
        ).length;
        const validPaymentsCount = payments.filter(
          (p) => p.status === 'Valid'
        ).length;

        return {
          totalBilled,
          totalCollected,
          outstandingDue,
          outstandingCount: outstandingRows.length,
          partialJobsCount,
          unpaidJobsCount,
          paidJobsCount,
          noChargeJobsCount,
          billableJobsCount,
          validPaymentsCount,
        };
      })()
    : (() => {
        const demoSummary = computeBillingSummary(serviceJobs, payments);
        const billableJobsCount = serviceJobs.filter(
          (j) => j.status !== 'Cancelled' && j.billAmount > 0
        ).length;
        return {
          totalBilled: demoSummary.totalBilled,
          totalCollected: demoSummary.totalCollected,
          outstandingDue: demoSummary.outstandingDue,
          outstandingCount: demoSummary.outstandingJobs.length,
          partialJobsCount: demoSummary.partialJobsCount,
          unpaidJobsCount: demoSummary.unpaidJobsCount,
          paidJobsCount: demoSummary.paidJobsCount,
          noChargeJobsCount: demoSummary.noChargeJobsCount,
          billableJobsCount,
          validPaymentsCount: demoSummary.validPaymentsCount,
        };
      })();

  const cards = [
    {
      id: 'total-billed',
      label: t('billingModule.summary.totalBilled'),
      value: formatCurrency(summary.totalBilled),
      subtext: t('billingModule.summary.totalBilledSubtext', {
        billedCount: formatNumber(summary.billableJobsCount),
        noChargeCount: formatNumber(summary.noChargeJobsCount),
      }),
      icon: Receipt,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/15',
    },
    {
      id: 'total-collected',
      label: t('billingModule.summary.totalCollected'),
      value: formatCurrency(summary.totalCollected),
      subtext:
        summary.validPaymentsCount === 1
          ? t('billingModule.summary.totalCollectedSingle')
          : t('billingModule.summary.totalCollectedPlural', {
              count: formatNumber(summary.validPaymentsCount),
            }),
      icon: Banknote,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      id: 'outstanding-due',
      label: t('billingModule.summary.outstandingDue'),
      value: formatCurrency(summary.outstandingDue),
      subtext:
        summary.outstandingCount === 1
          ? t('billingModule.summary.outstandingSingle')
          : t('billingModule.summary.outstandingPlural', {
              count: formatNumber(summary.outstandingCount),
            }),
      icon: AlertCircle,
      toneClass: 'bg-danger-bg text-danger-text border-danger-border',
    },
    {
      id: 'partial-unpaid',
      label: t('billingModule.summary.unpaidAndPartial'),
      value: formatNumber(summary.partialJobsCount + summary.unpaidJobsCount),
      subtext: t('billingModule.summary.unpaidAndPartialSubtext', {
        partial: formatNumber(summary.partialJobsCount),
        unpaid: formatNumber(summary.unpaidJobsCount),
        paid: formatNumber(summary.paidJobsCount),
      }),
      icon: Clock,
      toneClass: 'bg-warning-bg text-warning-text border-warning-border',
    },
  ];

  return (
    <section aria-label={t('billingModule.summary.ariaLabel')}>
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
