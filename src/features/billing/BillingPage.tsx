import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  FilePlus2,
  Info,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui';
import { useI18n } from '../../i18n';
import type { DbMemberRole } from '../../types/database.types';
import type { ApplianceRecord } from '../appliances/types/appliance.types';
import { normalizeBdPhone, type CustomerRecord } from '../customers';
import type { ServiceJobRecord } from '../service-jobs';
import type { TechnicianRecord } from '../technicians';
import type { LiveShopStaffMember } from '../technicians/services/techniciansApi';
import { BillFormModal } from './components/BillFormModal';
import { BillingHeader } from './components/BillingHeader';
import { BillingSummaryCards } from './components/BillingSummaryCards';
import { OutstandingPaymentsSection } from './components/OutstandingPaymentsSection';
import { PaymentDetailsDrawer } from './components/PaymentDetailsDrawer';
import {
  PaymentsFilterBar,
  type PaymentMethodFilter,
} from './components/PaymentsFilterBar';
import { PaymentsListSection } from './components/PaymentsListSection';
import { RecordPaymentModal } from './components/RecordPaymentModal';
import {
  fetchLiveBillingData,
  recordShopPayment,
  resolveBillingErrorMessage,
  upsertShopJobBill,
  voidShopPayment,
  type LiveBillingSnapshot,
  type LiveJobBillRecord,
  type LiveJobFinancialSummary,
  type RecordPaymentPayload,
  type UpsertJobBillPayload,
} from './services/billingApi';
import type {
  CollectorOption,
  PaymentRecord,
  RecordPaymentFormValues,
} from './types/billing.types';
import {
  getEligibleCollectors,
  isJobEligibleForPayment,
} from './utils/billingHelpers';
import { localizeBillingDemoNotice } from './utils/billingL10n';

export interface BillingLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
  memberId?: string;
}

export interface BillingRepositoryAdapter {
  fetchLiveBillingData: typeof fetchLiveBillingData;
  upsertShopJobBill: typeof upsertShopJobBill;
  recordShopPayment: typeof recordShopPayment;
  voidShopPayment: typeof voidShopPayment;
}

const DEFAULT_BILLING_REPOSITORY: BillingRepositoryAdapter = {
  fetchLiveBillingData,
  upsertShopJobBill,
  recordShopPayment,
  voidShopPayment,
};

export interface BillingPageProps {
  serviceJobs: ServiceJobRecord[];
  payments: PaymentRecord[];
  customers: CustomerRecord[];
  appliances: ApplianceRecord[];
  technicians: TechnicianRecord[];
  demoNotice?: string | null;
  onDismissNotice?: () => void;
  liveContext?: BillingLiveContext | null;
  onRefreshRelated?: () => Promise<void>;
  repository?: BillingRepositoryAdapter;
  onRecordPayment: (values: RecordPaymentFormValues) => void;
  onNavigateToJob: (jobId: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
}

type BillingLiveNoticeState =
  | { kind: 'billSaved'; jobNumber: string; finalBill: number; dueAmount: number }
  | {
      kind: 'paymentRecorded';
      paymentCode: string;
      amount: number;
      dueAmount: number;
    }
  | { kind: 'paymentVoided'; paymentCode: string; dueAmount: number };

export function BillingPage({
  serviceJobs,
  payments: demoPayments,
  customers,
  appliances,
  technicians,
  demoNotice = null,
  onDismissNotice,
  liveContext = null,
  onRefreshRelated,
  repository = DEFAULT_BILLING_REPOSITORY,
  onRecordPayment,
  onNavigateToJob,
  onNavigateToCustomer,
}: BillingPageProps) {
  const { locale, t, formatCurrency, formatNumber } = useI18n();
  const isLiveMode = Boolean(liveContext);
  const canReadLedger = !isLiveMode || liveContext?.memberRole !== 'technician';

  const [liveSnapshot, setLiveSnapshot] = useState<LiveBillingSnapshot>({
    summaries: [],
    bills: [],
    payments: [],
    staffMembers: [],
  });
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);

  const [liveNotice, setLiveNotice] = useState<BillingLiveNoticeState | null>(
    null
  );
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [preselectedBillJobId, setPreselectedBillJobId] = useState<
    string | null
  >(null);

