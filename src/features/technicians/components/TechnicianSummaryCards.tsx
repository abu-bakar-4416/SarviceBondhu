import { Briefcase, MapPin, UserCheck, Users } from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { ServiceJobRecord } from '../../service-jobs';
import type { TechnicianRecord } from '../types/technician.types';

export interface TechnicianSummaryCardsProps {
  technicians: TechnicianRecord[];
  serviceJobs: ServiceJobRecord[];
}

export function TechnicianSummaryCards({
  technicians,
  serviceJobs,
}: TechnicianSummaryCardsProps) {
  const { t, formatNumber } = useI18n();
  const totalTechnicians = technicians.length;
  const activeTechnicians = technicians.filter(
    (item) => item.accountStatus === 'Active'
  );
  const suspendedCount = totalTechnicians - activeTechnicians.length;

  const availableCount = activeTechnicians.filter(
    (item) => item.availability === 'Available'
  ).length;
  const inFieldCount = activeTechnicians.filter(
    (item) => item.availability === 'In Field'
  ).length;
  const onLeaveCount = activeTechnicians.filter(
    (item) => item.availability === 'On Leave'
  ).length;

  const activeAssignedJobs = serviceJobs.filter(
    (job) =>
      job.status !== 'Completed' &&
      job.status !== 'Cancelled' &&
      job.primaryTechnicianId !== null
  );

  const techsWithActiveJobs = new Set<string>();
  activeAssignedJobs.forEach((job) => {
    if (job.primaryTechnicianId) techsWithActiveJobs.add(job.primaryTechnicianId);
    job.supportingTechnicianIds.forEach((id) => techsWithActiveJobs.add(id));
  });

  const cards = [
    {
      id: 'total-technicians',
      label: t('techniciansModule.summary.totalTechnicians'),
      value: formatNumber(totalTechnicians),
      subtext:
        suspendedCount > 0
          ? t('techniciansModule.summary.activeWithSuspended', {
              active: formatNumber(activeTechnicians.length),
              suspended: formatNumber(suspendedCount),
            })
          : t('techniciansModule.summary.activeInShop', {
              active: formatNumber(activeTechnicians.length),
            }),
      icon: Users,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/15',
    },
    {
      id: 'available-technicians',
      label: t('techniciansModule.summary.availableTechnicians'),
      value: formatNumber(availableCount),
      subtext: t('techniciansModule.summary.readyForDispatch'),
      icon: UserCheck,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      id: 'in-field-technicians',
      label: t('techniciansModule.summary.inFieldTechnicians'),
      value: formatNumber(inFieldCount),
      subtext:
        onLeaveCount > 0
          ? t('techniciansModule.summary.onLeaveSubtext', {
              count: formatNumber(onLeaveCount),
            })
          : t('techniciansModule.summary.handlingVisits'),
      icon: MapPin,
      toneClass: 'bg-info-bg text-info-text border-info-border',
    },
    {
      id: 'active-assigned-jobs',
      label: t('techniciansModule.summary.activeAssignedJobs'),
      value: formatNumber(activeAssignedJobs.length),
      subtext:
        techsWithActiveJobs.size === 1
          ? t('techniciansModule.summary.acrossTechsSingle')
          : t('techniciansModule.summary.acrossTechsPlural', {
              count: formatNumber(techsWithActiveJobs.size),
            }),
      icon: Briefcase,
      toneClass: 'bg-warning-bg text-warning-text border-warning-border',
    },
  ];

  return (
    <section aria-label={t('techniciansModule.summary.ariaLabel')}>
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
