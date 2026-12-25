import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CreditCard,
  History,
  Lock,
  Phone,
  Tv,
  User,
  Wrench,
} from 'lucide-react';
import { Badge, Button, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { ApplianceRecord } from '../../appliances/types/appliance.types';
import {
  getApplianceCustomerStatusLabel,
  getApplianceTypeLabel,
} from '../../appliances/utils/applianceL10n';
import type { CustomerRecord } from '../../customers';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import type { TechnicianOverviewItem } from '../../dashboard';
import {
  computeDueAmount,
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../../service-jobs';
import {
  formatScheduledTimeLocalized,
  getAssignmentActionLabel,
  getAssignmentRoleLabel,
  getJobActorLabel,
  getReasonCodeLabel,
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
  localizeJobTimestampLabel,
} from '../../service-jobs/utils/serviceJobL10n';

export interface ServiceHistoryDetailDrawerProps {
  job: ServiceJobRecord | null;
  customer: CustomerRecord | null;
  appliance: ApplianceRecord | null;
  primaryTechnician: TechnicianOverviewItem | null;
  supportingTechnicians: TechnicianOverviewItem[];
  hideFinancials?: boolean;
  isLiveTechnicianView?: boolean;
  onClose: () => void;
  onNavigateToJob: (jobId: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
  onNavigateToAppliance: (applianceId: string) => void;
}

export function ServiceHistoryDetailDrawer({
  job,
  customer,
  appliance,
  primaryTechnician,
  supportingTechnicians,
  hideFinancials = false,
  isLiveTechnicianView = false,
  onClose,
  onNavigateToJob,
  onNavigateToCustomer,
  onNavigateToAppliance,
}: ServiceHistoryDetailDrawerProps) {
  const { locale, t, formatCurrency, formatDate, formatNumber, formatPhone } =
    useI18n();
  const dueAmount = job ? computeDueAmount(job) : 0;

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={
        job
          ? t('serviceHistoryModule.drawer.titlePattern', {
              jobNumber: job.jobNumber,
            })
          : t('serviceHistoryModule.drawer.titleFallback')
      }
      description={
        job
          ? t('serviceHistoryModule.drawer.subtitlePattern', {
              serviceType: getServiceTypeLabel(job.serviceType, t),
              date: formatDate(job.scheduledDate),
              time: formatScheduledTimeLocalized(job.scheduledTime, t, locale),
            })
          : undefined
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {job && (
              <Button
                variant="primary"
                size="sm"
                rightIcon={
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={() => {
                  onClose();
                  onNavigateToJob(job.id);
                }}
              >
                {t('serviceHistoryModule.drawer.openServiceJobButton')}
              </Button>
            )}
          </div>
          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      }
    >
      {job && (
        <ModalBody className="space-y-6">
          {/* Summary & Reason */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                  {getServiceJobStatusLabel(job.status, t)}
                </Badge>
                {!hideFinancials && (
                  <Badge variant={PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]}>
                    {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                  </Badge>
                )}
                {job.followUpOfJobNumber && (
                  <Badge variant="info" pill={false}>
                    {t('serviceHistoryModule.drawer.followUpOfBadge', {
                      jobNumber: job.followUpOfJobNumber,
                    })}
                  </Badge>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-xs text-text-muted tabular-nums">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDate(job.scheduledDate)}
              </span>
            </div>

            {(job.status === 'On Hold' || job.status === 'Cancelled') &&
              job.statusReasonCode && (
                <div
                  className={cn(
                    'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                    job.status === 'Cancelled'
                      ? 'border-danger-border bg-danger-bg text-danger-text'
                      : 'border-warning-border bg-warning-bg text-warning-text'
                  )}
                >
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      {t('serviceHistoryModule.drawer.reasonBannerTitle', {
                        status: getServiceJobStatusLabel(job.status, t),
                        reason: getReasonCodeLabel(job.statusReasonCode, t),
                      })}
                    </p>
                    {job.statusReasonNote && (
                      <p className="mt-0.5">{job.statusReasonNote}</p>
                    )}
                  </div>
                </div>
              )}

            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                {t('serviceHistoryModule.drawer.reportedProblemHeading')}
              </p>
              <p className="mt-1 text-sm font-medium text-text-primary">
                {job.issueSummary}
              </p>
            </div>
          </section>

          {/* Linked Customer & Appliance */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-text-muted">
                  <User className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  {t('serviceHistoryModule.drawer.customerHeading')}
                </h3>
                {customer && (
                  <Button
                    variant="ghost"
                    size="sm"
                    rightIcon={
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => {
                      onClose();
                      onNavigateToCustomer(customer.id);
                    }}
                  >
                    {t('serviceHistoryModule.drawer.viewButton')}
                  </Button>
                )}
              </div>

              {customer ? (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-semibold text-text-primary">
                      {customer.name}
                    </p>
                    {customer.status === 'Archived' && (
                      <Badge variant="neutral" pill={false}>
                        {getApplianceCustomerStatusLabel(customer.status, t)}
                      </Badge>
                    )}
                  </div>
                  <p className="text-text-muted tabular-nums">
                    {customer.customerCode} ·{' '}
                    {getLocalizedDhakaArea(customer.area, t)}
                  </p>
                  <div>
                    <a
                      href={toBdTelHref(customer.phone)}
                      className="inline-flex items-center gap-1 font-semibold text-primary-600 hover:underline tabular-nums"
                    >
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {formatPhone(customer.phone)}
                    </a>
                  </div>
                </div>
              ) : (
                <p className="italic text-text-muted">
                  {t('serviceHistoryModule.drawer.customerUnavailable', {
                    id: job.customerId,
                  })}
                </p>
              )}
            </section>

            <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-text-muted">
                  <Tv className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  {t('serviceHistoryModule.drawer.applianceHeading')}
                </h3>
                {appliance && (
                  <Button
                    variant="ghost"
                    size="sm"
                    rightIcon={
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => {
                      onClose();
                      onNavigateToAppliance(appliance.id);
                    }}
                  >
                    {t('serviceHistoryModule.drawer.viewButton')}
                  </Button>
                )}
              </div>

              {appliance ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-text-primary">
                    {appliance.brand} · {appliance.model}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral" pill={false}>
                      {appliance.applianceCode}
                    </Badge>
                    <Badge variant="neutral" pill={false}>
                      {getApplianceTypeLabel(appliance.applianceType, t)}
                    </Badge>
                  </div>
                  <p className="text-text-muted tabular-nums">
                    {t('serviceHistoryModule.drawer.serialPrefix')}{' '}
                    {appliance.serialNumber ??
                      t('serviceHistoryModule.drawer.notProvided')}
                  </p>
                </div>
              ) : (
                <p className="italic text-text-muted">
                  {t('serviceHistoryModule.drawer.applianceUnavailable', {
                    id: job.applianceId,
                  })}
                </p>
              )}
            </section>
          </div>

          {/* Technician & Billing Snapshot */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
              <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-text-muted">
                <Wrench className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                {t('serviceHistoryModule.drawer.techniciansHeading')}
              </h3>
              {primaryTechnician ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      {primaryTechnician.name}
                    </span>
                    <Badge variant="primary" pill={false}>
                      {t('serviceHistoryModule.drawer.primaryBadge')}
                    </Badge>
                  </div>
                  {supportingTechnicians.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex items-center justify-between gap-2 text-text-secondary"
                    >
                      <span>{tech.name}</span>
                      <Badge variant="neutral" pill={false}>
                        {t('serviceHistoryModule.drawer.supportingBadge')}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-text-muted">
                  {t('serviceHistoryModule.drawer.unassignedLabel')}
                </p>
              )}
            </section>

            <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
              <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-text-muted">
                <CreditCard
                  className="h-3.5 w-3.5 text-primary-600"
                  aria-hidden="true"
                />
                {t('serviceHistoryModule.drawer.financialSummaryHeading')}
              </h3>
              {hideFinancials ? (
                <div className="flex items-start gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs text-text-muted">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {t('serviceHistoryModule.live.technicianFinancialRestricted')}
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceHistoryModule.drawer.billLabel')}
                    </p>
                    <p className="font-semibold text-text-primary tabular-nums">
                      {formatCurrency(job.billAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceHistoryModule.drawer.paidLabel')}
                    </p>
                    <p className="font-semibold text-success-text tabular-nums">
                      {formatCurrency(job.paidAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('serviceHistoryModule.drawer.dueLabel')}
                    </p>
                    <p
                      className={cn(
                        'font-semibold tabular-nums',
                        dueAmount > 0 ? 'text-danger-text' : 'text-text-secondary'
                      )}
                    >
                      {formatCurrency(dueAmount)}
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Work Notes */}
          {job.workNotes.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-text-primary">
                {t('serviceHistoryModule.drawer.workNotesHeading', {
                  count: formatNumber(job.workNotes.length),
                })}
              </h3>
              <div className="space-y-2">
                {job.workNotes.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border-default bg-surface p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">
                        {getJobActorLabel(entry.authorName, t)} (
                        {getJobActorLabel(entry.authorRole, t)})
                      </span>
                      <span className="text-[11px] text-text-muted tabular-nums">
                        {localizeJobTimestampLabel(entry.createdAt, t, locale)}
                      </span>
                    </div>
                    <p className="mt-1 leading-5 text-text-secondary">
                      {entry.note}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Immutable Audit Timeline */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <History
                className="h-4 w-4 text-primary-600"
                aria-hidden="true"
              />
              {t('serviceHistoryModule.drawer.auditLogHeading')}
            </h3>
            {isLiveTechnicianView && (
              <p className="flex items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs text-text-muted">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {t(
                    'serviceHistoryModule.live.technicianAssignmentRestricted'
                  )}
                </span>
              </p>
            )}
            <div className="space-y-2">
              {job.statusHistory.length === 0 &&
              job.assignmentHistory.length === 0 ? (
                <p className="rounded-lg border border-border-default bg-canvas px-3 py-3 text-xs italic text-text-muted">
                  {t('serviceHistoryModule.drawer.noAuditEvents')}
                </p>
              ) : (
                <>
                  {job.statusHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-text-primary">
                          {t('serviceHistoryModule.drawer.statusEventPrefix')}{' '}
                          {item.fromStatus
                            ? `${getServiceJobStatusLabel(item.fromStatus, t)} → `
                            : ''}
                          <strong>
                            {getServiceJobStatusLabel(item.toStatus, t)}
                          </strong>
                          {item.isWorkflowException && (
                            <span className="ml-1.5 text-[11px] text-warning-text">
                              {t('serviceHistoryModule.drawer.exceptionTag')}
                            </span>
                          )}
                        </p>
                        {(item.reasonCode || item.note) && (
                          <p className="mt-0.5 text-text-secondary">
                            {[
                              item.reasonCode
                                ? getReasonCodeLabel(item.reasonCode, t)
                                : undefined,
                              item.note,
                            ]
                              .filter(Boolean)
                              .join(' — ')}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          {t('serviceHistoryModule.drawer.changedByPrefix')}{' '}
                          {getJobActorLabel(item.changedBy, t)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {localizeJobTimestampLabel(item.changedAt, t, locale)}
                      </span>
                    </div>
                  ))}

                  {job.assignmentHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-text-primary">
                          {getAssignmentActionLabel(item.action, t)}:{' '}
                          <strong>{item.technicianName}</strong> (
                          {getAssignmentRoleLabel(item.role, t)})
                        </p>
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          {t('serviceHistoryModule.drawer.changedByPrefix')}{' '}
                          {getJobActorLabel(item.changedBy, t)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {localizeJobTimestampLabel(item.changedAt, t, locale)}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </ModalBody>
      )}
    </Modal>
  );
}
