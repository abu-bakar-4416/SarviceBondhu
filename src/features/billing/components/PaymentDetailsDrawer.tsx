import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Briefcase,
  Calendar,
  Clock,
  Lock,
  Phone,
  Receipt,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { Badge, Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DbMemberRole } from '../../../types/database.types';
import { toBdTelHref } from '../../../utils/formatters';
import type { CustomerRecord } from '../../customers';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  JOB_STATUS_BADGE_VARIANT,
  PAYMENT_STATUS_BADGE_VARIANT,
  type ServiceJobRecord,
} from '../../service-jobs';
import {
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
  localizeJobTimestampLabel,
} from '../../service-jobs/utils/serviceJobL10n';
import {
  PAYMENT_METHOD_BADGE_VARIANT,
  type PaymentRecord,
} from '../types/billing.types';
import {
  getCollectorDisplayName,
  getCollectorRoleLabel,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
} from '../utils/billingL10n';

export interface PaymentDetailsDrawerProps {
  payment: PaymentRecord | null;
  job: ServiceJobRecord | null;
  customer: CustomerRecord | null;
  onClose: () => void;
  onNavigateToJob: (jobId: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
  onVoidPayment?: (payment: PaymentRecord, reason: string) => Promise<void>;
  voidInFlight?: boolean;
  voidError?: string | null;
  onDismissVoidError?: () => void;
}

export function PaymentDetailsDrawer({
  payment,
  job,
  customer,
  onClose,
  onNavigateToJob,
  onNavigateToCustomer,
  isLiveMode = false,
  memberRole,
  onVoidPayment,
  voidInFlight = false,
  voidError = null,
  onDismissVoidError,
}: PaymentDetailsDrawerProps) {
  const { locale, t, formatCurrency, formatDate, formatPhone } = useI18n();
  const [confirmVoidOpen, setConfirmVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidReasonError, setVoidReasonError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmVoidOpen(false);
    setVoidReason('');
    setVoidReasonError(null);
  }, [payment?.id, payment?.status]);

  const canOwnerVoid = Boolean(
    isLiveMode &&
      memberRole === 'owner' &&
      payment?.status === 'Valid' &&
      onVoidPayment
  );

