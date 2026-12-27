import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DbBillType } from '../../../types/database.types';
import { cn } from '../../../utils/cn';
import type { CustomerRecord } from '../../customers';
import type { ServiceJobRecord } from '../../service-jobs';
import type {
  LiveJobBillRecord,
  UpsertJobBillPayload,
} from '../services/billingApi';

export interface BillFormModalProps {
  open: boolean;
  onClose: () => void;
  eligibleJobs: ServiceJobRecord[];
  existingBillsByJob: Map<string, LiveJobBillRecord>;
  customerMap: Map<string, CustomerRecord>;
  initialJobId?: string | null;
  onSaveBill: (payload: UpsertJobBillPayload) => Promise<void>;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function BillFormModal({
  open,
  onClose,
  eligibleJobs,
  existingBillsByJob,
  customerMap,
  initialJobId = null,
  onSaveBill,
}: BillFormModalProps) {
  const { t, formatCurrency } = useI18n();
  const [jobId, setJobId] = useState('');
  const [billType, setBillType] = useState<DbBillType>('simple');
  const [totalAmount, setTotalAmount] = useState('0');
  const [serviceCharge, setServiceCharge] = useState('0');
  const [partsCost, setPartsCost] = useState('0');
  const [fixedDiscount, setFixedDiscount] = useState('0');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{
    jobId?: string;
    totalAmount?: string;
    serviceCharge?: string;
    partsCost?: string;
    fixedDiscount?: string;
    submit?: string;
  }>({});

  useEffect(() => {
    if (!open) return;
    const chosenId =
      initialJobId && eligibleJobs.some((j) => j.id === initialJobId)
        ? initialJobId
        : (eligibleJobs[0]?.id ?? '');
    const existing = chosenId ? existingBillsByJob.get(chosenId) : undefined;
    setJobId(chosenId);
    if (existing) {
      setBillType(existing.billType);
      setTotalAmount(String(existing.totalAmount));
      setServiceCharge(String(existing.serviceCharge));
      setPartsCost(String(existing.partsCost));
      setFixedDiscount(String(existing.fixedDiscount));
    } else {
      setBillType('simple');
      setTotalAmount('0');
      setServiceCharge('0');
      setPartsCost('0');
      setFixedDiscount('0');
    }
    setErrors({});
    setSaving(false);
  }, [open, initialJobId, eligibleJobs, existingBillsByJob]);

  const handleSelectJob = (nextJobId: string) => {
    setJobId(nextJobId);
    const existing = existingBillsByJob.get(nextJobId);
    if (existing) {
      setBillType(existing.billType);
      setTotalAmount(String(existing.totalAmount));
      setServiceCharge(String(existing.serviceCharge));
      setPartsCost(String(existing.partsCost));
      setFixedDiscount(String(existing.fixedDiscount));
    } else {
      setBillType('simple');
      setTotalAmount('0');
      setServiceCharge('0');
      setPartsCost('0');
      setFixedDiscount('0');
    }
    setErrors({});
  };

  const existingBill = jobId ? existingBillsByJob.get(jobId) : undefined;
  const isEditing = Boolean(existingBill);

  const previewFinalBill = useMemo(() => {
    if (billType === 'simple') {
      const val = Number(totalAmount || '0');
      return Number.isFinite(val) && val >= 0 ? val : 0;
    }
    const srv = Number(serviceCharge || '0');
    const prt = Number(partsCost || '0');
    const disc = Number(fixedDiscount || '0');
    if (
      !Number.isFinite(srv) ||
      !Number.isFinite(prt) ||
      !Number.isFinite(disc)
    ) {
      return 0;
    }
    return Math.max(0, srv + prt - disc);
  }, [billType, totalAmount, serviceCharge, partsCost, fixedDiscount]);

  const parseNonNegative = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const nextErr: typeof errors = {};
    if (!jobId) {
      nextErr.jobId = t('billingModule.live.billModal.validation.jobRequired');
    }

    let payload: UpsertJobBillPayload | null = null;
    if (billType === 'simple') {
      const total = parseNonNegative(totalAmount);
      if (total === null) {
        nextErr.totalAmount = t(
          'billingModule.live.billModal.validation.amountInvalid'
        );
      } else if (jobId) {
        payload = { jobId, billType: 'simple', totalAmount: total };
      }
    } else {
      const srv = parseNonNegative(serviceCharge);
      const prt = parseNonNegative(partsCost);
      const disc = parseNonNegative(fixedDiscount);
      if (srv === null) {
        nextErr.serviceCharge = t(
          'billingModule.live.billModal.validation.amountInvalid'
        );
      }
      if (prt === null) {
        nextErr.partsCost = t(
          'billingModule.live.billModal.validation.amountInvalid'
        );
      }
      if (disc === null) {
        nextErr.fixedDiscount = t(
          'billingModule.live.billModal.validation.amountInvalid'
        );
      } else if (srv !== null && prt !== null && disc > srv + prt) {
        nextErr.fixedDiscount = t(
          'billingModule.live.billModal.validation.discountExceedsSubtotal'
        );
      } else if (srv !== null && prt !== null && jobId) {
        payload = {
          jobId,
          billType: 'detailed',
          serviceCharge: srv,
          partsCost: prt,
          fixedDiscount: disc,
        };
      }
    }

    if (Object.keys(nextErr).length > 0 || !payload) {
      setErrors(nextErr);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      await onSaveBill(payload);
      onClose();
    } catch (err) {
      setErrors({
        submit:
          err instanceof Error
            ? err.message
            : t('billingModule.live.errors.generic'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        isEditing
          ? t('billingModule.live.billModal.titleEdit')
          : t('billingModule.live.billModal.titleCreate')
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="live-job-bill-form"
            variant="primary"
            disabled={saving || eligibleJobs.length === 0}
          >
            {saving
              ? t('billingModule.live.billModal.saving')
              : isEditing
                ? t('billingModule.live.billModal.submitUpdate')
                : t('billingModule.live.billModal.submitCreate')}
          </Button>
        </>
      }
    >
      <form id="live-job-bill-form" onSubmit={handleSubmit} noValidate>
        <ModalBody className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('billingModule.live.billModal.banner')}</span>
          </div>

          {errors.submit && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{errors.submit}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="bill-job-select"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.live.billModal.jobLabel')}{' '}
              <span className="text-danger-600">*</span>
            </label>
            <select
              id="bill-job-select"
              value={jobId}
              onChange={(e) => handleSelectJob(e.target.value)}
              className={cn(
                selectClasses,
                errors.jobId && 'border-danger-600'
              )}
            >
              <option value="">
                {t('billingModule.live.billModal.selectJobPlaceholder')}
              </option>
              {eligibleJobs.map((job) => {
                const cust = customerMap.get(job.customerId);
                return (
                  <option key={job.id} value={job.id}>
                    {job.jobNumber} · {cust ? cust.name : job.customerId} —{' '}
                    {job.issueSummary}
                  </option>
                );
              })}
            </select>
            {errors.jobId && (
              <p className="mt-1 text-xs font-medium text-danger-text">
                {errors.jobId}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="bill-type-select"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.live.billModal.billTypeLabel')}
            </label>
            <select
              id="bill-type-select"
              value={billType}
              onChange={(e) => setBillType(e.target.value as DbBillType)}
              className={selectClasses}
            >
              <option value="simple">
                {t('billingModule.live.billModal.simpleOption')}
              </option>
              <option value="detailed">
                {t('billingModule.live.billModal.detailedOption')}
              </option>
            </select>
          </div>

          {billType === 'simple' ? (
            <Input
              label={t('billingModule.live.billModal.totalAmountLabel')}
              type="text"
              inputMode="numeric"
              min={0}
              step="1"
              leftAddon="৳"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              error={errors.totalAmount}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label={t('billingModule.live.billModal.serviceChargeLabel')}
                type="text"
              inputMode="numeric"
                min={0}
                step="1"
                leftAddon="৳"
                value={serviceCharge}
                onChange={(e) => setServiceCharge(e.target.value)}
                error={errors.serviceCharge}
              />
              <Input
                label={t('billingModule.live.billModal.partsCostLabel')}
                type="text"
              inputMode="numeric"
                min={0}
                step="1"
                leftAddon="৳"
                value={partsCost}
                onChange={(e) => setPartsCost(e.target.value)}
                error={errors.partsCost}
              />
              <Input
                label={t('billingModule.live.billModal.fixedDiscountLabel')}
                type="text"
              inputMode="numeric"
                min={0}
                step="1"
                leftAddon="৳"
                value={fixedDiscount}
                onChange={(e) => setFixedDiscount(e.target.value)}
                error={errors.fixedDiscount}
              />
            </div>
          )}

          <div className="rounded-lg border border-border-default bg-canvas px-3.5 py-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-text-secondary">
                {t('billingModule.live.billModal.calculatedFinalLabel')}
              </span>
              <span className="text-base font-bold text-text-primary tabular-nums">
                {formatCurrency(previewFinalBill)}
              </span>
            </div>
            {previewFinalBill === 0 && (
              <p className="mt-1 text-[11px] text-text-muted">
                {t('billingModule.live.billModal.noChargeHint')}
              </p>
            )}
          </div>
        </ModalBody>
      </form>
    </Modal>
  );
}
