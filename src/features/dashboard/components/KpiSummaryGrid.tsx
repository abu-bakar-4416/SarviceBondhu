import type { LucideIcon } from 'lucide-react';
import {
  AlertCircle,
  Banknote,
  Briefcase,
  CheckCircle2,
  Clock,
  Users,
} from 'lucide-react';
import { Card } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { DashboardKpiMetric } from '../types/dashboard.types';

export interface KpiSummaryGridProps {
  metrics: DashboardKpiMetric[];
}

const metricIconMap: Record<DashboardKpiMetric['id'], LucideIcon> = {
  'todays-jobs': Briefcase,
  'active-jobs': Clock,
  'monthly-collection': Banknote,
  'total-due': AlertCircle,
  'assigned-customers': Users,
  'completed-jobs': CheckCircle2,
};

const iconToneClasses: Record<DashboardKpiMetric['tone'], string> = {
  primary: 'bg-primary-50 text-primary-600 border-primary-600/15',
  info: 'bg-info-bg text-info-text border-info-border',
  success: 'bg-success-bg text-success-text border-success-border',
  danger: 'bg-danger-bg text-danger-text border-danger-border',
};

export function KpiSummaryGrid({ metrics }: KpiSummaryGridProps) {
  const { t } = useTranslation();

  return (
    <section aria-label={t('dashboard.kpis.ariaLabel')}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {metrics.map((metric, index) => {
          const Icon = metricIconMap[metric.id];

          return (
            <Card key={metric.id} className="sb-card-hover sb-rise-in group relative overflow-hidden p-4 sm:p-5" style={{ animationDelay: `${Math.min(index, 3) * 45}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <p className="min-h-10 text-[13px] font-medium leading-5 text-text-secondary sm:min-h-0">
                  {metric.label}
                </p>
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-xs transition-transform duration-200 group-hover:scale-105',
                    iconToneClasses[metric.tone]
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4 stroke-[1.75]" />
                </span>
              </div>

              <p className="mt-3 break-words text-[22px] font-bold leading-8 tracking-tight text-text-primary tabular-nums sm:text-[26px]">
                {metric.value}
              </p>

              <p className="mt-1.5 text-xs leading-5 text-text-muted">
                {metric.subtext}
              </p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