  const handleConfirmVoid = async () => {
    if (!payment || !onVoidPayment || voidInFlight) return;
    if (!voidReason.trim()) {
      setVoidReasonError(t('billingModule.live.voidPayment.reasonRequired'));
      return;
    }
    try {
      await onVoidPayment(payment, voidReason.trim());
      setConfirmVoidOpen(false);
      setVoidReason('');
      setVoidReasonError(null);
    } catch {
      setConfirmVoidOpen(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(payment)}
        onClose={() => {
          if (!voidInFlight) {
            setConfirmVoidOpen(false);
            onClose();
          }
        }}
        variant="drawer"
        size="lg"
        title={
          payment
            ? t('billingModule.drawer.titlePattern', {
                paymentCode: payment.paymentCode,
              })
            : t('billingModule.drawer.titleFallback')
        }
        description={
          payment
            ? `${getPaymentMethodLabel(payment.paymentMethod, t)} · ${formatDate(
                payment.paymentDate
              )}`
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {job && (
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  }
                  onClick={() => {
                    onClose();
                    onNavigateToJob(job.id);
                  }}
                >
                  {t('billingModule.drawer.viewJobButton')}
                </Button>
              )}
              {customer && (
                <Button
                  variant="secondary"
                  size="sm"
                  rightIcon={
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  }
                  onClick={() => {
                    onClose();
                    onNavigateToCustomer(customer.id);
                  }}
                >
                  {t('billingModule.drawer.viewCustomerButton')}
                </Button>
              )}
              {canOwnerVoid && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={voidInFlight}
                  className="text-danger-text border-danger-border hover:bg-danger-bg"
                  leftIcon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setVoidReason('');
                    setVoidReasonError(null);
                    setConfirmVoidOpen(true);
                  }}
                >
                  {t('billingModule.live.voidPayment.button')}
                </Button>
              )}
            </div>

            <Button
              variant="secondary"
              disabled={voidInFlight}
              onClick={() => {
                setConfirmVoidOpen(false);
                onClose();
              }}
            >
              {t('common.close')}
            </Button>
          </div>
        }
      >
        {payment && (
          <ModalBody className="space-y-6">
            {voidError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
              >
                <span className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{voidError}</span>
                </span>
                {onDismissVoidError && (
                  <button
                    type="button"
                    onClick={onDismissVoidError}
                    aria-label={t('billingModule.notices.dismiss')}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-white/50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {/* Immutable Audit Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-border-default bg-canvas px-4 py-3 text-xs leading-5 text-text-secondary">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <span>{t('billingModule.drawer.readOnlyNotice')}</span>
            </div>

            {payment.status === 'Voided' && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs leading-5 text-danger-text"
              >
                <Ban className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {t('billingModule.live.voidPayment.voidedTag')}
                    {payment.voidedByName ? ` · ${payment.voidedByName}` : ''}
                  </p>
                  {payment.voidReason && (
                    <p className="mt-0.5">
                      {t('billingModule.live.voidPayment.voidReasonPrefix')}{' '}
                      {payment.voidReason}
                    </p>
                  )}
                </div>
              </div>
            )}

          {/* Payment Summary Card */}
          <section className="space-y-4 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={payment.status === 'Valid' ? 'success' : 'neutral'}
                  dot
                >
                  {getPaymentRecordStatusLabel(payment.status, t)}
                </Badge>
                <Badge
                  variant={PAYMENT_METHOD_BADGE_VARIANT[payment.paymentMethod]}
                  pill={false}
                >
                  {getPaymentMethodLabel(payment.paymentMethod, t)}
                </Badge>
              </div>

              <span className="text-xs font-semibold text-text-muted tabular-nums">
                {payment.paymentCode}
              </span>
            </div>

            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                {t('billingModule.drawer.amountReceivedLabel')}
              </p>
              <p className="mt-1 text-3xl font-bold text-success-text tabular-nums">
                {formatCurrency(payment.amount)}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-border-default pt-3 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('billingModule.drawer.paymentDateLabel')}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-primary tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  {formatDate(payment.paymentDate)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('billingModule.drawer.entryTimeLabel')}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-primary tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  {localizeJobTimestampLabel(payment.entryAt, t, locale)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('billingModule.drawer.collectedByLabel')}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-text-primary">
                  <UserCheck className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  {getCollectorDisplayName(payment.collectedByName, t)} (
                  {getCollectorRoleLabel(payment.collectedByRole, t)})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('billingModule.drawer.recordedByLabel')}
                </p>
                <p className="mt-0.5 font-medium text-text-primary">
                  {getCollectorDisplayName(payment.recordedByName, t)}
                </p>
              </div>
            </div>

            {(payment.transactionId || payment.referenceNote) && (
              <div className="space-y-1.5 border-t border-border-default pt-3 text-xs">
                {payment.transactionId && (
                  <p>
                    <strong className="font-medium text-text-primary">
                      {t('billingModule.drawer.transactionIdPrefix')}
                    </strong>{' '}
                    <span className="font-semibold text-text-primary tabular-nums">
                      {payment.transactionId}
                    </span>
                  </p>
                )}
                {payment.referenceNote && (
                  <p>
                    <strong className="font-medium text-text-primary">
                      {t('billingModule.drawer.referencePrefix')}
                    </strong>{' '}
                    <span className="text-text-secondary">
                      {payment.referenceNote}
                    </span>
                  </p>
                )}
              </div>
            )}

            {payment.notes && (
              <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                <strong className="font-medium text-text-primary">
                  {t('billingModule.drawer.notePrefix')}
                </strong>{' '}
                {payment.notes}
              </p>
            )}
          </section>

          {/* Linked Service Job */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Briefcase className="h-4 w-4 text-primary-600" aria-hidden="true" />
              {t('billingModule.drawer.linkedJobTitle')}
            </h3>

            {job ? (
              <div className="space-y-2.5 rounded-xl border border-border-default bg-surface p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary tabular-nums">
                      {job.jobNumber}
                    </span>
                    <Badge variant={JOB_STATUS_BADGE_VARIANT[job.status]} dot>
                      {getServiceJobStatusLabel(job.status, t)}
                    </Badge>
                    <Badge
                      variant={PAYMENT_STATUS_BADGE_VARIANT[job.paymentStatus]}
                    >
                      {getServiceJobPaymentStatusLabel(job.paymentStatus, t)}
                    </Badge>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    rightIcon={
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => {
                      onClose();
                      onNavigateToJob(job.id);
                    }}
                  >
                    {t('billingModule.drawer.openJobButton')}
                  </Button>
                </div>

                <p className="text-text-secondary">{job.issueSummary}</p>

                <div className="grid grid-cols-3 gap-2 border-t border-subtle pt-2.5 text-center">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.drawer.totalBillLabel')}
                    </p>
                    <p className="font-semibold text-text-primary tabular-nums">
                      {formatCurrency(job.billAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.drawer.totalPaidLabel')}
                    </p>
                    <p className="font-semibold text-success-text tabular-nums">
                      {formatCurrency(job.paidAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.drawer.remainingDueLabel')}
                    </p>
                    <p className="font-semibold text-danger-text tabular-nums">
                      {formatCurrency(Math.max(0, job.billAmount - job.paidAmount))}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-4 text-xs text-text-muted">
                {t('billingModule.drawer.jobNotFound', { id: payment.jobId })}
              </div>
            )}
          </section>

          {/* Linked Customer */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="h-4 w-4 text-primary-600" aria-hidden="true" />
              {t('billingModule.drawer.customerInfoTitle')}
            </h3>

            {customer ? (
              <div className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      {customer.name}
                    </p>
                    <p className="text-text-muted tabular-nums">
                      {customer.customerCode} ·{' '}
                      {getLocalizedDhakaArea(customer.area, t)},{' '}
                      {t('customers.dhakaCityLabel')}
                    </p>
                  </div>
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
                    {t('billingModule.drawer.openCustomerButton')}
                  </Button>
                </div>

                <div>
                  <a
                    href={toBdTelHref(customer.phone)}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatPhone(customer.phone)}
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-4 text-xs text-text-muted">
                <Receipt className="mb-1 h-4 w-4 text-text-muted" aria-hidden="true" />
                {t('billingModule.drawer.customerUnavailable')}
              </div>
            )}
          </section>
        </ModalBody>
      )}
      </Modal>

      <Modal
        open={confirmVoidOpen && Boolean(payment)}
        onClose={() => {
          if (!voidInFlight) setConfirmVoidOpen(false);
        }}
        title={t('billingModule.live.voidPayment.confirmTitle')}
        description={
          payment
            ? `${payment.paymentCode} · ${formatCurrency(payment.amount)}`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={voidInFlight}
              onClick={() => setConfirmVoidOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={voidInFlight}
              onClick={() => void handleConfirmVoid()}
            >
              {voidInFlight
                ? t('billingModule.live.voidPayment.voiding')
                : t('billingModule.live.voidPayment.confirmButton')}
            </Button>
          </>
        }
      >
        <ModalBody className="space-y-4">
          <p className="text-sm leading-6 text-text-secondary">
            {t('billingModule.live.voidPayment.confirmMessage')}
          </p>
          <Input
            label={t('billingModule.live.voidPayment.reasonLabel')}
            placeholder={t('billingModule.live.voidPayment.reasonPlaceholder')}
            required
            value={voidReason}
            onChange={(e) => {
              setVoidReason(e.target.value);
              if (voidReasonError) setVoidReasonError(null);
            }}
            error={voidReasonError ?? undefined}
          />
        </ModalBody>
      </Modal>
    </>
  );
}
