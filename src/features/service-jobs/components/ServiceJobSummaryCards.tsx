import {
  CheckCircle2,
  Clock,
  PauseCircle,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type {
  ServiceJobRecord,
  ServiceJobStatus,
} from '../types/serviceJob.types';
import { getServiceJobStatusLabel } from '../utils/serviceJobL10n';

export interface ServiceJobSummaryCardsProps {
  jobs: ServiceJobRecord[];
  activeStatusFilter: 'All' | ServiceJobStatus;
  onSelectStatusFilter: (status: 'All' | ServiceJobStatus) => void;
}

export function ServiceJobSummaryCards({
  jobs,
  activeStatusFilter,
  onSelectStatusFilter,
}: ServiceJobSummaryCardsProps) {
  const { t, formatNumber } = useI18n();
  const countByStatus = (status: ServiceJobStatus) =>
    jobs.filter((job) => job.status === status).length;

  const urgentPendingCount = jobs.filter(
    (job) => job.status === 'Pending' && job.priority === 'Urgent'
  ).length;

  const cards = [
    {
      status: 'Pending' as const,
      label: getServiceJobStatusLabel('Pending', t),
      count: countByStatus('Pending'),
      subtext:
        urgentPendingCount > 0
          ? t('serviceJobsModule.summary.urgentCount', {
              count: formatNumber(urgentPendingCount),
            })
          : t('serviceJobsModule.summary.subtexts.pending'),
      icon: Clock,
      toneClass: 'bg-warning-bg text-warning-text border-warning-border',
    },
    {
      status: 'Assigned' as const,
      label: getServiceJobStatusLabel('Assigned', t),
      count: countByStatus('Assigned'),
      subtext: t('serviceJobsModule.summary.subtexts.assigned'),
      icon: UserCheck,
      toneClass: 'bg-info-bg text-info-text border-info-border',
    },
    {
      status: 'In Progress' as const,
      label: getServiceJobStatusLabel('In Progress', t),
      count: countByStatus('In Progress'),
      subtext: t('serviceJobsModule.summary.subtexts.inProgress'),
      icon: Wrench,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/20',
    },
    {
      status: 'On Hold' as const,
      label: getServiceJobStatusLabel('On Hold', t),
      count: countByStatus('On Hold'),
      subtext: t('serviceJobsModule.summary.subtexts.onHold'),
      icon: PauseCircle,
      toneClass: 'bg-warning-bg text-warning-text border-warning-border',
    },
    {
      status: 'Completed' as const,
      label: getServiceJobStatusLabel('Completed', t),
      count: countByStatus('Completed'),
      subtext: t('serviceJobsModule.summary.subtexts.completed'),
      icon: CheckCircle2,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      status: 'Cancelled' as const,
      label: getServiceJobStatusLabel('Cancelled', t),
      count: countByStatus('Cancelled'),
      subtext: t('serviceJobsModule.summary.subtexts.cancelled'),
      icon: XCircle,
      toneClass: 'bg-danger-bg text-danger-text border-danger-border',
    },
  ];

  return (
    <section aria-label={t('serviceJobsModule.summary.ariaLabel')}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {cards.map((item) => {
          const Icon = item.icon;
          const isSelected = activeStatusFilter === item.status;

          return (
            <button
              key={item.status}
              type="button"
              onClick={() =>
                onSelectStatusFilter(isSelected ? 'All' : item.status)
              }
              aria-pressed={isSelected}
              className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 rounded-xl"
            >
              <Card
                className={cn(
                  'h-full p-4 transition-all duration-150 hover:border-border-strong',
                  isSelected &&
                    'border-primary-600 ring-2 ring-primary-600/15 bg-primary-50/30'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium leading-4 text-text-secondary">
                    {item.label}
                  </p>
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                      item.toneClass
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="h-3.5 w-3.5 stroke-[1.75]" />
                  </span>
                </div>

                <p className="mt-2.5 text-2xl font-bold leading-7 tracking-tight text-text-primary tabular-nums">
                  {formatNumber(item.count)}
                </p>

                <p className="mt-1 truncate text-[11px] leading-4 text-text-muted">
                  {item.subtext}
                </p>
              </Card>
            </button>
          );
        })}
      </div>
    </section>
  );
}
