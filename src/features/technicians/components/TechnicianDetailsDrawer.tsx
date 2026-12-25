import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Briefcase,
  Calendar,
  CheckCircle2,
  Info,
  Lock,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Input,
  Modal,
  ModalBody,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DbMemberRole } from '../../../types/database.types';
import { toBdTelHref } from '../../../utils/formatters';
import type { CustomerRecord } from '../../customers';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  JOB_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../../service-jobs';
import {
  getAssignmentRoleLabel,
  getServiceJobStatusLabel,
} from '../../service-jobs/utils/serviceJobL10n';
import {
  TECHNICIAN_ACCOUNT_BADGE,
  TECHNICIAN_AVAILABILITY_BADGE,
  type TechnicianRecord,
} from '../types/technician.types';
import { getTechnicianJobSummary } from '../utils/technicianHelpers';
import {
  getTechnicianAccountStatusLabel,
  getTechnicianAvailabilityStatusLabel,
  getTechnicianSpecializationLabel,
  getTechnicianWorkingAreaLabel,
} from '../utils/technicianL10n';

export interface TechnicianDetailsDrawerProps {
  technician: TechnicianRecord | null;
  serviceJobs: ServiceJobRecord[];
  customerMap: Map<string, CustomerRecord>;
  onClose: () => void;
  onEditTechnician: (technician: TechnicianRecord) => void;
  onToggleAccountStatus: (
    technician: TechnicianRecord,
    reason?: string
  ) => Promise<void> | void;
  onTogglePaymentPermission: (
    technician: TechnicianRecord
  ) => Promise<void> | void;
  onNavigateToJob: (jobId: string) => void;
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
  actionInFlight?: 'suspend' | 'reactivate' | 'paymentPermission' | null;
  actionError?: string | null;
  onDismissActionError?: () => void;
}

