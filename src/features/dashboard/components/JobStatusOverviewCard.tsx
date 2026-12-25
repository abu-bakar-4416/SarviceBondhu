import { Badge, Card, type BadgeVariant } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { JobStatus, JobStatusCount } from '../types/dashboard.types';
import { getJobStatusLabel } from '../utils/dashboardL10n';

export interface JobStatusOverviewCardProps {
  items: JobStatusCount[];
}

const statusBadgeMap: Record<JobStatus, BadgeVariant> = {
  Pending: 'warning',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'neutral',
  Completed: 'success',
  Cancelled: 'danger',
};

const barSegmentColorMap: Record<JobStatus, string> = {
  Pending: 'bg-amber-500',
  Assigned: 'bg-sky-500',
  'In Progress': 'bg-primary-600',
  'On Hold': 'bg-slate-400',
  Completed: 'bg-emerald-600',
  Cancelled: 'bg-rose-500',
};

export function JobStatusOverviewCard({ items }: JobStatusOverviewCardProps) {
  const { t, formatNumber } = useI18n();
  const totalJobs = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-[22px] text-text-primary">
            {t('dashboard.statusOverview.title')}
          </h3>
          <p className="mt-0.5 text-xs text-text-muted">
            {t('dashboard.statusOverview.subtitle', {
              total: formatNumber(totalJobs),
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.map((item) => {
            const label = getJobStatusLabel(item.status, t);
            return (
              <Badge key={item.status} variant={statusBadgeMap[item.status]} dot>
                <span>{label}:</span>
                <span className="font-semibold tabular-nums">
                  {formatNumber(item.count)}
                </span>
              </Badge>
            );
          })}
        </div>
      </div>

      {/* Subtle proportional status bar */}
      <div
        className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-subtle"
        role="img"
        aria-label={t('dashboard.statusOverview.barAriaLabel')}
      >
        {items.map((item) => {
          if (item.count === 0 || totalJobs === 0) return null;
          const widthPercent = (item.count / totalJobs) * 100;
          const label = getJobStatusLabel(item.status, t);

          return (
            <div
              key={item.status}
              style={{ width: `${widthPercent}%` }}
              title={`${label}: ${formatNumber(item.count)}`}
              className={cn(
                'h-full border-r border-surface last:border-r-0',
                barSegmentColorMap[item.status]
              )}
            />
          );
        })}
      </div>
    </Card>
  );
}
