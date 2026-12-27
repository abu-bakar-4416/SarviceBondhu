import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Info, Lock } from 'lucide-react';
import { Badge, Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DbMemberRole } from '../../../types/database.types';
import { cn } from '../../../utils/cn';
import { DEMO_REFERENCE_DATE, getDhakaTodayIso } from '../../appliances';
import type { CustomerRecord } from '../../customers';
import {
  PAYMENT_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../../service-jobs';
import { getServiceJobPaymentStatusLabel } from '../../service-jobs/utils/serviceJobL10n';
import type { TechnicianRecord } from '../../technicians';
import type { LiveShopStaffMember } from '../../technicians/services/techniciansApi';
import {
  generatePaymentIdempotencyKey,
  type RecordPaymentPayload,
} from '../services/billingApi';
import type {
  CollectorOption,
  PaymentMethod,
  RecordPaymentFormValues,
} from '../types/billing.types';
import {
  ALL_PAYMENT_METHODS,
  getAllowedMethodsForCollector,
  getEligibleCollectors,
  isDigitalPaymentMethod,
  isJobEligibleForPayment,
  TECHNICIAN_ALLOWED_PAYMENT_METHODS,
} from '../utils/billingHelpers';
import {
  formatCollectorOptionLabel,
  getPaymentMethodLabel,
} from '../utils/billingL10n';

export interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  serviceJobs: ServiceJobRecord[];
  customerMap: Map<string, CustomerRecord>;
  technicians: TechnicianRecord[];
  initialJobId?: string | null;
  onConfirmPayment: (values: RecordPaymentFormValues) => void;
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
  currentMemberId?: string | null;
  staffMembers?: LiveShopStaffMember[];
  onConfirmLivePayment?: (payload: RecordPaymentPayload) => Promise<void>;
}

type FormErrors = Partial<Record<keyof RecordPaymentFormValues, string>>;

function buildInitialValues(
  initialJobId?: string | null,
  defaultDate = DEMO_REFERENCE_DATE,
  defaultCollectorId = 'shop-owner'
): RecordPaymentFormValues {
  return {
    jobId: initialJobId ?? '',
    amount: '',
    paymentMethod: 'Cash',
    paymentDate: defaultDate,
    collectedById: defaultCollectorId,
    transactionId: '',
    referenceNote: '',
    notes: '',
  };
}

const selectClasses =
  'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:outline-none focus:ring-3';

