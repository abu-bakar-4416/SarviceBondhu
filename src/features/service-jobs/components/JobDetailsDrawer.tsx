import { useEffect, useState } from 'react';
import type { DbMemberRole } from '../../../types/database.types';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Info,
  MapPin,
  MessageSquarePlus,
  PauseCircle,
  Phone,
  Play,
  Plus,
  ShieldCheck,
  Tv,
  User,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import { getApplianceWarrantyStatus } from '../../appliances';
import type { ApplianceRecord } from '../../appliances/types/appliance.types';
import {
  formatApplianceLocaleDate,
  getApplianceCustomerStatusLabel,
  getApplianceTypeLabel,
  getApplianceWarrantyLabel,
} from '../../appliances/utils/applianceL10n';
import type { CustomerRecord } from '../../customers';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import type { TechnicianOverviewItem } from '../../dashboard';
import {
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  type CancelReasonCode,
  type OnHoldReasonCode,
  type ServiceJobRecord,
  type ServiceJobStatus,
} from '../types/serviceJob.types';
import {
  CANCEL_REASONS,
  computeDueAmount,
  getNormalNextStatuses,
  isTerminalJobStatus,
  ON_HOLD_REASONS,
} from '../utils/serviceJobHelpers';
import {
  formatLocalizedSpecialty,
  formatScheduledTimeLocalized,
  getAssignmentActionLabel,
  getAssignmentRoleLabel,
  getJobActorLabel,
  getReasonCodeLabel,
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
  localizeJobTimestampLabel,
} from '../utils/serviceJobL10n';

export interface JobDetailsDrawerProps {
  job: ServiceJobRecord | null;
  customer: CustomerRecord | null;
  appliance: ApplianceRecord | null;
  technicians: (TechnicianOverviewItem & {
    accountStatus?: 'Active' | 'Suspended';
  })[];
  onClose: () => void;
  onNavigateToCustomer: (customerId: string) => void;
  onNavigateToAppliance: (applianceId: string) => void;
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
  currentMemberId?: string | null;
  actionInFlight?: 'status' | 'assignment' | 'workNote' | null;
  actionError?: string | null;
  onDismissActionError?: () => void;
  onUpdateStatus: (
    jobId: string,
    nextStatus: ServiceJobStatus,
    options?: {
      reasonCode?: OnHoldReasonCode | CancelReasonCode;
      note?: string;
      isWorkflowException?: boolean;
    }
  ) => Promise<void> | void;
  onUpdateAssignment: (
    jobId: string,
    primaryTechnicianId: string | null,
    supportingTechnicianIds: string[]
  ) => Promise<void> | void;
  onAddWorkNote: (jobId: string, note: string) => Promise<void> | void;
  onCreateFollowUpJob: (job: ServiceJobRecord) => void;
}

