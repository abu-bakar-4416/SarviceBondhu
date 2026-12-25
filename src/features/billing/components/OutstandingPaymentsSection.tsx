import { ArrowUpRight, CheckCircle2, Phone, Plus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { toBdTelHref } from '../../../utils/formatters';
import type { ApplianceRecord } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import type { CustomerRecord } from '../../customers';
import {
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../../service-jobs';
import {
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
} from '../../service-jobs/utils/serviceJobL10n';
import { isJobEligibleForPayment } from '../utils/billingHelpers';

export interface OutstandingPaymentsSectionProps {
  serviceJobs: ServiceJobRecord[];
  customerMap: Map<string, CustomerRecord>;
  applianceMap: Map<string, ApplianceRecord>;
  onRecordPaymentForJob: (jobId: string) => void;
  onNavigateToJob: (jobId: string) => void;
}

export function OutstandingPaymentsSection({
  serviceJobs,
  customerMap,
  applianceMap,
  onRecordPaymentForJob,
  onNavigateToJob,
}: OutstandingPaymentsSectionProps) {
  const { t, formatCurrency, formatNumber, formatPhone } = useI18n();
  const outstandingJobs = serviceJobs.filter((job) =>
    isJobEligibleForPayment(job)
  );
  const totalDue = outstandingJobs.reduce(
    (sum, job) => sum + Math.max(0, job.billAmount - job.paidAmount),
    0
  );

  return (
    <Card padded={false} className="overflow-hidden">
      <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <CardTitle>{t('billingModule.outstanding.title')}</CardTitle>
          <CardDescription>
            {outstandingJobs.length === 1
              ? t('billingModule.outstanding.descriptionSingle')
              : t('billingModule.outstanding.descriptionPlural', {
                  count: formatNumber(outstandingJobs.length),
                })}{' '}
            <strong className="font-semibold text-danger-text tabular-nums">
              {formatCurrency(totalDue)}
            </strong>
          </CardDescription>
        </div>
      </CardHeader>

      {outstandingJobs.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <CheckCircle2
            className="mx-auto h-8 w-8 text-success-text"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-sm font-semibold text-text-primary">
            {t('billingModule.outstanding.emptyTitle')}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {t('billingModule.outstanding.emptyDescription')}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block">
            <Table className="rounded-none border-0 shadow-none">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t('billingModule.outstanding.columns.jobId')}</TableHead>
                  <TableHead>
                    {t('billingModule.outstanding.columns.customer')}
                  </TableHead>
                  <TableHead>
                    {t('billingModule.outstanding.columns.applianceAndService')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('billingModule.outstanding.columns.totalBill')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('billingModule.outstanding.columns.paid')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('billingModule.outstanding.columns.remainingDue')}
                  </TableHead>
                  <TableHead>
                    {t('billingModule.outstanding.columns.paymentStatus')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('billingModule.outstanding.columns.action')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {outstandingJobs.map((job) => {
                  const customer = customerMap.get(job.customerId) ?? null;
                  const appliance = applianceMap.get(job.applianceId) ?? null;
                  const dueAmount = Math.max(0, job.billAmount - job.paidAmount);

                  return (
                    <TableRow key={job.id}>
                      <TableCell className="whitespace-nowrap">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => onNavigateToJob(job.id)}
                            className="inline-flex items-center gap-1 font-semibold text-primary-600 hover:underline tabular-nums focus-visible:outline-2 focus-visible:outline-primary-600 rounded"
                          >
                            {job.jobNumber}
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <div>
                            <Badge
                              variant={JOB_STATUS_BADGE_VARIANT[job.status]}
                              dot
                            >
                              {getServiceJobStatusLabel(job.status, t)}
                            </Badge>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="min-w-[160px]">
                          <p className="font-semibold text-text-primary">
                            {customer ? customer.name : job.customerId}
                          </p>
                          {customer && (
                            <a
                              href={toBdTelHref(customer.phone)}
                              className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline tabular-nums"
                            >
                              <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {formatPhone(customer.phone)}
                            </a>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="min-w-[180px] max-w-[240px]">
                          <p className="text-xs font-semibold text-text-primary truncate">
                            {appliance
                              ? `${getApplianceTypeLabel(
                                  appliance.applianceType,
                                  t
                                )} · ${appliance.brand} ${appliance.model}`
                              : getServiceTypeLabel(job.serviceType, t)}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-text-muted">
                            {job.issueSummary}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell className="text-right whitespace-nowrap font-medium text-text-primary tabular-nums">
                        {formatCurrency(job.billAmount)}
                      </TableCell>

                      <TableCell className="text-right whitespace-nowrap font-medium text-success-text tabular-nums">
                        {formatCurrency(job.paidAmount)}
                      </TableCell>

                      <TableCell className="text-right whitespace-nowrap font-bold text-danger-text tabular-nums">
                        {formatCurrency(dueAmount)}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant={
                            PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]
                          }
                        >
                          {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                          onClick={() => onRecordPaymentForJob(job.id)}
                        >
                          {t('billingModule.outstanding.recordPaymentButton')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Compact Cards */}
          <div className="divide-y divide-subtle md:hidden">
            {outstandingJobs.map((job) => {
              const customer = customerMap.get(job.customerId) ?? null;
              const appliance = applianceMap.get(job.applianceId) ?? null;
              const dueAmount = Math.max(0, job.billAmount - job.paidAmount);

              return (
                <div key={job.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigateToJob(job.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 tabular-nums"
                        >
                          {job.jobNumber}
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                          {getServiceJobStatusLabel(job.status, t)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-text-primary">
                        {customer ? customer.name : job.customerId}
                      </p>
                      {customer && (
                        <a
                          href={toBdTelHref(customer.phone)}
                          className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 tabular-nums"
                        >
                          <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {formatPhone(customer.phone)}
                        </a>
                      )}
                    </div>

                    <Badge
                      variant={PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]}
                    >
                      {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                    </Badge>
                  </div>

                  <p className="text-xs text-text-secondary">
                    {appliance
                      ? `${getApplianceTypeLabel(
                          appliance.applianceType,
                          t
                        )} · ${appliance.brand} ${appliance.model}`
                      : getServiceTypeLabel(job.serviceType, t)}{' '}
                    — {job.issueSummary}
                  </p>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-center text-xs">
                    <div>
                      <p className="text-[11px] text-text-muted">
                        {t('billingModule.outstanding.mobileBillLabel')}
                      </p>
                      <p className="font-semibold text-text-primary tabular-nums">
                        {formatCurrency(job.billAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-text-muted">
                        {t('billingModule.outstanding.mobilePaidLabel')}
                      </p>
                      <p className="font-semibold text-success-text tabular-nums">
                        {formatCurrency(job.paidAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-text-muted">
                        {t('billingModule.outstanding.mobileDueLabel')}
                      </p>
                      <p className="font-bold text-danger-text tabular-nums">
                        {formatCurrency(dueAmount)}
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => onRecordPaymentForJob(job.id)}
                  >
                    {t('billingModule.outstanding.recordPaymentButton')}
                  </Button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