export function RecordPaymentModal({
  open,
  onClose,
  serviceJobs,
  customerMap,
  technicians,
  initialJobId = null,
  onConfirmPayment,
  isLiveMode = false,
  memberRole,
  currentMemberId = null,
  staffMembers = [],
  onConfirmLivePayment,
}: RecordPaymentModalProps) {
  const { t, formatCurrency, formatPhone } = useI18n();
  const isTechnicianActor = isLiveMode && memberRole === 'technician';
  const maxDate = isLiveMode ? getDhakaTodayIso() : DEMO_REFERENCE_DATE;

  const collectorOptions: CollectorOption[] = useMemo(() => {
    if (!isLiveMode) {
      return getEligibleCollectors(technicians);
    }

    if (isTechnicianActor) {
      return staffMembers
        .filter(
          (m) =>
            m.id === currentMemberId &&
            m.accountStatus === 'Active' &&
            m.canCollectPayment
        )
        .map((m) => ({
          id: m.id,
          name: m.name,
          role: 'Technician' as const,
        }));
    }

    return staffMembers
      .filter(
        (m) =>
          m.accountStatus === 'Active' &&
          (m.role === 'owner' ||
            m.role === 'manager' ||
            (m.role === 'technician' && m.canCollectPayment))
      )
      .map((m) => ({
        id: m.id,
        name: m.name,
        role:
          m.role === 'owner'
            ? ('Owner' as const)
            : m.role === 'manager'
              ? ('Manager' as const)
              : ('Technician' as const),
      }));
  }, [
    currentMemberId,
    isLiveMode,
    isTechnicianActor,
    staffMembers,
    technicians,
  ]);

  const defaultCollectorId = isLiveMode
    ? (currentMemberId &&
        collectorOptions.some((c) => c.id === currentMemberId)
        ? currentMemberId
        : (collectorOptions[0]?.id ?? ''))
    : 'shop-owner';

  const [values, setValues] = useState<RecordPaymentFormValues>(() =>
    buildInitialValues(initialJobId, maxDate, defaultCollectorId)
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const attemptIdempotencyKeyRef = useRef<string>(generatePaymentIdempotencyKey());

  const eligibleJobs = useMemo(() => {
    if (!isLiveMode) {
      return serviceJobs.filter((job) => isJobEligibleForPayment(job));
    }

    if (isTechnicianActor) {
      return serviceJobs.filter(
        (job) =>
          job.status !== 'Cancelled' &&
          (job.primaryTechnicianId === currentMemberId ||
            (Boolean(currentMemberId) &&
              job.supportingTechnicianIds.includes(currentMemberId!)))
      );
    }

    return serviceJobs.filter(
      (job) =>
        job.status !== 'Cancelled' &&
        job.paymentStatus !== 'No Charge' &&
        (job.billAmount === 0 || job.billAmount - job.paidAmount > 0)
    );
  }, [currentMemberId, isLiveMode, isTechnicianActor, serviceJobs]);

  const allowedMethods = useMemo(() => {
    if (!isLiveMode) {
      return getAllowedMethodsForCollector(values.collectedById, technicians);
    }
    if (isTechnicianActor) {
      return TECHNICIAN_ALLOWED_PAYMENT_METHODS;
    }
    const selectedCollector = collectorOptions.find(
      (c) => c.id === values.collectedById
    );
    return selectedCollector?.role === 'Technician'
      ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
      : ALL_PAYMENT_METHODS;
  }, [
    collectorOptions,
    isLiveMode,
    isTechnicianActor,
    technicians,
    values.collectedById,
  ]);

  useEffect(() => {
    if (!open) {
      submittingRef.current = false;
      setSaving(false);
      setSubmitError(null);
      return;
    }

    const preselectedEligible =
      initialJobId && eligibleJobs.some((j) => j.id === initialJobId)
        ? initialJobId
        : '';

    setValues(
      buildInitialValues(preselectedEligible, maxDate, defaultCollectorId)
    );
    setErrors({});
    setSubmitError(null);
    setSaving(false);
    submittingRef.current = false;
    attemptIdempotencyKeyRef.current = generatePaymentIdempotencyKey();
  }, [open, initialJobId, eligibleJobs, maxDate, defaultCollectorId]);

  const resetAttemptIdempotency = () => {
    attemptIdempotencyKeyRef.current = generatePaymentIdempotencyKey();
  };

  const selectedJob = useMemo(
    () => eligibleJobs.find((j) => j.id === values.jobId) ?? null,
    [eligibleJobs, values.jobId]
  );

  const selectedCustomer = useMemo(
    () =>
      selectedJob ? (customerMap.get(selectedJob.customerId) ?? null) : null,
    [selectedJob, customerMap]
  );

  const currentDue = selectedJob
    ? Math.max(0, selectedJob.billAmount - selectedJob.paidAmount)
    : 0;

  const restrictedAssignedTechNames = useMemo(() => {
    if (!selectedJob) return [];
    const assignedIds = [
      selectedJob.primaryTechnicianId,
      ...selectedJob.supportingTechnicianIds,
    ].filter((id): id is string => Boolean(id));

    return assignedIds
      .map((id) => technicians.find((tech) => tech.id === id))
      .filter((tech): tech is TechnicianRecord => Boolean(tech))
      .filter(
        (tech) => !tech.canCollectPayment || tech.accountStatus !== 'Active'
      )
      .map((tech) => tech.name);
  }, [selectedJob, technicians]);

  const validate = (formValues: RecordPaymentFormValues): FormErrors => {
    const nextErrors: FormErrors = {};

    const job = serviceJobs.find((j) => j.id === formValues.jobId);
    const isJobEligible = Boolean(
      job &&
        (isLiveMode
          ? eligibleJobs.some((ej) => ej.id === job.id)
          : isJobEligibleForPayment(job))
    );
    if (!formValues.jobId || !job) {
      nextErrors.jobId = t('billingModule.recordModal.validation.jobRequired');
    } else if (!isJobEligible) {
      nextErrors.jobId =
        job.paymentStatus === 'No Charge' || job.billAmount <= 0
          ? t('billingModule.recordModal.validation.noChargeBlocked')
          : t('billingModule.recordModal.validation.jobIneligible');
    }

    const rawAmount = formValues.amount.trim();
    const jobDue = job ? Math.max(0, job.billAmount - job.paidAmount) : 0;
    const isAdvanceUnbilled = Boolean(
      isLiveMode && !isTechnicianActor && job && job.billAmount === 0
    );
    if (!rawAmount) {
      nextErrors.amount = t(
        'billingModule.recordModal.validation.amountRequired'
      );
    } else if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
      nextErrors.amount = t(
        'billingModule.recordModal.validation.amountInvalid'
      );
    } else {
      const parsed = Number(rawAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        nextErrors.amount = t(
          'billingModule.recordModal.validation.amountZeroOrLess'
        );
      } else if (
        job &&
        !isTechnicianActor &&
        !isAdvanceUnbilled &&
        parsed > jobDue
      ) {
        nextErrors.amount = t(
          'billingModule.recordModal.validation.overpaymentBlocked',
          { maxDue: formatCurrency(jobDue) }
        );
      }
    }

    const isCollectorValid = collectorOptions.some(
      (c) => c.id === formValues.collectedById
    );
    if (!formValues.collectedById || !isCollectorValid) {
      nextErrors.collectedById = t(
        'billingModule.recordModal.validation.collectorRequired'
      );
    }

    const allowedForCollector = isLiveMode
      ? isTechnicianActor
        ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
        : collectorOptions.find((c) => c.id === formValues.collectedById)
              ?.role === 'Technician'
          ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
          : ALL_PAYMENT_METHODS
      : getAllowedMethodsForCollector(formValues.collectedById, technicians);
    if (!allowedForCollector.includes(formValues.paymentMethod)) {
      nextErrors.paymentMethod = t(
        'billingModule.recordModal.validation.collectorMethodRestricted'
      );
    }

    if (!formValues.paymentDate) {
      nextErrors.paymentDate = t(
        'billingModule.recordModal.validation.dateRequired'
      );
    } else if (formValues.paymentDate > maxDate) {
      nextErrors.paymentDate = t(
        'billingModule.recordModal.validation.futureDateBlocked'
      );
    }

    if (
      isDigitalPaymentMethod(formValues.paymentMethod) &&
      !formValues.transactionId.trim() &&
      !formValues.referenceNote.trim()
    ) {
      nextErrors.transactionId = t(
        'billingModule.recordModal.validation.digitalReferenceRequired'
      );
    }

    return nextErrors;
  };

  const handleCollectorChange = (collectorId: string) => {
    const allowed = isLiveMode
      ? isTechnicianActor
        ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
        : collectorOptions.find((c) => c.id === collectorId)?.role ===
            'Technician'
          ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
          : ALL_PAYMENT_METHODS
      : getAllowedMethodsForCollector(collectorId, technicians);
    const nextMethod = allowed.includes(values.paymentMethod)
      ? values.paymentMethod
      : 'Cash';
    const updated: RecordPaymentFormValues = {
      ...values,
      collectedById: collectorId,
      paymentMethod: nextMethod,
    };
    resetAttemptIdempotency();
    setValues(updated);
    if (errors.collectedById || errors.paymentMethod || errors.transactionId) {
      const revalidated = validate(updated);
      setErrors((prev) => ({
        ...prev,
        collectedById: revalidated.collectedById,
        paymentMethod: revalidated.paymentMethod,
        transactionId: revalidated.transactionId,
      }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || saving) return;

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (isLiveMode && onConfirmLivePayment) {
      submittingRef.current = true;
      setSaving(true);
      setSubmitError(null);
      try {
        await onConfirmLivePayment({
          jobId: values.jobId,
          amount: Number(values.amount.trim()),
          paymentMethod: values.paymentMethod,
          paymentDate: values.paymentDate,
          collectedByMemberId: values.collectedById,
          transactionId: values.transactionId.trim() || undefined,
          referenceNote: values.referenceNote.trim() || undefined,
          idempotencyKey: attemptIdempotencyKeyRef.current,
        });
        onClose();
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : t('billingModule.live.errors.generic')
        );
      } finally {
        submittingRef.current = false;
        setSaving(false);
      }
      return;
    }

    submittingRef.current = true;
    onConfirmPayment({
      ...values,
      amount: values.amount.trim(),
      transactionId: values.transactionId.trim(),
      referenceNote: values.referenceNote.trim(),
      notes: values.notes.trim(),
    });
    onClose();
  };

  const isDigital = isDigitalPaymentMethod(values.paymentMethod);
  const isTechnicianCollector = isLiveMode
    ? isTechnicianActor ||
      collectorOptions.find((c) => c.id === values.collectedById)?.role ===
        'Technician'
    : technicians.some((tech) => tech.id === values.collectedById);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={t('billingModule.recordModal.title')}
      description={t('billingModule.recordModal.description')}
      size="lg"
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="record-payment-demo-form"
            variant="primary"
            disabled={saving || eligibleJobs.length === 0 || collectorOptions.length === 0}
          >
            {saving
              ? t('billingModule.live.savingPayment')
              : t('billingModule.recordModal.confirmButton')}
          </Button>
        </>
      }
    >
      <form id="record-payment-demo-form" onSubmit={handleSubmit} noValidate>
        <ModalBody>
          <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {isLiveMode ? (
              <span>{t('billingModule.live.recordModalBanner')}</span>
            ) : (
              <span>
                <strong>{t('billingModule.recordModal.demoModeStrong')}</strong>{' '}
                {t('billingModule.recordModal.demoWarning')}
              </span>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          {/* 1. Eligible Job Selector */}
          <div>
            <label
              htmlFor="payment-job-select"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.recordModal.serviceJobLabel')}{' '}
              <span className="text-danger-600" aria-hidden="true">
                *
              </span>
            </label>
            <select
              id="payment-job-select"
              required
              value={values.jobId}
              onChange={(event) => {
                const updated = { ...values, jobId: event.target.value };
                setValues(updated);
                if (errors.jobId || errors.amount) {
                  const revalidated = validate(updated);
                  setErrors((prev) => ({
                    ...prev,
                    jobId: revalidated.jobId,
                    amount: revalidated.amount,
                  }));
                }
              }}
              aria-invalid={Boolean(errors.jobId) || undefined}
              className={cn(
                selectClasses,
                errors.jobId
                  ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                  : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
              )}
            >
              <option value="">
                {eligibleJobs.length === 0
                  ? t('billingModule.recordModal.noEligibleJobsPlaceholder')
                  : t('billingModule.recordModal.selectEligibleJobPlaceholder')}
              </option>
              {eligibleJobs.map((job) => {
                const cust = customerMap.get(job.customerId);
                const due = Math.max(0, job.billAmount - job.paidAmount);
                const optionTail = isTechnicianActor
                  ? job.issueSummary
                  : job.billAmount === 0
                    ? t('billingModule.live.advanceOptionHint')
                    : `${t('billingModule.recordModal.jobOptionDuePrefix')} ${formatCurrency(due)} (${getServiceJobPaymentStatusLabel(job.paymentStatus, t)})`;
                return (
                  <option key={job.id} value={job.id}>
                    {job.jobNumber} · {cust ? cust.name : job.customerId} —{' '}
                    {optionTail}
                  </option>
                );
              })}
            </select>
            {errors.jobId && (
              <p className="mt-1.5 text-xs font-medium text-danger-text">
                {errors.jobId}
              </p>
            )}
          </div>

          {/* Selected Job Financial Summary */}
          {selectedJob && (
            <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-text-primary">
                    {selectedCustomer
                      ? `${selectedCustomer.name} (${formatPhone(
                          selectedCustomer.phone
                        )})`
                      : selectedJob.customerId}
                  </p>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {selectedJob.jobNumber} · {selectedJob.issueSummary}
                  </p>
                </div>
                {!isTechnicianActor && (
                  <Badge
                    variant={
                      selectedJob.billAmount === 0
                        ? 'info'
                        : PAYMENT_STATUS_BADGE_VARIANT[selectedJob.paymentStatus]
                    }
                  >
                    {selectedJob.billAmount === 0
                      ? t('billingModule.live.advancePaymentBadge')
                      : getServiceJobPaymentStatusLabel(
                          selectedJob.paymentStatus,
                          t
                        )}
                  </Badge>
                )}
              </div>

              {!isTechnicianActor && (
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-lg border border-border-default bg-surface p-2.5">
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.recordModal.totalBillLabel')}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-text-primary tabular-nums">
                      {formatCurrency(selectedJob.billAmount)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-default bg-surface p-2.5">
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.recordModal.previousPaidLabel')}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-success-text tabular-nums">
                      {formatCurrency(selectedJob.paidAmount)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-default bg-surface p-2.5">
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.recordModal.outstandingDueLabel')}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-danger-text tabular-nums">
                      {formatCurrency(currentDue)}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Amount & Payment Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Input
                label={t('billingModule.recordModal.paymentAmountLabel')}
                type="text"
              inputMode="numeric"
                min={1}
                step="1"
                leftAddon="৳"
                placeholder={t(
                  'billingModule.recordModal.paymentAmountPlaceholder'
                )}
                required
                value={values.amount}
                onChange={(event) => {
                  resetAttemptIdempotency();
                  const updated = { ...values, amount: event.target.value };
                  setValues(updated);
                  if (errors.amount) {
                    setErrors((prev) => ({
                      ...prev,
                      amount: validate(updated).amount,
                    }));
                  }
                }}
                error={errors.amount}
                rightAddon={
                  selectedJob && currentDue > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = {
                          ...values,
                          amount: String(currentDue),
                        };
                        setValues(updated);
                        setErrors((prev) => ({ ...prev, amount: undefined }));
                      }}
                      className="text-[11px] font-semibold text-primary-600 hover:underline whitespace-nowrap"
                    >
                      {t('billingModule.recordModal.payFullButton')}
                    </button>
                  ) : undefined
                }
                helperText={
                  !errors.amount && selectedJob
                    ? t('billingModule.recordModal.maxDueHelper', {
                        amount: formatCurrency(currentDue),
                      })
                    : undefined
                }
              />
            </div>

            <Input
              label={t('billingModule.recordModal.paymentDateLabel')}
              type="date"
              max={maxDate}
              required
              value={values.paymentDate}
              onChange={(event) => {
                resetAttemptIdempotency();
                const updated = { ...values, paymentDate: event.target.value };
                setValues(updated);
                if (errors.paymentDate) {
                  setErrors((prev) => ({
                    ...prev,
                    paymentDate: validate(updated).paymentDate,
                  }));
                }
              }}
              error={errors.paymentDate}
              helperText={
                !errors.paymentDate
                  ? t('billingModule.recordModal.paymentDateHelper')
                  : undefined
              }
            />
          </div>

          {/* Collected By & Payment Method */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payment-collector-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('billingModule.recordModal.collectedByLabel')}{' '}
                <span className="text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="payment-collector-select"
                required
                disabled={isTechnicianActor}
                value={values.collectedById}
                onChange={(event) => handleCollectorChange(event.target.value)}
                className={cn(
                  selectClasses,
                  isTechnicianActor && 'bg-subtle opacity-80 cursor-not-allowed',
                  errors.collectedById
                    ? 'border-danger-600'
                    : 'border-border-strong'
                )}
              >
                {collectorOptions.map((col) => (
                  <option key={col.id} value={col.id}>
                    {formatCollectorOptionLabel(col.name, col.role, t)}
                  </option>
                ))}
              </select>
              {errors.collectedById ? (
                <p className="mt-1.5 text-xs font-medium text-danger-text">
                  {errors.collectedById}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-text-muted">
                  {t('billingModule.recordModal.collectorHelper')}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="payment-method-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('billingModule.recordModal.paymentMethodLabel')}{' '}
                <span className="text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="payment-method-select"
                required
                value={values.paymentMethod}
                onChange={(event) => {
                  const nextMethod = event.target.value as PaymentMethod;
                  const updated = { ...values, paymentMethod: nextMethod };
                  setValues(updated);
                  if (errors.paymentMethod || errors.transactionId) {
                    const revalidated = validate(updated);
                    setErrors((prev) => ({
                      ...prev,
                      paymentMethod: revalidated.paymentMethod,
                      transactionId: revalidated.transactionId,
                    }));
                  }
                }}
                className={cn(
                  selectClasses,
                  errors.paymentMethod
                    ? 'border-danger-600'
                    : 'border-border-strong'
                )}
              >
                {ALL_PAYMENT_METHODS.map((method) => {
                  const allowed = allowedMethods.includes(method);
                  return (
                    <option key={method} value={method} disabled={!allowed}>
                      {getPaymentMethodLabel(method, t)}
                      {!allowed
                        ? ` ${t('billingModule.recordModal.ownerManagerOnlySuffix')}`
                        : ''}
                    </option>
                  );
                })}
              </select>
              {errors.paymentMethod ? (
                <p className="mt-1.5 text-xs font-medium text-danger-text">
                  {errors.paymentMethod}
                </p>
              ) : (
                isTechnicianCollector && (
                  <p className="mt-1.5 text-xs text-text-muted">
                    {t(
                      'billingModule.recordModal.technicianAllowedMethodsHint'
                    )}
                  </p>
                )
              )}
            </div>
          </div>

          {restrictedAssignedTechNames.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs text-text-secondary">
              <Lock
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <span>
                {t('billingModule.recordModal.restrictedTechBanner', {
                  names: restrictedAssignedTechNames.join(', '),
                })}
              </span>
            </div>
          )}

          {/* Digital Transaction ID / Reference */}
          {isDigital && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('billingModule.recordModal.transactionIdLabel')}
                placeholder={t(
                  'billingModule.recordModal.transactionIdPlaceholder'
                )}
                value={values.transactionId}
                onChange={(event) => {
                  const updated = {
                    ...values,
                    transactionId: event.target.value,
                  };
                  setValues(updated);
                  if (errors.transactionId) {
                    setErrors((prev) => ({
                      ...prev,
                      transactionId: validate(updated).transactionId,
                    }));
                  }
                }}
                error={errors.transactionId}
                helperText={
                  !errors.transactionId
                    ? t('billingModule.recordModal.transactionIdHelper')
                    : undefined
                }
              />

              <Input
                label={t('billingModule.recordModal.referenceNoteLabel')}
                placeholder={t(
                  'billingModule.recordModal.referenceNotePlaceholder'
                )}
                value={values.referenceNote}
                onChange={(event) => {
                  const updated = {
                    ...values,
                    referenceNote: event.target.value,
                  };
                  setValues(updated);
                  if (errors.transactionId) {
                    setErrors((prev) => ({
                      ...prev,
                      transactionId: validate(updated).transactionId,
                    }));
                  }
                }}
              />
            </div>
          )}

          {!isLiveMode && (
            <div>
              <label
                htmlFor="payment-notes-input"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('billingModule.recordModal.notesLabel')}{' '}
                <span className="font-normal text-text-muted">
                  {t('billingModule.recordModal.optionalTag')}
                </span>
              </label>
              <textarea
                id="payment-notes-input"
                rows={2}
                placeholder={t('billingModule.recordModal.notesPlaceholder')}
                value={values.notes}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, notes: event.target.value }))
                }
                className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
              />
            </div>
          )}
        </ModalBody>
      </form>
    </Modal>
  );
}