export function JobDetailsDrawer({
  job,
  customer,
  appliance,
  technicians,
  onClose,
  onNavigateToCustomer,
  onNavigateToAppliance,
  isLiveMode = false,
  memberRole,
  currentMemberId = null,
  actionInFlight = null,
  actionError = null,
  onDismissActionError,
  onUpdateStatus,
  onUpdateAssignment,
  onAddWorkNote,
  onCreateFollowUpJob,
}: JobDetailsDrawerProps) {
  const { locale, t, formatCurrency, formatDate, formatNumber, formatPhone } =
    useI18n();

  // Assignment editing state
  const [editingAssignment, setEditingAssignment] = useState(false);
  const [draftPrimaryId, setDraftPrimaryId] = useState<string>('');
  const [draftSupportingIds, setDraftSupportingIds] = useState<string[]>([]);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  // Reason dialog/panel state for On Hold / Cancel / Workflow Exception
  const [reasonAction, setReasonAction] = useState<
    'On Hold' | 'Cancelled' | 'Exception' | null
  >(null);
  const [reasonCode, setReasonCode] = useState<string>('');
  const [reasonNote, setReasonNote] = useState('');
  const [exceptionTarget, setExceptionTarget] =
    useState<ServiceJobStatus>('In Progress');
  const [reasonError, setReasonError] = useState<string | null>(null);

  // Work note input
  const [workNoteText, setWorkNoteText] = useState('');
  const [workNoteError, setWorkNoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!job) return;
    setEditingAssignment(false);
    setDraftPrimaryId(job.primaryTechnicianId ?? '');
    setDraftSupportingIds(job.supportingTechnicianIds);
    setAssignmentError(null);
    setReasonAction(null);
    setReasonCode('');
    setReasonNote('');
    setReasonError(null);
    setWorkNoteText('');
    setWorkNoteError(null);
  }, [job?.id, job?.status, job?.primaryTechnicianId, job?.supportingTechnicianIds]);

  const techMap = new Map(technicians.map((tech) => [tech.id, tech]));
  const primaryTech =
    job && job.primaryTechnicianId
      ? (techMap.get(job.primaryTechnicianId) ?? null)
      : null;
  const supportingTechs = job
    ? job.supportingTechnicianIds
        .map((id) => techMap.get(id))
        .filter((item): item is TechnicianOverviewItem => Boolean(item))
    : [];

  const isTerminal = job ? isTerminalJobStatus(job.status) : false;
  const normalNextStatuses = job ? getNormalNextStatuses(job) : [];
  const isBusy = Boolean(actionInFlight);

  const isOwnerOrManager =
    !isLiveMode || memberRole === 'owner' || memberRole === 'manager';
  const isPrimaryTechOnJob = Boolean(
    isLiveMode &&
      memberRole === 'technician' &&
      currentMemberId &&
      job?.primaryTechnicianId === currentMemberId
  );
  const isSupportingTechOnJob = Boolean(
    isLiveMode &&
      memberRole === 'technician' &&
      currentMemberId &&
      job?.supportingTechnicianIds.includes(currentMemberId)
  );
  const canManageAssignment = isOwnerOrManager;
  const canChangeStatus = isOwnerOrManager || isPrimaryTechOnJob;
  const canCancelJob = isOwnerOrManager;
  const canUseWorkflowException = isOwnerOrManager;
  const canCreateFollowUp = isOwnerOrManager;
  const canViewFinancials = isOwnerOrManager;
  const canViewAssignmentHistory = isOwnerOrManager;
  const canAddWorkNote =
    isOwnerOrManager || isPrimaryTechOnJob || isSupportingTechOnJob;

  const handleOpenAssignmentEditor = () => {
    if (!job || !canManageAssignment || isBusy) return;
    setDraftPrimaryId(job.primaryTechnicianId ?? '');
    setDraftSupportingIds(job.supportingTechnicianIds);
    setAssignmentError(null);
    setEditingAssignment(true);
  };

  const handleSaveAssignment = async () => {
    if (!job || !canManageAssignment || isBusy) return;
    const hadSupporting = job.supportingTechnicianIds.length > 0;
    const removingPrimaryWhileSupportingExists =
      Boolean(job.primaryTechnicianId) &&
      !draftPrimaryId &&
      (hadSupporting || draftSupportingIds.length > 0);

    if (removingPrimaryWhileSupportingExists) {
      setAssignmentError(
        t('serviceJobsModule.drawer.validation.removePrimaryWithSupporting')
      );
      return;
    }

    if (draftSupportingIds.length > 0 && !draftPrimaryId) {
      setAssignmentError(
        t('serviceJobsModule.drawer.validation.supportingNeedsPrimary')
      );
      return;
    }

    try {
      await onUpdateAssignment(
        job.id,
        draftPrimaryId || null,
        draftSupportingIds.filter((id) => id !== draftPrimaryId)
      );
      setEditingAssignment(false);
      setAssignmentError(null);
    } catch {
      // Error surfaced through actionError banner
    }
  };

  const handleOpenReasonPanel = (action: 'On Hold' | 'Cancelled' | 'Exception') => {
    if (!canChangeStatus || isBusy) return;
    if (action === 'Cancelled' && !canCancelJob) return;
    if (action === 'Exception' && !canUseWorkflowException) return;
    setReasonAction(action);
    if (action === 'On Hold') {
      setReasonCode(ON_HOLD_REASONS[0]);
    } else if (action === 'Cancelled') {
      setReasonCode(CANCEL_REASONS[0]);
    } else {
      setReasonCode('');
      setExceptionTarget(job?.status === 'Pending' ? 'In Progress' : 'Assigned');
    }
    setReasonNote('');
    setReasonError(null);
  };

  const handleConfirmReasonAction = async () => {
    if (!job || !reasonAction || isBusy) return;

    if (reasonAction === 'Exception') {
      if (reasonNote.trim().length < 5) {
        setReasonError(
          t('serviceJobsModule.drawer.validation.exceptionReasonRequired')
        );
        return;
      }
      if (exceptionTarget === job.status) {
        setReasonError(
          t('serviceJobsModule.drawer.validation.exceptionSameStatus')
        );
        return;
      }
      try {
        await onUpdateStatus(job.id, exceptionTarget, {
          note: reasonNote.trim(),
          isWorkflowException: true,
        });
        setReasonAction(null);
      } catch {
        // Error surfaced through actionError banner
      }
      return;
    }

    if (!reasonCode) {
      setReasonError(
        t('serviceJobsModule.drawer.validation.predefinedReasonRequired')
      );
      return;
    }

    if (reasonCode === 'Other' && reasonNote.trim().length < 5) {
      setReasonError(
        t('serviceJobsModule.drawer.validation.otherReasonNoteRequired')
      );
      return;
    }

    try {
      await onUpdateStatus(job.id, reasonAction, {
        reasonCode: reasonCode as OnHoldReasonCode | CancelReasonCode,
        note: reasonNote.trim() || undefined,
      });
      setReasonAction(null);
    } catch {
      // Error surfaced through actionError banner
    }
  };

  const handleSaveWorkNote = async () => {
    if (!job || !canAddWorkNote || isBusy) return;
    if (workNoteText.trim().length < 3) {
      setWorkNoteError(
        t('serviceJobsModule.drawer.validation.workNoteMinLength')
      );
      return;
    }
    try {
      await onAddWorkNote(job.id, workNoteText.trim());
      setWorkNoteText('');
      setWorkNoteError(null);
    } catch {
      // Error surfaced through actionError banner
    }
  };

  const dueAmount = job ? computeDueAmount(job) : 0;

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={
        job
          ? `${job.jobNumber} · ${getServiceTypeLabel(job.serviceType, t)}`
          : t('serviceJobsModule.drawer.titleFallback')
      }
      description={
        job
          ? t('serviceJobsModule.drawer.scheduledSubtitle', {
              date: formatDate(job.scheduledDate),
              time: formatScheduledTimeLocalized(job.scheduledTime, t, locale),
            })
          : undefined
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {job && isTerminal && canCreateFollowUp ? (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              disabled={isBusy}
              onClick={() => {
                onClose();
                onCreateFollowUpJob(job);
              }}
            >
              {t('serviceJobsModule.drawer.createFollowUpButton')}
            </Button>
          ) : (
            <span className="text-xs text-text-muted">
              {isLiveMode ? '' : t('serviceJobsModule.drawer.demoImmediateHint')}
            </span>
          )}

          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      }
    >
      {job && (
        <ModalBody className="space-y-6">
          {actionError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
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
                  aria-label={t('serviceJobsModule.notices.dismiss')}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-white/50"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {/* Status & Priority Header Strip */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                  {getServiceJobStatusLabel(job.status, t)}
                </Badge>
                {job.priority === 'Urgent' && (
                  <Badge variant="danger" pill={false}>
                    {t('serviceJobsModule.drawer.urgentPriorityBadge')}
                  </Badge>
                )}
                {job.followUpOfJobNumber && (
                  <Badge variant="info" pill={false}>
                    {t('serviceJobsModule.drawer.followUpOfBadge', {
                      jobNumber: job.followUpOfJobNumber,
                    })}
                  </Badge>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-xs text-text-muted tabular-nums">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {t('serviceJobsModule.drawer.createdPrefix')}{' '}
                {localizeJobTimestampLabel(job.createdAt, t, locale)}
              </span>
            </div>

            {(job.status === 'On Hold' || job.status === 'Cancelled') &&
              job.statusReasonCode && (
                <div
                  role="status"
                  className={cn(
                    'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs',
                    job.status === 'Cancelled'
                      ? 'border-danger-border bg-danger-bg text-danger-text'
                      : 'border-warning-border bg-warning-bg text-warning-text'
                  )}
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      {t('serviceJobsModule.drawer.reasonBannerTitle', {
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
                {t('serviceJobsModule.drawer.complaintHeading')}
              </p>
              <p className="mt-1 text-sm font-medium text-text-primary">
                {job.issueSummary}
              </p>
            </div>

            {job.notes && (
              <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                <strong className="font-medium text-text-primary">
                  {t('serviceJobsModule.drawer.noteLabel')}
                </strong>{' '}
                {job.notes}
              </p>
            )}
          </section>

          {/* Status Update Controls */}
          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-text-primary">
                {t('serviceJobsModule.drawer.statusActionsTitle')}
              </h3>
              {!isTerminal && canUseWorkflowException && !reasonAction && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleOpenReasonPanel('Exception')}
                  className="text-xs font-medium text-primary-600 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600 rounded disabled:opacity-50"
                >
                  {t('serviceJobsModule.drawer.workflowExceptionLink')}
                </button>
              )}
            </div>

            {isTerminal ? (
              <p className="text-xs leading-5 text-text-muted">
                {t('serviceJobsModule.drawer.terminalHelpText', {
                  status: getServiceJobStatusLabel(job.status, t),
                })}
              </p>
            ) : !canChangeStatus ? (
              <div className="flex items-start gap-2 rounded-lg border border-info-border bg-info-bg px-3 py-2 text-xs text-info-text">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{t('serviceJobsModule.live.supportingStatusRestricted')}</span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {normalNextStatuses
                    .filter((s) => s !== 'On Hold' && s !== 'Cancelled')
                    .map((nextStatus) => {
                      const isResume = job.status === 'On Hold';
                      const localizedNext = getServiceJobStatusLabel(nextStatus, t);
                      const label = isResume
                        ? t('serviceJobsModule.drawer.resumeAction', {
                            status: localizedNext,
                          })
                        : nextStatus === 'In Progress'
                          ? t('serviceJobsModule.drawer.startWorkAction')
                          : nextStatus === 'Completed'
                            ? t('serviceJobsModule.drawer.markCompletedAction')
                            : t('serviceJobsModule.drawer.moveToAction', {
                                status: localizedNext,
                              });

                      return (
                        <Button
                          key={nextStatus}
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          leftIcon={
                            nextStatus === 'Completed' ? (
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                          onClick={() => void onUpdateStatus(job.id, nextStatus)}
                        >
                          {actionInFlight === 'status'
                            ? t('serviceJobsModule.live.savingStatus')
                            : label}
                        </Button>
                      );
                    })}

                  {normalNextStatuses.includes('On Hold') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      leftIcon={
                        <PauseCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      }
                      onClick={() => handleOpenReasonPanel('On Hold')}
                    >
                      {t('serviceJobsModule.drawer.putOnHoldAction')}
                    </Button>
                  )}

                  {canCancelJob && normalNextStatuses.includes('Cancelled') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      className="text-danger-text border-danger-border hover:bg-danger-bg"
                      leftIcon={
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      }
                      onClick={() => handleOpenReasonPanel('Cancelled')}
                    >
                      {t('serviceJobsModule.drawer.cancelJobAction')}
                    </Button>
                  )}
                </div>

                {reasonAction && (
                  <div className="space-y-3 rounded-xl border border-border-strong bg-canvas p-3.5">
                    <p className="text-xs font-semibold text-text-primary">
                      {reasonAction === 'On Hold'
                        ? t('serviceJobsModule.drawer.onHoldPanelTitle')
                        : reasonAction === 'Cancelled'
                          ? t('serviceJobsModule.drawer.cancelPanelTitle')
                          : t('serviceJobsModule.drawer.exceptionPanelTitle')}
                    </p>

                    {reasonAction === 'Exception' ? (
                      <div>
                        <label
                          htmlFor="exception-target-status"
                          className="mb-1 block text-xs font-medium text-text-primary"
                        >
                          {t('serviceJobsModule.drawer.targetStatusLabel')}
                        </label>
                        <select
                          id="exception-target-status"
                          value={exceptionTarget}
                          onChange={(e) =>
                            setExceptionTarget(
                              e.target.value as ServiceJobStatus
                            )
                          }
                          className="h-9 w-full rounded-lg border border-border-strong bg-surface px-3 text-xs text-text-primary"
                        >
                          {(['Pending', 'Assigned', 'In Progress'] as ServiceJobStatus[])
                            .filter((s) => s !== job.status)
                            .map((s) => (
                              <option key={s} value={s}>
                                {getServiceJobStatusLabel(s, t)}
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="status-reason-select"
                          className="mb-1 block text-xs font-medium text-text-primary"
                        >
                          {t('serviceJobsModule.drawer.predefinedReasonLabel')}{' '}
                          <span className="text-danger-600">*</span>
                        </label>
                        <select
                          id="status-reason-select"
                          value={reasonCode}
                          onChange={(e) => {
                            setReasonCode(e.target.value);
                            setReasonError(null);
                          }}
                          className="h-9 w-full rounded-lg border border-border-strong bg-surface px-3 text-xs text-text-primary"
                        >
                          {(reasonAction === 'On Hold'
                            ? ON_HOLD_REASONS
                            : CANCEL_REASONS
                          ).map((reason) => (
                            <option key={reason} value={reason}>
                              {getReasonCodeLabel(reason, t)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="status-reason-note"
                        className="mb-1 block text-xs font-medium text-text-primary"
                      >
                        {reasonAction === 'Exception' || reasonCode === 'Other'
                          ? t('serviceJobsModule.drawer.detailedReasonRequiredLabel')
                          : t('serviceJobsModule.drawer.additionalNoteOptionalLabel')}
                      </label>
                      <textarea
                        id="status-reason-note"
                        rows={2}
                        placeholder={t('serviceJobsModule.drawer.reasonNotePlaceholder')}
                        value={reasonNote}
                        onChange={(e) => {
                          setReasonNote(e.target.value);
                          setReasonError(null);
                        }}
                        className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs text-text-primary focus:border-primary-600 focus:outline-none"
                      />
                    </div>

                    {reasonError && (
                      <p className="text-xs font-medium text-danger-text">
                        {reasonError}
                      </p>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => setReasonAction(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                      <Button
                        variant={
                          reasonAction === 'Cancelled' ? 'danger' : 'primary'
                        }
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleConfirmReasonAction()}
                      >
                        {actionInFlight === 'status'
                          ? t('serviceJobsModule.live.savingStatus')
                          : reasonAction === 'On Hold'
                            ? t('serviceJobsModule.drawer.confirmOnHoldButton')
                            : reasonAction === 'Cancelled'
                              ? t('serviceJobsModule.drawer.confirmCancelButton')
                              : t('serviceJobsModule.drawer.applyExceptionButton')}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Customer & Appliance Linked Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="space-y-2.5 rounded-xl border border-border-default bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  <User className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  {t('serviceJobsModule.drawer.customerCardTitle')}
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
                    {t('serviceJobsModule.drawer.viewButton')}
                  </Button>
                )}
              </div>

              {customer ? (
                <div className="space-y-1.5 text-xs">
                  <p className="text-sm font-semibold text-text-primary">
                    {customer.name}
                  </p>
                  <p className="text-text-muted tabular-nums">
                    {customer.customerCode} ·{' '}
                    {getApplianceCustomerStatusLabel(customer.status, t)}
                  </p>
                  <div>
                    <a
                      href={toBdTelHref(customer.phone)}
                      className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:underline tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatPhone(customer.phone)}
                    </a>
                  </div>
                  <p className="flex items-start gap-1 text-text-secondary">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <span>
                      {customer.address}, {getLocalizedDhakaArea(customer.area, t)}
                    </span>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  {t('serviceJobsModule.drawer.customerNotFound', {
                    id: job.customerId,
                  })}
                </p>
              )}
            </section>

            <section className="space-y-2.5 rounded-xl border border-border-default bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  <Tv className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  {t('serviceJobsModule.drawer.applianceCardTitle')}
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
                    {t('serviceJobsModule.drawer.viewButton')}
                  </Button>
                )}
              </div>

              {appliance ? (
                <div className="space-y-1.5 text-xs">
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
                    <Badge
                      variant={
                        getApplianceWarrantyStatus(appliance) ===
                        'Under Warranty'
                          ? 'success'
                          : 'neutral'
                      }
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      {getApplianceWarrantyLabel(
                        getApplianceWarrantyStatus(appliance),
                        t
                      )}
                    </Badge>
                  </div>
                  <p className="text-text-muted tabular-nums">
                    {t('serviceJobsModule.drawer.serialPrefix')}{' '}
                    {appliance.serialNumber ??
                      t('serviceJobsModule.drawer.notProvided')}
                  </p>
                  <p className="inline-flex items-center gap-1 text-text-muted tabular-nums">
                    <Calendar className="h-3 w-3" aria-hidden="true" />
                    {t('serviceJobsModule.drawer.installedPrefix')}{' '}
                    {formatApplianceLocaleDate(
                      appliance.installationDate,
                      t,
                      locale
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  {t('serviceJobsModule.drawer.applianceNotFound', {
                    id: job.applianceId,
                  })}
                </p>
              )}
            </section>
          </div>

          {/* Technicians Assignment Section */}
          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Users className="h-4 w-4 text-primary-600" aria-hidden="true" />
                {t('serviceJobsModule.drawer.assignedTechniciansTitle')}
              </h3>
              {!isTerminal && canManageAssignment && !editingAssignment && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={handleOpenAssignmentEditor}
                >
                  {primaryTech
                    ? t('serviceJobsModule.drawer.reassignButton')
                    : t('serviceJobsModule.drawer.assignTechnicianButton')}
                </Button>
              )}
            </div>

            {!isTerminal && !canManageAssignment && (
              <p className="text-[11px] text-text-muted">
                {t('serviceJobsModule.live.assignmentRoleRestricted')}
              </p>
            )}

            {!editingAssignment ? (
              primaryTech ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-text-primary">
                        {primaryTech.name}
                      </span>
                      <span className="ml-2 text-text-muted tabular-nums">
                        {formatPhone(primaryTech.phone)}
                      </span>
                    </div>
                    <Badge variant="primary" pill={false}>
                      {t('serviceJobsModule.drawer.primaryBadge')}
                    </Badge>
                  </div>

                  {supportingTechs.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex items-center justify-between rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-text-primary">
                          {tech.name}
                        </span>
                        <span className="ml-2 text-text-muted tabular-nums">
                          {formatPhone(tech.phone)}
                        </span>
                      </div>
                      <Badge variant="neutral" pill={false}>
                        {t('serviceJobsModule.drawer.supportingBadge')}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border-strong bg-canvas px-3 py-3 text-center text-xs text-text-muted">
                  {t('serviceJobsModule.drawer.noTechnicianAssigned')}
                </p>
              )
            ) : (
              <div className="space-y-3 rounded-lg border border-primary-600/25 bg-canvas p-3.5">
                <div>
                  <label
                    htmlFor="drawer-primary-tech"
                    className="mb-1 block text-xs font-medium text-text-primary"
                  >
                    {t('serviceJobsModule.drawer.primaryTechnicianLabel')}
                  </label>
                  <select
                    id="drawer-primary-tech"
                    value={draftPrimaryId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setDraftPrimaryId(nextId);
                      setDraftSupportingIds((prev) =>
                        prev.filter((id) => id !== nextId)
                      );
                      setAssignmentError(null);
                    }}
                    className="h-9 w-full rounded-lg border border-border-strong bg-surface px-3 text-xs text-text-primary"
                  >
                    <option value="">
                      {t('serviceJobsModule.drawer.unassignMovesPending')}
                    </option>
                    {technicians.map((tech) => {
                      const isSuspended = tech.accountStatus === 'Suspended';
                      return (
                        <option
                          key={tech.id}
                          value={tech.id}
                          disabled={isSuspended}
                        >
                          {tech.name} (
                          {tech.specializations
                            .map((sp) => formatLocalizedSpecialty(sp, t))
                            .join(', ')}
                          )
                          {isSuspended
                            ? ` — ${t('serviceJobsModule.drawer.suspendedSuffix')}`
                            : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-text-primary">
                    {t('serviceJobsModule.drawer.supportingTechniciansLabel')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {technicians
                      .filter(
                        (tech) =>
                          tech.id !== draftPrimaryId &&
                          (tech.accountStatus !== 'Suspended' ||
                            draftSupportingIds.includes(tech.id))
                      )
                      .map((tech) => {
                        const selected = draftSupportingIds.includes(tech.id);
                        return (
                          <button
                            key={tech.id}
                            type="button"
                            onClick={() => {
                              setDraftSupportingIds((prev) =>
                                prev.includes(tech.id)
                                  ? prev.filter((id) => id !== tech.id)
                                  : [...prev, tech.id]
                              );
                              setAssignmentError(null);
                            }}
                            aria-pressed={selected}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium',
                              selected
                                ? 'border-primary-600 bg-primary-50 text-primary-800'
                                : 'border-border-default bg-surface text-text-secondary'
                            )}
                          >
                            {tech.name}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {assignmentError && (
                  <p className="text-xs font-medium text-danger-text">
                    {assignmentError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setEditingAssignment(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleSaveAssignment()}
                  >
                    {actionInFlight === 'assignment'
                      ? t('serviceJobsModule.live.savingAssignment')
                      : t('serviceJobsModule.drawer.saveAssignmentButton')}
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Bill & Payment Summary */}
          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <CreditCard
                  className="h-4 w-4 text-primary-600"
                  aria-hidden="true"
                />
                {t('serviceJobsModule.drawer.billSummaryTitle')}
              </h3>
              {canViewFinancials && (
                <Badge
                  variant={
                    isLiveMode &&
                    job.billAmount === 0 &&
                    job.paidAmount === 0 &&
                    job.paymentStatus === 'Unpaid'
                      ? 'neutral'
                      : PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]
                  }
                >
                  {isLiveMode &&
                  job.billAmount === 0 &&
                  job.paidAmount === 0 &&
                  job.paymentStatus === 'Unpaid'
                    ? t('serviceJobsModule.live.unbilledLabel')
                    : getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                </Badge>
              )}
            </div>

            {!canViewFinancials ? (
              <div className="flex items-start gap-2 rounded-lg border border-info-border bg-info-bg px-3 py-2 text-xs text-info-text">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {t('serviceJobsModule.live.technicianBillingRestricted')}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-border-default bg-canvas p-2.5">
                  <p className="text-[11px] text-text-muted">
                    {t('serviceJobsModule.drawer.billAmountLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-text-primary tabular-nums">
                    {formatCurrency(job.billAmount)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-default bg-canvas p-2.5">
                  <p className="text-[11px] text-text-muted">
                    {t('serviceJobsModule.drawer.netPaidLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-success-text tabular-nums">
                    {formatCurrency(job.paidAmount)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-default bg-canvas p-2.5">
                  <p className="text-[11px] text-text-muted">
                    {t('serviceJobsModule.drawer.dueLabel')}
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 text-sm font-bold tabular-nums',
                      dueAmount > 0 ? 'text-danger-text' : 'text-text-secondary'
                    )}
                  >
                    {formatCurrency(dueAmount)}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Work Notes */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Wrench className="h-4 w-4 text-primary-600" aria-hidden="true" />
              {t('serviceJobsModule.drawer.workNotesTitle', {
                count: formatNumber(job.workNotes.length),
              })}
            </h3>

            {canAddWorkNote && (
              <>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label={t('serviceJobsModule.drawer.addWorkNoteAria')}
                    placeholder={t(
                      'serviceJobsModule.drawer.addWorkNotePlaceholder'
                    )}
                    value={workNoteText}
                    disabled={isBusy}
                    onChange={(e) => {
                      setWorkNoteText(e.target.value);
                      if (workNoteError) setWorkNoteError(null);
                    }}
                    className="h-9 flex-1 rounded-lg border border-border-strong bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-primary-600 focus:outline-none disabled:opacity-60"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    leftIcon={
                      <MessageSquarePlus
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    }
                    onClick={() => void handleSaveWorkNote()}
                  >
                    {actionInFlight === 'workNote'
                      ? t('serviceJobsModule.live.savingWorkNote')
                      : t('serviceJobsModule.drawer.addNoteButton')}
                  </Button>
                </div>
                {workNoteError && (
                  <p className="text-xs font-medium text-danger-text">
                    {workNoteError}
                  </p>
                )}
              </>
            )}

            {job.workNotes.length > 0 && (
              <div className="space-y-2">
                {job.workNotes.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border-default bg-surface p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">
                        {getJobActorLabel(entry.authorName, t)}{' '}
                        <span className="font-normal text-text-muted">
                          ({getJobActorLabel(entry.authorRole, t)})
                        </span>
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
            )}
          </section>

          {/* Status & Assignment History */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <History
                className="h-4 w-4 text-primary-600"
                aria-hidden="true"
              />
              {t('serviceJobsModule.drawer.auditTimelineTitle', {
                count: formatNumber(
                  job.statusHistory.length + job.assignmentHistory.length
                ),
              })}
            </h3>

            <div className="space-y-2">
              {job.statusHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-text-primary">
                      {t('serviceJobsModule.drawer.statusEventPrefix')}{' '}
                      {item.fromStatus
                        ? `${getServiceJobStatusLabel(item.fromStatus, t)} → `
                        : ''}
                      <strong>{getServiceJobStatusLabel(item.toStatus, t)}</strong>
                      {item.isWorkflowException && (
                        <span className="ml-1.5 text-[11px] text-warning-text">
                          {t('serviceJobsModule.drawer.exceptionTag')}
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
                      {t('serviceJobsModule.drawer.changedByPrefix')}{' '}
                      {getJobActorLabel(item.changedBy, t)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                    {localizeJobTimestampLabel(item.changedAt, t, locale)}
                  </span>
                </div>
              ))}

              {canViewAssignmentHistory ? (
                job.assignmentHistory.map((item) => (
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
                        {t('serviceJobsModule.drawer.changedByPrefix')}{' '}
                        {getJobActorLabel(item.changedBy, t)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                      {localizeJobTimestampLabel(item.changedAt, t, locale)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-text-muted">
                  {t('serviceJobsModule.live.assignmentHistoryRestricted')}
                </p>
              )}
            </div>
          </section>
        </ModalBody>
      )}
    </Modal>
  );
}
