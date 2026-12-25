import {
  Briefcase,
  Calendar,
  Eye,
  Phone,
  Plus,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { ApplianceRecord } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import type { CustomerRecord } from '../../customers';
import type { TechnicianOverviewItem } from '../../dashboard';
import {
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../types/serviceJob.types';
import { resolveJobEntities } from '../utils/serviceJobHelpers';
import {
  formatScheduledTimeLocalized,
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
} from '../utils/serviceJobL10n';

export interface ServiceJobsListSectionProps {
  jobs: ServiceJobRecord[];
  totalJobsCount: number;
  customerMap: Map<string, CustomerRecord>;
  applianceMap: Map<string, ApplianceRecord>;
  technicianMap: Map<string, TechnicianOverviewItem>;
  isLoading?: boolean;
  hideFinancials?: boolean;
  canCreateJob?: boolean;
  onSelectJob: (job: ServiceJobRecord) => void;
  onClearFilters: () => void;
  onNewJobClick: () => void;
}

function ServiceJobsSkeleton({ ariaLabel }: { ariaLabel: string }) {
  return (
    <Card
      className="space-y-3 p-5"
      aria-busy="true"
      aria-label={ariaLabel}
    >
      {[1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="h-12 w-full animate-pulse rounded-lg bg-subtle"
        />
      ))}
    </Card>
  );
}

export function ServiceJobsListSection({
  jobs,
  totalJobsCount,
  customerMap,
  applianceMap,
  technicianMap,
  isLoading = false,
  hideFinancials = false,
  canCreateJob = true,
  onSelectJob,
  onClearFilters,
  onNewJobClick,
}: ServiceJobsListSectionProps) {
  const { locale, t, formatCurrency, formatDate, formatNumber, formatPhone } =
    useI18n();

  if (isLoading) {
    return (
      <ServiceJobsSkeleton
        ariaLabel={t('serviceJobsModule.list.loadingAria')}
      />
    );
  }

  const isRegistryEmpty = totalJobsCount === 0;
  const isNoMatches = totalJobsCount > 0 && jobs.length === 0;
  const tableColSpan = hideFinancials ? 8 : 10;

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table aria-label={t('serviceJobsModule.list.tableAria')}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('serviceJobsModule.list.columns.jobId')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.customer')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.appliance')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.serviceIssue')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.technician')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.scheduled')}</TableHead>
              <TableHead>{t('serviceJobsModule.list.columns.jobStatus')}</TableHead>
              {!hideFinancials && (
                <>
                  <TableHead className="text-right">
                    {t('serviceJobsModule.list.columns.bill')}
                  </TableHead>
                  <TableHead>{t('serviceJobsModule.list.columns.payment')}</TableHead>
                </>
              )}
              <TableHead className="text-right">
                {t('serviceJobsModule.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isRegistryEmpty ? (
              <TableEmpty
                colSpan={tableColSpan}
                title={t('serviceJobsModule.list.emptyTitle')}
                description={t('serviceJobsModule.list.emptyDescription')}
                action={
                  canCreateJob ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={onNewJobClick}
                    >
                      {t('serviceJobsModule.header.newJobButton')}
                    </Button>
                  ) : undefined
                }
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={tableColSpan}
                title={t('serviceJobsModule.list.noMatchesTitle')}
                description={t('serviceJobsModule.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('serviceJobsModule.filters.clearFilters')}
                  </Button>
                }
              />
            ) : (
              jobs.map((job) => {
                const {
                  customer,
                  appliance,
                  primaryTechnician,
                  supportingTechnicians,
                } = resolveJobEntities(
                  job,
                  customerMap,
                  applianceMap,
                  technicianMap
                );

                return (
                  <TableRow
                    key={job.id}
                    onClick={() => onSelectJob(job)}
                    className={cn(
                      'cursor-pointer',
                      job.status === 'Cancelled' && 'opacity-75'
                    )}
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-1">
                        <span className="font-semibold text-text-primary tabular-nums">
                          {job.jobNumber}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {job.priority === 'Urgent' && (
                            <Badge variant="danger" pill={false}>
                              {t('serviceJobsModule.list.urgentBadge')}
                            </Badge>
                          )}
                          {job.followUpOfJobNumber && (
                            <Badge variant="info" pill={false}>
                              {t('serviceJobsModule.list.followUpBadge')}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[160px] max-w-[210px]">
                        <p className="font-semibold text-text-primary truncate">
                          {customer
                            ? customer.name
                            : t('serviceJobsModule.list.unknownCustomer')}
                        </p>
                        {customer && (
                          <a
                            href={toBdTelHref(customer.phone)}
                            onClick={(event) => event.stopPropagation()}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline tabular-nums"
                          >
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {formatPhone(customer.phone)}
                          </a>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[155px] max-w-[210px]">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="neutral" pill={false}>
                            {appliance
                              ? getApplianceTypeLabel(appliance.applianceType, t)
                              : t('serviceJobsModule.list.unitFallback')}
                          </Badge>
                          {appliance && (
                            <span className="text-[11px] font-medium text-text-muted tabular-nums">
                              {appliance.applianceCode}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-text-secondary">
                          {appliance
                            ? `${appliance.brand} ${appliance.model}`
                            : t('serviceJobsModule.list.applianceUnavailable')}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[180px] max-w-[240px]">
                        <p className="text-xs font-semibold text-text-primary">
                          {getServiceTypeLabel(job.serviceType, t)}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">
                          {job.issueSummary}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      {primaryTechnician ? (
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-text-primary">
                            {primaryTechnician.name}
                          </p>
                          <p className="text-[11px] text-text-muted">
                            {supportingTechnicians.length > 0
                              ? t('serviceJobsModule.list.primaryWithSupporting', {
                                  count: formatNumber(supportingTechnicians.length),
                                })
                              : t('serviceJobsModule.list.primaryLabel')}
                          </p>
                        </div>
                      ) : (
                        <Badge variant="neutral">
                          {t('serviceJobsModule.list.unassigned')}
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-0.5 text-xs">
                        <p className="font-medium text-text-primary tabular-nums">
                          {formatDate(job.scheduledDate)}
                        </p>
                        <p className="text-[11px] text-text-muted tabular-nums">
                          {formatScheduledTimeLocalized(
                            job.scheduledTime,
                            t,
                            locale
                          )}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                        {getServiceJobStatusLabel(job.status, t)}
                      </Badge>
                    </TableCell>

                    {!hideFinancials && (
                      <>
                        <TableCell className="text-right whitespace-nowrap font-semibold text-text-primary tabular-nums">
                          {formatCurrency(job.billAmount)}
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <Badge
                            variant={PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]}
                          >
                            {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                          </Badge>
                        </TableCell>
                      </>
                    )}

                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('serviceJobsModule.list.detailsAria', {
                          jobNumber: job.jobNumber,
                        })}
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectJob(job);
                        }}
                      >
                        {t('serviceJobsModule.list.detailsButton')}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Compact Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {isRegistryEmpty ? (
          <Card className="px-5 py-10 text-center">
            <Briefcase
              className="mx-auto h-8 w-8 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('serviceJobsModule.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('serviceJobsModule.list.mobileEmptyDescription')}
            </p>
            {canCreateJob && (
              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={onNewJobClick}
                >
                  {t('serviceJobsModule.header.newJobButton')}
                </Button>
              </div>
            )}
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('serviceJobsModule.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('serviceJobsModule.list.mobileNoMatchesDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('serviceJobsModule.filters.clearFilters')}
              </Button>
            </div>
          </Card>
        ) : (
          jobs.map((job) => {
            const {
              customer,
              appliance,
              primaryTechnician,
              supportingTechnicians,
            } = resolveJobEntities(
              job,
              customerMap,
              applianceMap,
              technicianMap
            );

            return (
              <Card
                key={job.id}
                className={cn(
                  'space-y-3 p-4',
                  job.status === 'Cancelled' && 'opacity-80'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-text-primary tabular-nums">
                        {job.jobNumber}
                      </span>
                      {job.priority === 'Urgent' && (
                        <Badge variant="danger" pill={false}>
                          {t('serviceJobsModule.list.urgentBadge')}
                        </Badge>
                      )}
                      {job.followUpOfJobNumber && (
                        <Badge variant="info" pill={false}>
                          {t('serviceJobsModule.list.followUpBadge')}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-text-secondary">
                      {getServiceTypeLabel(job.serviceType, t)}
                    </p>
                  </div>

                  <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                    {getServiceJobStatusLabel(job.status, t)}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-text-primary">
                    {customer
                      ? customer.name
                      : t('serviceJobsModule.list.unknownCustomer')}
                  </p>
                  {customer && (
                    <div>
                      <a
                        href={toBdTelHref(customer.phone)}
                        className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatPhone(customer.phone)}
                      </a>
                    </div>
                  )}
                  <p className="text-text-secondary">
                    <strong className="font-medium text-text-primary">
                      {appliance
                        ? getApplianceTypeLabel(appliance.applianceType, t)
                        : t('serviceJobsModule.list.applianceFallback')}
                      :
                    </strong>{' '}
                    {appliance
                      ? `${appliance.brand} ${appliance.model} (${appliance.applianceCode})`
                      : t('serviceJobsModule.list.unavailable')}
                  </p>
                </div>

                <p className="rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs leading-5 text-text-secondary">
                  {job.issueSummary}
                </p>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceJobsModule.list.mobileScheduledLabel')}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-primary tabular-nums">
                      <Calendar
                        className="h-3 w-3 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      {formatDate(job.scheduledDate)}
                    </p>
                    <p className="text-[11px] text-text-muted tabular-nums">
                      {formatScheduledTimeLocalized(job.scheduledTime, t, locale)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceJobsModule.list.mobileTechnicianLabel')}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-primary">
                      <Wrench
                        className="h-3 w-3 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      {primaryTechnician
                        ? primaryTechnician.name
                        : t('serviceJobsModule.list.unassigned')}
                    </p>
                    {supportingTechnicians.length > 0 && (
                      <p className="text-[11px] text-text-muted">
                        {t('serviceJobsModule.list.supportingCountBadge', {
                          count: formatNumber(supportingTechnicians.length),
                        })}
                      </p>
                    )}
                  </div>

                  {!hideFinancials && (
                    <>
                      <div>
                        <p className="text-[11px] text-text-muted">
                          {t('serviceJobsModule.list.mobileBillAmountLabel')}
                        </p>
                        <p className="mt-0.5 font-semibold text-text-primary tabular-nums">
                          {formatCurrency(job.billAmount)}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-text-muted">
                          {t('serviceJobsModule.list.mobilePaymentLabel')}
                        </p>
                        <div className="mt-0.5">
                          <Badge
                            variant={PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]}
                          >
                            {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                          </Badge>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onSelectJob(job)}
                >
                  {t('serviceJobsModule.list.viewDetailsMobileButton')}
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