export function TechnicianDetailsDrawer({
  technician,
  serviceJobs,
  customerMap,
  onClose,
  onEditTechnician,
  onToggleAccountStatus,
  onTogglePaymentPermission,
  onNavigateToJob,
  isLiveMode = false,
  memberRole,
  actionInFlight = null,
  actionError = null,
  onDismissActionError,
}: TechnicianDetailsDrawerProps) {
  const { t, formatDate, formatNumber, formatPhone } = useI18n();
  const [confirmSuspendOpen, setConfirmSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendReasonError, setSuspendReasonError] = useState<string | null>(
    null
  );

  useEffect(() => {
    setConfirmSuspendOpen(false);
    setSuspendReason('');
    setSuspendReasonError(null);
  }, [technician?.id, technician?.accountStatus]);

  const summary = technician
    ? getTechnicianJobSummary(technician, serviceJobs)
    : {
        activeJobs: [],
        completedJobs: [],
        primaryActiveCount: 0,
        supportingActiveCount: 0,
      };

  const isSuspended = technician?.accountStatus === 'Suspended';
  const canManageStaff = !isLiveMode || memberRole === 'owner';
  const isBusy = Boolean(actionInFlight);

  const handleConfirmAccountToggle = async () => {
    if (!technician || !canManageStaff || isBusy) return;
    if (isLiveMode && !isSuspended && !suspendReason.trim()) {
      setSuspendReasonError(t('techniciansModule.live.suspendReasonRequired'));
      return;
    }

    try {
      await onToggleAccountStatus(
        technician,
        isLiveMode && !isSuspended ? suspendReason.trim() : undefined
      );
      setConfirmSuspendOpen(false);
      setSuspendReason('');
      setSuspendReasonError(null);
    } catch {
      setConfirmSuspendOpen(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(technician)}
        onClose={() => {
          setConfirmSuspendOpen(false);
          onClose();
        }}
        variant="drawer"
        size="lg"
        title={
          technician
            ? technician.name
            : t('techniciansModule.drawer.titleFallback')
        }
        description={
          technician
            ? `${technician.technicianCode} · ${technician.id} · ${getTechnicianWorkingAreaLabel(
                technician.currentArea,
                t
              )}`
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {technician && canManageStaff ? (
              <div className="flex flex-wrap items-center gap-2">
                {!isLiveMode && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => onEditTechnician(technician)}
                  >
                    {t('common.edit')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  className={
                    isSuspended
                      ? undefined
                      : 'text-danger-text border-danger-border hover:bg-danger-bg'
                  }
                  leftIcon={
                    isSuspended ? (
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    )
                  }
                  onClick={() => {
                    setSuspendReason('');
                    setSuspendReasonError(null);
                    setConfirmSuspendOpen(true);
                  }}
                >
                  {isSuspended
                    ? t('techniciansModule.drawer.reactivateButton')
                    : t('techniciansModule.drawer.suspendButton')}
                </Button>
              </div>
            ) : (
              <span />
            )}

            <Button
              variant="secondary"
              onClick={() => {
                setConfirmSuspendOpen(false);
                onClose();
              }}
            >
              {t('common.close')}
            </Button>
          </div>
        }
      >
        {technician && (
          <ModalBody className="space-y-6">
            {actionError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
              >
                <span className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{actionError}</span>
                </span>
                {onDismissActionError && (
                  <button
                    type="button"
                    onClick={onDismissActionError}
                    aria-label={t('techniciansModule.notices.dismiss')}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-white/50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {isSuspended && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs leading-5 text-danger-text"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    {t('techniciansModule.drawer.suspendedTitle')}
                  </p>
                  <p className="mt-0.5">
                    {t('techniciansModule.drawer.suspendedDescription')}
                  </p>
                  {technician.statusReason && (
                    <p className="mt-1 font-medium">
                      {technician.statusReason}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Profile & Contact Block */}
            <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      TECHNICIAN_ACCOUNT_BADGE[technician.accountStatus]
                    }
                    dot
                  >
                    {getTechnicianAccountStatusLabel(
                      technician.accountStatus,
                      t
                    )}
                  </Badge>
                  <Badge
                    variant={
                      TECHNICIAN_AVAILABILITY_BADGE[technician.availability]
                    }
                    dot
                  >
                    {getTechnicianAvailabilityStatusLabel(
                      technician.availability,
                      t
                    )}
                  </Badge>
                </div>

                <span className="text-xs text-text-muted tabular-nums">
                  {technician.technicianCode}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <a
                    href={toBdTelHref(technician.phone)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {formatPhone(technician.phone)}
                  </a>
                </div>

                <p className="flex items-center gap-1.5 text-text-secondary">
                  <MapPin
                    className="h-4 w-4 shrink-0 text-text-muted"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold text-text-primary">
                      {t('techniciansModule.drawer.workingAreaLabel')}
                    </strong>{' '}
                    {getTechnicianWorkingAreaLabel(technician.currentArea, t)}
                  </span>
                </p>

                {technician.joinedAt && (
                  <p className="flex items-center gap-1.5 text-text-secondary">
                    <Calendar
                      className="h-4 w-4 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold text-text-primary">
                        {t('techniciansModule.live.joinedLabel')}
                      </strong>{' '}
                      <span className="tabular-nums">
                        {formatDate(technician.joinedAt)}
                      </span>
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {technician.specializations.map((spec) => (
                    <Badge key={spec} variant="primary" pill={false}>
                      {getTechnicianSpecializationLabel(spec, t)}
                    </Badge>
                  ))}
                </div>

                {isLiveMode && canManageStaff && (
                  <div className="flex items-start gap-2 rounded-lg border border-info-border bg-info-bg px-3 py-2 text-[11px] leading-4 text-info-text">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {t('techniciansModule.live.editProfileUnsupportedHint')}
                    </span>
                  </div>
                )}

                {technician.notes && (
                  <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                    <strong className="font-medium text-text-primary">
                      {t('techniciansModule.drawer.noteLabel')}
                    </strong>{' '}
                    {technician.notes}
                  </p>
                )}
              </div>
            </section>

            {/* Per-Technician Payment Collection Permission (Owner Control) */}
            <section className="space-y-2.5 rounded-xl border border-border-default bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {technician.canCollectPayment ? (
                    <ShieldCheck
                      className="h-4 w-4 text-success-text"
                      aria-hidden="true"
                    />
                  ) : (
                    <Lock
                      className="h-4 w-4 text-text-muted"
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="text-sm font-semibold text-text-primary">
                    {t('techniciansModule.drawer.paymentPermissionTitle')}
                  </h3>
                </div>

                {canManageStaff && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void onTogglePaymentPermission(technician)}
                  >
                    {actionInFlight === 'paymentPermission'
                      ? t('techniciansModule.live.updatingPermission')
                      : technician.canCollectPayment
                        ? t('techniciansModule.drawer.restrictPermissionButton')
                        : t('techniciansModule.drawer.allowPermissionButton')}
                  </Button>
                )}
              </div>

              <p className="text-xs leading-5 text-text-secondary">
                {technician.canCollectPayment
                  ? t('techniciansModule.drawer.paymentAllowedDescription')
                  : t('techniciansModule.drawer.paymentRestrictedDescription')}
              </p>

              {!canManageStaff && (
                <p className="text-[11px] text-text-muted">
                  {t('techniciansModule.live.ownerPaymentOnlyHint')}
                </p>
              )}
            </section>

            {/* Work Statistics derived from Service Jobs */}
            <section
              aria-label={t('techniciansModule.drawer.metricsAriaLabel')}
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              <div className="rounded-xl border border-border-default bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('techniciansModule.drawer.activeJobsLabel')}
                </p>
                <p className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                  {formatNumber(summary.activeJobs.length)}
                </p>
              </div>

              <div className="rounded-xl border border-border-default bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('techniciansModule.drawer.primaryRoleLabel')}
                </p>
                <p className="mt-1 text-lg font-bold text-primary-800 tabular-nums">
                  {formatNumber(summary.primaryActiveCount)}
                </p>
              </div>

              <div className="rounded-xl border border-border-default bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('techniciansModule.drawer.supportingRoleLabel')}
                </p>
                <p className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                  {formatNumber(summary.supportingActiveCount)}
                </p>
              </div>

              <div className="rounded-xl border border-border-default bg-surface p-3">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('techniciansModule.drawer.completedJobsLabel')}
                </p>
                <p className="mt-1 text-lg font-bold text-success-text tabular-nums">
                  {formatNumber(summary.completedJobs.length)}
                </p>
              </div>
            </section>

            {/* Active Assigned Jobs */}
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Briefcase
                  className="h-4 w-4 text-primary-600"
                  aria-hidden="true"
                />
                {t('techniciansModule.drawer.activeAssignmentsTitle', {
                  count: formatNumber(summary.activeJobs.length),
                })}
              </h3>

              {summary.activeJobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-5 text-center text-xs text-text-muted">
                  {t('techniciansModule.drawer.noActiveJobs')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {summary.activeJobs.map(({ job, role }) => {
                    const customer = customerMap.get(job.customerId) ?? null;
                    return (
                      <div
                        key={job.id}
                        className="space-y-2 rounded-xl border border-border-default bg-surface p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-text-primary tabular-nums">
                              {job.jobNumber}
                            </span>
                            <Badge
                              variant={
                                role === 'Primary' ? 'primary' : 'neutral'
                              }
                              pill={false}
                            >
                              {getAssignmentRoleLabel(role, t)}
                            </Badge>
                            <Badge
                              variant={JOB_STATUS_BADGE_VARIANT[job.status]}
                              dot
                            >
                              {getServiceJobStatusLabel(job.status, t)}
                            </Badge>
                          </div>

                          <Button
                            variant="ghost"
                            size="sm"
                            rightIcon={
                              <ArrowUpRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                            onClick={() => {
                              onClose();
                              onNavigateToJob(job.id);
                            }}
                          >
                            {t('techniciansModule.drawer.openJobButton')}
                          </Button>
                        </div>

                        <p className="text-xs font-medium text-text-primary">
                          {customer
                            ? `${customer.name} (${getLocalizedDhakaArea(
                                customer.area,
                                t
                              )})`
                            : job.customerId}
                        </p>
                        <p className="text-xs leading-5 text-text-secondary">
                          {job.issueSummary}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] text-text-muted tabular-nums">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {t('techniciansModule.drawer.scheduledPrefix')}{' '}
                          {formatDate(job.scheduledDate)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Completed Jobs */}
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <CheckCircle2
                  className="h-4 w-4 text-success-text"
                  aria-hidden="true"
                />
                {t('techniciansModule.drawer.completedJobsTitle', {
                  count: formatNumber(summary.completedJobs.length),
                })}
              </h3>

              {summary.completedJobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-5 text-center text-xs text-text-muted">
                  {t('techniciansModule.drawer.noCompletedJobs')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {summary.completedJobs.map(({ job, role }) => {
                    const customer = customerMap.get(job.customerId) ?? null;
                    return (
                      <div
                        key={job.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border-default bg-surface p-3.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-text-primary tabular-nums">
                              {job.jobNumber}
                            </span>
                            <Badge
                              variant={
                                role === 'Primary' ? 'primary' : 'neutral'
                              }
                              pill={false}
                            >
                              {getAssignmentRoleLabel(role, t)}
                            </Badge>
                            <span className="text-[11px] text-text-muted tabular-nums">
                              · {formatDate(job.scheduledDate)}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-text-primary">
                            {customer ? customer.name : job.customerId}
                          </p>
                          <p className="truncate text-xs text-text-secondary">
                            {job.issueSummary}
                          </p>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          rightIcon={
                            <ArrowUpRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                          onClick={() => {
                            onClose();
                            onNavigateToJob(job.id);
                          }}
                        >
                          {t('techniciansModule.drawer.openButton')}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </ModalBody>
        )}
      </Modal>

      {/* Suspend / Reactivate Confirmation Modal */}
      <Modal
        open={confirmSuspendOpen && Boolean(technician)}
        onClose={() => {
          if (!isBusy) setConfirmSuspendOpen(false);
        }}
        title={
          isSuspended
            ? t('techniciansModule.drawer.confirmModal.reactivateTitle')
            : t('techniciansModule.drawer.confirmModal.suspendTitle')
        }
        description={
          technician
            ? `${technician.name} (${technician.technicianCode})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() => setConfirmSuspendOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant={isSuspended ? 'primary' : 'danger'}
              disabled={isBusy}
              onClick={() => void handleConfirmAccountToggle()}
            >
              {actionInFlight === 'suspend'
                ? t('techniciansModule.live.suspending')
                : actionInFlight === 'reactivate'
                  ? t('techniciansModule.live.reactivating')
                  : isSuspended
                    ? t(
                        'techniciansModule.drawer.confirmModal.confirmReactivateButton'
                      )
                    : t(
                        'techniciansModule.drawer.confirmModal.confirmSuspendButton'
                      )}
            </Button>
          </>
        }
      >
        <ModalBody className="space-y-4">
          <p className="text-sm leading-6 text-text-secondary">
            {isSuspended
              ? t('techniciansModule.drawer.confirmModal.reactivateMessage')
              : t('techniciansModule.drawer.confirmModal.suspendMessage')}
          </p>

          {isLiveMode && !isSuspended && (
            <Input
              label={t('techniciansModule.live.suspendReasonLabel')}
              placeholder={t('techniciansModule.live.suspendReasonPlaceholder')}
              required
              value={suspendReason}
              onChange={(event) => {
                setSuspendReason(event.target.value);
                if (suspendReasonError) setSuspendReasonError(null);
              }}
              error={suspendReasonError ?? undefined}
            />
          )}
        </ModalBody>
      </Modal>
    </>
  );
}
