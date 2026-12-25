import { ArrowRight, MapPin } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  type BadgeVariant,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type {
  TechnicianAvailability,
  TechnicianOverviewItem,
} from '../types/dashboard.types';
import {
  getApplianceCategoryLabel,
  getTechnicianAvailabilityLabel,
} from '../utils/dashboardL10n';

export interface TechnicianOverviewCardProps {
  technicians: TechnicianOverviewItem[];
  onViewTechnicians: () => void;
}

const availabilityVariantMap: Record<TechnicianAvailability, BadgeVariant> = {
  'In Field': 'info',
  Available: 'success',
  'On Leave': 'warning',
};

export function TechnicianOverviewCard({
  technicians,
  onViewTechnicians,
}: TechnicianOverviewCardProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card padded={false}>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>{t('dashboard.technicians.title')}</CardTitle>
          <CardDescription>
            {t('dashboard.technicians.subtitle')}
          </CardDescription>
        </div>

        <Button
          variant="ghost"
          size="sm"
          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onViewTechnicians}
          className="shrink-0"
        >
          {t('dashboard.technicians.viewTeam')}
        </Button>
      </CardHeader>

      <CardContent className="divide-y divide-subtle p-0 sm:p-0">
        {technicians.length === 0 ? (
          <div className="px-5 py-6 text-center">
            <p className="text-sm font-medium text-text-primary">
              {t('dashboard.technicians.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('dashboard.technicians.emptyDescription')}
            </p>
          </div>
        ) : (
          technicians.map((tech) => (
            <div key={tech.id} className="space-y-2 px-5 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {tech.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-text-muted">
                    {tech.currentArea ? (
                      <>
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{tech.currentArea}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    ) : null}
                    <span className="tabular-nums">
                      {t('dashboard.technicians.activeCount', {
                        count: formatNumber(tech.activeJobsCount),
                      })}
                    </span>
                  </p>
                </div>

                <Badge variant={availabilityVariantMap[tech.availability]} dot>
                  {getTechnicianAvailabilityLabel(tech.availability, t)}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  {tech.specializations.map((spec) => (
                    <Badge key={spec} variant="neutral" pill={false}>
                      {getApplianceCategoryLabel(spec, t)}
                    </Badge>
                  ))}
                </div>

                <span className="text-[11px] text-text-muted tabular-nums">
                  {t('dashboard.technicians.completedThisMonth', {
                    count: formatNumber(tech.completedThisMonth),
                  })}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