  const [voidInFlight, setVoidInFlight] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMethod, setSelectedMethod] =
    useState<PaymentMethodFilter>('All');
  const [selectedCollectorId, setSelectedCollectorId] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
    null
  );
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [preselectedJobId, setPreselectedJobId] = useState<string | null>(null);

  const liveOrgId = liveContext?.organizationId ?? null;
  const liveMemberRole = liveContext?.memberRole;
  const tRef = useRef(t);
  tRef.current = t;

  const loadLiveBilling = useCallback(async () => {
    if (!liveOrgId || !liveMemberRole) return;
    const seq = ++fetchSeqRef.current;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const snapshot = await repository.fetchLiveBillingData(liveOrgId, {
        memberRole: liveMemberRole,
      });
      if (seq !== fetchSeqRef.current) return;
      setLiveSnapshot(snapshot);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setLiveSnapshot({
        summaries: [],
        bills: [],
        payments: [],
        staffMembers: [],
      });
      setLiveError(resolveBillingErrorMessage(err, tRef.current));
    } finally {
      if (seq === fetchSeqRef.current) {
        setLiveLoading(false);
      }
    }
  }, [liveMemberRole, liveOrgId, repository]);

  useEffect(() => {
    if (!isLiveMode || !liveContext?.organizationId) {
      setLiveSnapshot({
        summaries: [],
        bills: [],
        payments: [],
        staffMembers: [],
      });
      setLiveLoading(false);
      setLiveError(null);
      return;
    }
    void loadLiveBilling();
  }, [isLiveMode, liveContext?.organizationId, loadLiveBilling]);

  const effectivePayments = isLiveMode ? liveSnapshot.payments : demoPayments;

  const jobMap = useMemo(
    () => new Map(serviceJobs.map((j) => [j.id, j])),
    [serviceJobs]
  );
  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );
  const applianceMap = useMemo(
    () => new Map(appliances.map((a) => [a.id, a])),
    [appliances]
  );

  const summaryByJobId = useMemo(() => {
    const map = new Map<string, LiveJobFinancialSummary>();
    for (const row of liveSnapshot.summaries) {
      map.set(row.job_id, row);
    }
    return map;
  }, [liveSnapshot.summaries]);

  const existingBillsByJob = useMemo(() => {
    const map = new Map<string, LiveJobBillRecord>();
    for (const bill of liveSnapshot.bills) {
      map.set(bill.jobId, bill);
    }
    return map;
  }, [liveSnapshot.bills]);

  // Synchronize live ServiceJobs financial numbers directly from v_job_financial_summary when available
  const effectiveServiceJobs = useMemo(() => {
    if (!isLiveMode || !canReadLedger || liveSnapshot.summaries.length === 0) {
      return serviceJobs;
    }
    return serviceJobs.map((job) => {
      const s = summaryByJobId.get(job.id);
      if (!s) return job;
      const mappedStatus: ServiceJobRecord['paymentStatus'] =
        s.job_payment_status === 'Paid'
          ? 'Paid'
          : s.job_payment_status === 'Partial' ||
              s.job_payment_status === 'Advance Collected'
            ? 'Partial'
            : s.job_payment_status === 'No Charge'
              ? 'No Charge'
              : 'Unpaid';
      return {
        ...job,
        billAmount:
          s.effective_final_bill !== null ? Number(s.effective_final_bill) : 0,
        paidAmount: Number(s.net_paid ?? 0),
        paymentStatus: mappedStatus,
      };
    });
  }, [
    canReadLedger,
    isLiveMode,
    liveSnapshot.summaries.length,
    serviceJobs,
    summaryByJobId,
  ]);

  const currentTechnicianMember: LiveShopStaffMember | null = useMemo(() => {
    if (!isLiveMode || liveContext?.memberRole !== 'technician') return null;
    return (
      liveSnapshot.staffMembers.find((m) => m.id === liveContext.memberId) ??
      null
    );
  }, [isLiveMode, liveContext, liveSnapshot.staffMembers]);

  const canTechnicianSelfCollect = Boolean(
    currentTechnicianMember &&
      currentTechnicianMember.accountStatus === 'Active' &&
      currentTechnicianMember.canCollectPayment
  );

  const canRecordPayment = !isLiveMode
    ? true
    : canReadLedger || canTechnicianSelfCollect;

  const editableBillJobs = useMemo(() => {
    if (!isLiveMode || !canReadLedger) return [];
    return effectiveServiceJobs.filter((job) => {
      if (job.status === 'Cancelled') return false;
      const summary = summaryByJobId.get(job.id);
      const totalPaid = summary ? Number(summary.total_paid ?? 0) : job.paidAmount;
      return !existingBillsByJob.has(job.id) || totalPaid === 0;
    });
  }, [
    canReadLedger,
    effectiveServiceJobs,
    existingBillsByJob,
    isLiveMode,
    summaryByJobId,
  ]);

  const eligiblePaymentJobsCount = useMemo(() => {
    if (!isLiveMode) {
      return effectiveServiceJobs.filter((j) => isJobEligibleForPayment(j))
        .length;
    }
    if (!canReadLedger) {
      return effectiveServiceJobs.filter(
        (j) =>
          j.status !== 'Cancelled' &&
          (j.primaryTechnicianId === liveContext?.memberId ||
            (Boolean(liveContext?.memberId) &&
              j.supportingTechnicianIds.includes(liveContext!.memberId!)))
      ).length;
    }
    return effectiveServiceJobs.filter(
      (j) =>
        j.status !== 'Cancelled' &&
        j.paymentStatus !== 'No Charge' &&
        (j.billAmount === 0 || j.billAmount - j.paidAmount > 0)
    ).length;
  }, [canReadLedger, effectiveServiceJobs, isLiveMode, liveContext]);

  const collectorFilterOptions = useMemo(() => {
    const map = new Map<string, CollectorOption>();
    if (!isLiveMode) {
      getEligibleCollectors(technicians).forEach((col) => map.set(col.id, col));
    } else {
      liveSnapshot.staffMembers
        .filter((m) => m.accountStatus === 'Active')
        .forEach((m) =>
          map.set(m.id, {
            id: m.id,
            name: m.name,
            role:
              m.role === 'owner'
                ? 'Owner'
                : m.role === 'manager'
                  ? 'Manager'
                  : 'Technician',
          })
        );
    }
    effectivePayments.forEach((p) => {
      if (!map.has(p.collectedById)) {
        map.set(p.collectedById, {
          id: p.collectedById,
          name: p.collectedByName,
          role: p.collectedByRole,
        });
      }
    });
    return Array.from(map.values());
  }, [effectivePayments, isLiveMode, liveSnapshot.staffMembers, technicians]);

  const filteredPayments = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return effectivePayments.filter((payment) => {
      if (
        selectedMethod !== 'All' &&
        payment.paymentMethod !== selectedMethod
      ) {
        return false;
      }

      if (
        selectedCollectorId !== 'All' &&
        payment.collectedById !== selectedCollectorId
      ) {
        return false;
      }

      if (dateFrom && payment.paymentDate < dateFrom) {
        return false;
      }

      if (dateTo && payment.paymentDate > dateTo) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const job = jobMap.get(payment.jobId) ?? null;
      const customer = job ? (customerMap.get(job.customerId) ?? null) : null;

      const matchesPaymentId =
        payment.paymentCode.toLowerCase().includes(trimmed) ||
        payment.id.toLowerCase().includes(trimmed);
      const matchesRef =
        (payment.transactionId ?? '').toLowerCase().includes(trimmed) ||
        (payment.referenceNote ?? '').toLowerCase().includes(trimmed);
      const matchesJobId =
        (job?.jobNumber ?? '').toLowerCase().includes(trimmed) ||
        payment.jobId.toLowerCase().includes(trimmed);
      const matchesCustomerName = (customer?.name ?? '')
        .toLowerCase()
        .includes(trimmed);
      const matchesCustomerPhone =
        Boolean(customer) &&
        compactPhoneQuery.length > 0 &&
        (normalizeBdPhone(customer?.phone ?? '').includes(compactPhoneQuery) ||
          normalizeBdPhone(customer?.alternativePhone ?? '').includes(
            compactPhoneQuery
          ));

      return (
        matchesPaymentId ||
        matchesRef ||
        matchesJobId ||
        matchesCustomerName ||
        matchesCustomerPhone
      );
    });
  }, [
    effectivePayments,
    jobMap,
    customerMap,
    searchQuery,
    selectedMethod,
    selectedCollectorId,
    dateFrom,
    dateTo,
  ]);

  const selectedPayment = useMemo(
    () => effectivePayments.find((p) => p.id === selectedPaymentId) ?? null,
    [effectivePayments, selectedPaymentId]
  );

  const selectedPaymentJob = useMemo(
    () =>
      selectedPayment
        ? (effectiveServiceJobs.find((j) => j.id === selectedPayment.jobId) ??
          null)
        : null,
    [selectedPayment, effectiveServiceJobs]
  );

  const selectedPaymentCustomer = useMemo(
    () =>
      selectedPaymentJob
        ? (customerMap.get(selectedPaymentJob.customerId) ?? null)
        : null,
    [selectedPaymentJob, customerMap]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedMethod !== 'All' ||
    selectedCollectorId !== 'All' ||
    dateFrom.length > 0 ||
    dateTo.length > 0;

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedMethod('All');
    setSelectedCollectorId('All');
    setDateFrom('');
    setDateTo('');
  };

  const handleOpenRecordPayment = (jobId: string | null = null) => {
    if (!canRecordPayment) return;
    setPreselectedJobId(jobId);
    setRecordModalOpen(true);
  };

  const handleOpenManageBill = (jobId: string | null = null) => {
    if (!isLiveMode || !canReadLedger) return;
    setPreselectedBillJobId(jobId);
    setBillModalOpen(true);
  };

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([
      loadLiveBilling(),
      onRefreshRelated ? onRefreshRelated() : Promise.resolve(),
    ]);
  }, [loadLiveBilling, onRefreshRelated]);

  const handleLiveSaveBill = async (payload: UpsertJobBillPayload) => {
    if (!liveContext) return;
    try {
      const result = await repository.upsertShopJobBill(
        liveContext.organizationId,
        payload
      );
      await handleRefreshAll();
      const job = jobMap.get(payload.jobId);
      setLiveNotice({
        kind: 'billSaved',
        jobNumber: job?.jobNumber ?? '',
        finalBill: result.finalBill,
        dueAmount: result.dueAmount,
      });
    } catch (err) {
      throw new Error(resolveBillingErrorMessage(err, t));
    }
  };

  const handleLiveConfirmPayment = async (payload: RecordPaymentPayload) => {
    if (!liveContext) return;
    try {
      const result = await repository.recordShopPayment(
        liveContext.organizationId,
        payload
      );
      await handleRefreshAll();
      setLiveNotice({
        kind: 'paymentRecorded',
        paymentCode: result.paymentCode,
        amount: result.amount,
        dueAmount: result.dueAmount,
      });
    } catch (err) {
      throw new Error(resolveBillingErrorMessage(err, t));
    }
  };

  const handleLiveVoidPayment = async (
    payment: PaymentRecord,
    reason: string
  ) => {
    if (!liveContext || voidInFlight) return;
    setVoidInFlight(true);
    setVoidError(null);
    try {
      const result = await repository.voidShopPayment(
        liveContext.organizationId,
        payment.jobId,
        payment.id,
        reason
      );
      await handleRefreshAll();
      setLiveNotice({
        kind: 'paymentVoided',
        paymentCode: result.paymentCode,
        dueAmount: result.dueAmount,
      });
    } catch (err) {
      const msg = resolveBillingErrorMessage(err, t);
      setVoidError(msg);
      throw err;
    } finally {
      setVoidInFlight(false);
    }
  };

  const bannerNoticeText = useMemo(() => {
    if (!isLiveMode) {
      return localizeBillingDemoNotice(demoNotice, t, formatCurrency, locale);
    }
    if (!liveNotice) return null;
    switch (liveNotice.kind) {
      case 'billSaved':
        return t('billingModule.live.notices.billSaved', {
          jobNumber: liveNotice.jobNumber,
          finalBill: formatCurrency(liveNotice.finalBill),
          dueAmount: formatCurrency(liveNotice.dueAmount),
        });
      case 'paymentRecorded':
        return t('billingModule.live.notices.paymentRecorded', {
          paymentCode: liveNotice.paymentCode,
          amount: formatCurrency(liveNotice.amount),
          dueAmount: formatCurrency(liveNotice.dueAmount),
        });
      case 'paymentVoided':
        return t('billingModule.live.notices.paymentVoided', {
          paymentCode: liveNotice.paymentCode,
          dueAmount: formatCurrency(liveNotice.dueAmount),
        });
    }
  }, [demoNotice, formatCurrency, isLiveMode, liveNotice, locale, t]);

  return (
    <div className="space-y-6">
      <BillingHeader
        eligibleDueJobsCount={eligiblePaymentJobsCount}
        onRecordPaymentClick={() => handleOpenRecordPayment(null)}
        isLiveMode={isLiveMode}
        canManageBills={canReadLedger}
        canRecordPayment={canRecordPayment}
        editableBillsCount={editableBillJobs.length}
        onManageBillClick={() => handleOpenManageBill(null)}
        onRefresh={isLiveMode ? () => void handleRefreshAll() : undefined}
        isRefreshing={liveLoading}
      />

      {isLiveMode && liveContext && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-2.5 text-xs text-info-text"
        >
          <span className="inline-flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {t('billingModule.live.banner', {
                shopName: liveContext.shopName,
              })}
            </span>
          </span>
        </div>
      )}

      {bannerNoticeText && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-xs font-medium text-success-text"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {bannerNoticeText}
          </span>
          {(isLiveMode ? liveNotice : onDismissNotice) && (
            <button
              type="button"
              onClick={() => {
                if (isLiveMode) setLiveNotice(null);
                else onDismissNotice?.();
              }}
              aria-label={t('billingModule.notices.dismiss')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {isLiveMode && liveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {t('billingModule.live.errorTitle')}
              </p>
              <p className="mt-0.5">{liveError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleRefreshAll()}
          >
            {t('billingModule.live.retryButton')}
          </Button>
        </div>
      )}

      {/* Technician Restricted Financial View (enforces RLS isolation + optional allowed self-collection) */}
      {isLiveMode && !canReadLedger ? (
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <div className="flex items-start gap-3">
              <Lock
                className="mt-0.5 h-5 w-5 shrink-0 text-text-muted"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {t('billingModule.live.technicianRestrictedTitle')}
                </h3>
                <p className="mt-1 text-xs leading-5 text-text-secondary">
                  {t('billingModule.live.technicianRestrictedBody')}
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {canTechnicianSelfCollect ? (
                  <ShieldCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                    aria-hidden="true"
                  />
                ) : (
                  <Lock
                    className="mt-0.5 h-5 w-5 shrink-0 text-danger-text"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    {t('billingModule.live.technicianCollectionCardTitle')}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-text-secondary">
                    {canTechnicianSelfCollect
                      ? t('billingModule.live.technicianCollectionCardDesc')
                      : t('billingModule.live.technicianPermissionBlocked')}
                  </p>
                </div>
              </div>

              {canTechnicianSelfCollect && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={eligiblePaymentJobsCount === 0}
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => handleOpenRecordPayment(null)}
                >
                  {t('billingModule.header.recordPaymentButton')}
                </Button>
              )}
            </div>
          </Card>
        </div>
      ) : (
        <>
          <BillingSummaryCards
            serviceJobs={effectiveServiceJobs}
            payments={effectivePayments}
            liveFinancialSummaries={
              isLiveMode ? liveSnapshot.summaries : undefined
            }
          />

          {/* Pre-Payment Bill Creation / Edit Strip (Live Mode Owner/Manager) */}
          {isLiveMode && canReadLedger && editableBillJobs.length > 0 && (
            <Card padded={false} className="overflow-hidden">
              <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <CardTitle>
                    {t('billingModule.live.unbilledJobsTitle', {
                      count: formatNumber(editableBillJobs.length),
                    })}
                  </CardTitle>
                  <CardDescription>
                    {t('billingModule.live.unbilledJobsDescription')}
                  </CardDescription>
                </div>
              </CardHeader>

              <div className="divide-y divide-subtle">
                {editableBillJobs.slice(0, 6).map((job) => {
                  const customer = customerMap.get(job.customerId);
                  const existingBill = existingBillsByJob.get(job.id);
                  return (
                    <div
                      key={job.id}
                      className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigateToJob(job.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline tabular-nums"
                          >
                            {job.jobNumber}
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="text-sm font-semibold text-text-primary">
                            {customer ? customer.name : job.customerId}
                          </span>
                          {existingBill ? (
                            <Badge variant="neutral" pill={false}>
                              {formatCurrency(existingBill.finalBill)}
                            </Badge>
                          ) : (
                            <Badge variant="warning" pill={false}>
                              {t('serviceJobsModule.live.unbilledLabel')}
                            </Badge>
                          )}
                        </div>
                        <p className="truncate text-xs text-text-secondary">
                          {job.issueSummary}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={
                            <FilePlus2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                          onClick={() => handleOpenManageBill(job.id)}
                        >
                          {existingBill
                            ? t('billingModule.live.editBillButton')
                            : t('billingModule.live.createBillButton')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                          onClick={() => handleOpenRecordPayment(job.id)}
                        >
                          {t('billingModule.outstanding.recordPaymentButton')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <OutstandingPaymentsSection
            serviceJobs={effectiveServiceJobs}
            customerMap={customerMap}
            applianceMap={applianceMap}
            onRecordPaymentForJob={(jobId) => handleOpenRecordPayment(jobId)}
            onNavigateToJob={onNavigateToJob}
          />

          <section
            aria-label={t('billingModule.section.historyAria')}
            className="space-y-4"
          >
            <div>
              <h3 className="text-base font-semibold text-text-primary">
                {t('billingModule.section.historyTitle')}
              </h3>
              <p className="mt-0.5 text-xs text-text-muted">
                {t('billingModule.section.historySubtitle')}
              </p>
            </div>

            <PaymentsFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedMethod={selectedMethod}
              onMethodChange={setSelectedMethod}
              selectedCollectorId={selectedCollectorId}
              onCollectorChange={setSelectedCollectorId}
              dateFrom={dateFrom}
              onDateFromChange={setDateFrom}
              dateTo={dateTo}
              onDateToChange={setDateTo}
              collectorOptions={collectorFilterOptions}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
              resultCount={filteredPayments.length}
              totalCount={effectivePayments.length}
            />

            {isLiveMode && liveLoading && effectivePayments.length === 0 ? (
              <div className="rounded-xl border border-border-default bg-surface px-5 py-10 text-center">
                <p className="text-sm font-semibold text-text-primary">
                  {t('billingModule.live.loadingTitle')}
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  {t('billingModule.live.loadingDescription', {
                    shopName: liveContext?.shopName ?? '',
                  })}
                </p>
              </div>
            ) : (
              <PaymentsListSection
                payments={filteredPayments}
                totalPaymentsCount={effectivePayments.length}
                jobMap={jobMap}
                customerMap={customerMap}
                isLoading={isLiveMode && liveLoading}
                onSelectPayment={(payment) => {
                  setVoidError(null);
                  setSelectedPaymentId(payment.id);
                }}
                onClearFilters={handleClearFilters}
                onRecordPaymentClick={() => handleOpenRecordPayment(null)}
              />
            )}
          </section>
        </>
      )}

      <PaymentDetailsDrawer
        payment={selectedPayment}
        job={selectedPaymentJob}
        customer={selectedPaymentCustomer}
        isLiveMode={isLiveMode}
        memberRole={liveContext?.memberRole}
        onVoidPayment={handleLiveVoidPayment}
        voidInFlight={voidInFlight}
        voidError={voidError}
        onDismissVoidError={() => setVoidError(null)}
        onClose={() => {
          setVoidError(null);
          setSelectedPaymentId(null);
        }}
        onNavigateToJob={onNavigateToJob}
        onNavigateToCustomer={onNavigateToCustomer}
      />

      <RecordPaymentModal
        open={recordModalOpen}
        onClose={() => {
          setRecordModalOpen(false);
          setPreselectedJobId(null);
        }}
        serviceJobs={effectiveServiceJobs}
        customerMap={customerMap}
        technicians={technicians}
        initialJobId={preselectedJobId}
        isLiveMode={isLiveMode}
        memberRole={liveContext?.memberRole}
        currentMemberId={liveContext?.memberId ?? null}
        staffMembers={liveSnapshot.staffMembers}
        onConfirmPayment={onRecordPayment}
        onConfirmLivePayment={handleLiveConfirmPayment}
      />

      {isLiveMode && canReadLedger && (
        <BillFormModal
          open={billModalOpen}
          onClose={() => {
            setBillModalOpen(false);
            setPreselectedBillJobId(null);
          }}
          eligibleJobs={editableBillJobs}
          existingBillsByJob={existingBillsByJob}
          customerMap={customerMap}
          initialJobId={preselectedBillJobId}
          onSaveBill={handleLiveSaveBill}
        />
      )}
    </div>
  );
}
