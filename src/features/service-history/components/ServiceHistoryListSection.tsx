import {
  ArrowUpRight,
  Calendar,
  Eye,
  History,
  Phone,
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
import {
  getApplianceCustomerStatusLabel,
  getApplianceTypeLabel,
} from '../../appliances/utils/applianceL10n';
import type { CustomerRecord } from '../../customers';
import type { TechnicianOverviewItem } from '../../dashboard';
import {
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  resolveJobEntities,
  type ServiceJobRecord,
} from '../../service-jobs';
import {
  formatScheduledTimeLocalized,
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
} from '../../service-jobs/utils/serviceJobL10n';

export interface ServiceHistoryListSectionProps {
  jobs: ServiceJobRecord[];
  totalJobsCount: number;
  customerMap: Map<string, CustomerRecord>;
  applianceMap: Map<string, ApplianceRecord>;
  technicianMap: Map<string, TechnicianOverviewItem>;
  isLoading?: boolean;
  hideFinancials?: boolean;
  onSelectHistoryItem: (job: ServiceJobRecord) => void;
  onNavigateToJob: (jobId: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
  onNavigateToAppliance: (applianceId: string) => void;
  onClearFilters: () => void;
}

function ServiceHistorySkeleton({ ariaLabel }: { ariaLabel: string }) {
  return (
    <Card className="space-y-3 p-5" aria-busy="true" aria-label={ariaLabel}>
      {[1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="h-12 w-full animate-pulse rounded-lg bg-subtle"
        />
      ))}
    </Card>
  );
}

export function ServiceHistoryListSection({
  jobs,
  totalJobsCount,
  customerMap,
  applianceMap,
  technicianMap,
  isLoading = false,
  hideFinancials = false,
  onSelectHistoryItem,
  onNavigateToJob,
  onNavigateToCustomer,
  onNavigateToAppliance,
  onClearFilters,
}: ServiceHistoryListSectionProps) {
  const { locale, t, formatCurrency, formatDate, formatNumber, formatPhone } =
    useI18n();

  if (isLoading) {
    return (
      <ServiceHistorySkeleton
        ariaLabel={t('serviceHistoryModule.list.loadingAria')}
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
        <Table aria-label={t('serviceHistoryModule.list.tableAria')}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('serviceHistoryModule.list.columns.jobId')}</TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.serviceDate')}
              </TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.customer')}
              </TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.appliance')}
              </TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.serviceTypeAndProblem')}
              </TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.technician')}
              </TableHead>
              <TableHead>
                {t('serviceHistoryModule.list.columns.jobStatus')}
              </TableHead>
              {!hideFinancials && (
                <>
                  <TableHead className="text-right">
                    {t('serviceHistoryModule.list.columns.bill')}
                  </TableHead>
                  <TableHead>
                    {t('serviceHistoryModule.list.columns.payment')}
                  </TableHead>
                </>
              )}
              <TableHead className="text-right">
                {t('serviceHistoryModule.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isRegistryEmpty ? (
              <TableEmpty
                colSpan={tableColSpan}
                title={t('serviceHistoryModule.list.emptyTitle')}
                description={t('serviceHistoryModule.list.emptyDescription')}
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={tableColSpan}
                title={t('serviceHistoryModule.list.noMatchesTitle')}
                description={t('serviceHistoryModule.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('serviceHistoryModule.filters.clearFilters')}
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
                    onClick={() => onSelectHistoryItem(job)}
                    className={cn(
                      'cursor-pointer',
                      job.status === 'Cancelled' && 'opacity-75'
                    )}
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onNavigateToJob(job.id);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-primary-600 hover:underline tabular-nums focus-visible:outline-2 focus-visible:outline-primary-600 rounded"
                        >
                          {job.jobNumber}
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        {job.followUpOfJobNumber && (
                          <div>
                            <Badge variant="info" pill={false}>
                              {t('serviceHistoryModule.list.followUpBadge')}
                            </Badge>
                          </div>
                        )}
                      </div>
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

                    <TableCell>
                      <div className="min-w-[160px] max-w-[215px]">
                        {customer ? (
                          <>
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onNavigateToCustomer(customer.id);
                                }}
                                className="truncate font-semibold text-text-primary hover:text-primary-600 hover:underline text-left focus-visible:outline-2 focus-visible:outline-primary-600 rounded"
                              >
                                {customer.name}
                              </button>
                              {customer.status === 'Archived' && (
                                <Badge variant="neutral" pill={false}>
                                  {getApplianceCustomerStatusLabel(
                                    customer.status,
                                    t
                                  )}
                                </Badge>
                              )}
                            </div>
                            <a
                              href={toBdTelHref(customer.phone)}
                              onClick={(event) => event.stopPropagation()}
                              className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline tabular-nums"
                            >
                              <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {formatPhone(customer.phone)}
                            </a>
                          </>
                        ) : (
                          <span className="text-xs italic text-text-muted">
                            {t('serviceHistoryModule.list.customerUnavailable')}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[155px] max-w-[215px]">
                        {appliance ? (
                          <>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="neutral" pill={false}>
                                {getApplianceTypeLabel(
                                  appliance.applianceType,
                                  t
                                )}
                              </Badge>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onNavigateToAppliance(appliance.id);
                                }}
                                className="text-[11px] font-semibold text-primary-600 hover:underline tabular-nums focus-visible:outline-2 focus-visible:outline-primary-600 rounded"
                              >
                                {appliance.applianceCode}
                              </button>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-text-secondary">
                              {appliance.brand} {appliance.model}
                            </p>
                          </>
                        ) : (
                          <span className="text-xs italic text-text-muted">
                            {t('serviceHistoryModule.list.applianceUnavailable')}
                          </span>
                        )}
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
                              ? t(
                                  'serviceHistoryModule.list.primaryWithSupporting',
                                  {
                                    count: formatNumber(
                                      supportingTechnicians.length
                                    ),
                                  }
                                )
                              : t('serviceHistoryModule.list.primaryLabel')}
                          </p>
                        </div>
                      ) : (
                        <Badge variant="neutral">
                          {t('serviceHistoryModule.list.unassigned')}
                        </Badge>
                      )}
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
                            variant={
                              PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]
                            }
                          >
                            {getServiceJobPaymentStatusLabel(
                              job.paymentStatus,
                              t
                            )}
                          </Badge>
                        </TableCell>
                      </>
                    )}

                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('serviceHistoryModule.list.timelineAria', {
                          jobNumber: job.jobNumber,
                        })}
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectHistoryItem(job);
                        }}
                      >
                        {t('serviceHistoryModule.list.timelineButton')}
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
            <History
              className="mx-auto h-8 w-8 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('serviceHistoryModule.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('serviceHistoryModule.list.mobileEmptyDescription')}
            </p>
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('serviceHistoryModule.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('serviceHistoryModule.list.mobileNoMatchesDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('serviceHistoryModule.filters.clearFilters')}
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
                      <button
                        type="button"
                        onClick={() => onNavigateToJob(job.id)}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 tabular-nums"
                      >
                        {job.jobNumber}
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="text-xs text-text-muted">
                        · {getServiceTypeLabel(job.serviceType, t)}
                      </span>
                    </div>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-text-muted tabular-nums">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      {formatDate(job.scheduledDate)} ·{' '}
                      {formatScheduledTimeLocalized(job.scheduledTime, t, locale)}
                    </p>
                  </div>

                  <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                    {getServiceJobStatusLabel(job.status, t)}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs">
                  {customer ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-text-primary">
                          {customer.name}
                        </span>
                        {customer.status === 'Archived' && (
                          <Badge variant="neutral" pill={false}>
                            {getApplianceCustomerStatusLabel(
                              customer.status,
                              t
                            )}
                          </Badge>
                        )}
                      </div>
                      <div>
                        <a
                          href={toBdTelHref(customer.phone)}
                          className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {formatPhone(customer.phone)}
                        </a>
                      </div>
                    </>
                  ) : (
                    <p className="italic text-text-muted">
                      {t('serviceHistoryModule.list.customerUnavailable')}
                    </p>
                  )}

                  <p className="text-text-secondary">
                    <strong className="font-medium text-text-primary">
                      {appliance
                        ? getApplianceTypeLabel(appliance.applianceType, t)
                        : t('serviceHistoryModule.list.applianceFallback')}
                      :
                    </strong>{' '}
                    {appliance
                      ? `${appliance.brand} ${appliance.model} (${appliance.applianceCode})`
                      : t('serviceHistoryModule.list.unavailable')}
                  </p>
                </div>

                <p className="rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs leading-5 text-text-secondary">
                  {job.issueSummary}
                </p>

                <div
                  className={cn(
                    'grid gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs',
                    hideFinancials ? 'grid-cols-1' : 'grid-cols-3'
                  )}
                >
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceHistoryModule.list.mobileTechnicianLabel')}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-primary">
                      <Wrench
                        className="h-3 w-3 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {primaryTechnician
                          ? primaryTechnician.name
                          : t('serviceHistoryModule.list.unassigned')}
                      </span>
                    </p>
                    {supportingTechnicians.length > 0 && (
                      <p className="text-[11px] text-text-muted">
                        {t('serviceHistoryModule.list.supportingCountBadge', {
                          count: formatNumber(supportingTechnicians.length),
                        })}
                      </p>
                    )}
                  </div>

                  {!hideFinancials && (
                    <>
                      <div>
                        <p className="text-[11px] text-text-muted">
                          {t('serviceHistoryModule.list.mobileBillLabel')}
                        </p>
                        <p className="mt-0.5 font-semibold text-text-primary tabular-nums">
                          {formatCurrency(job.billAmount)}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-text-muted">
                          {t('serviceHistoryModule.list.mobilePaymentLabel')}
                        </p>
                        <div className="mt-0.5">
                          <Badge
                            variant={
                              PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]
                            }
                          >
                            {getServiceJobPaymentStatusLabel(
                              job.paymentStatus,
                              t
                            )}
                          </Badge>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => onSelectHistoryItem(job)}
                  >
                    {t('serviceHistoryModule.list.auditTimelineButton')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    rightIcon={
                      <ArrowUpRight
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    }
                    onClick={() => onNavigateToJob(job.id)}
                  >
                    {t('serviceHistoryModule.list.openJobButton')}
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
