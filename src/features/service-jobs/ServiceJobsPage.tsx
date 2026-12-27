import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import { Button } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { DbMemberRole } from '../../types/database.types';
import type { ApplianceRecord } from '../appliances/types/appliance.types';
import { normalizeBdPhone, type CustomerRecord } from '../customers';
import type { SelectableTechnician } from './components/CreateServiceJobModal';
import { JobDetailsDrawer } from './components/JobDetailsDrawer';
import {
  ServiceJobsFilterBar,
  type JobApplianceTypeFilter,
  type JobPaymentStatusFilter,
  type JobStatusFilter,
} from './components/ServiceJobsFilterBar';
import { ServiceJobsHeader } from './components/ServiceJobsHeader';
import { ServiceJobsListSection } from './components/ServiceJobsListSection';
import { ServiceJobSummaryCards } from './components/ServiceJobSummaryCards';
import {
  addShopJobWorkNote,
  assignShopJobTechnicians,
  fetchShopServiceJobs,
  fetchShopTechniciansForJobs,
  resolveServiceJobsErrorMessage,
  transitionShopJobStatus,
} from './services/serviceJobsApi';
import type {
  CancelReasonCode,
  OnHoldReasonCode,
  ServiceJobRecord,
  ServiceJobStatus,
} from './types/serviceJob.types';
import { resolveJobEntities } from './utils/serviceJobHelpers';
import {
  getServiceJobStatusLabel,
  localizeJobDemoNotice,
} from './utils/serviceJobL10n';

export interface ServiceJobsLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
  memberId?: string;
}

export interface ServiceJobsRepositoryAdapter {
  fetchShopServiceJobs: typeof fetchShopServiceJobs;
  fetchShopTechniciansForJobs: typeof fetchShopTechniciansForJobs;
  transitionShopJobStatus: typeof transitionShopJobStatus;
  assignShopJobTechnicians: typeof assignShopJobTechnicians;
  addShopJobWorkNote: typeof addShopJobWorkNote;
}

const DEFAULT_SERVICE_JOBS_REPOSITORY: ServiceJobsRepositoryAdapter = {
  fetchShopServiceJobs,
  fetchShopTechniciansForJobs,
  transitionShopJobStatus,
  assignShopJobTechnicians,
  addShopJobWorkNote,
};

export type ServiceJobsLiveNotice = {
  kind: 'created' | 'statusUpdated' | 'assignmentUpdated' | 'workNoteAdded';
  jobNumber: string;
  status?: ServiceJobStatus;
};

export interface ServiceJobsPageProps {
  jobs: ServiceJobRecord[];
  customers: CustomerRecord[];
  appliances: ApplianceRecord[];
  technicians: SelectableTechnician[];
  initialJobId?: string | null;
  onInitialJobHandled?: () => void;
  initialApplianceType?: JobApplianceTypeFilter | null;
  onInitialApplianceTypeHandled?: () => void;
  demoNotice?: string | null;
  onDismissNotice?: () => void;
  liveContext?: ServiceJobsLiveContext | null;
  externalLiveState?: {
    isLoading: boolean;
    error: string | null;
    onRefresh: () => void | Promise<void>;
  };
  liveNotice?: ServiceJobsLiveNotice | null;
  onDismissLiveNotice?: () => void;
  repository?: ServiceJobsRepositoryAdapter;
  onNewJobClick: () => void;
  onCreateFollowUpJob: (job: ServiceJobRecord) => void;
  onUpdateStatus: (
    jobId: string,
    nextStatus: ServiceJobStatus,
    options?: {
      reasonCode?: OnHoldReasonCode | CancelReasonCode;
      note?: string;
      isWorkflowException?: boolean;
    }
  ) => void;
  onUpdateAssignment: (
    jobId: string,
    primaryTechnicianId: string | null,
    supportingTechnicianIds: string[]
  ) => void;
  onAddWorkNote: (jobId: string, note: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
  onNavigateToAppliance: (applianceId: string) => void;
}

export function ServiceJobsPage({
  jobs,
  customers,
  appliances,
  technicians,
  initialJobId = null,
  onInitialJobHandled,
  initialApplianceType = null,
  onInitialApplianceTypeHandled,
  demoNotice = null,
  onDismissNotice,
  liveContext = null,
  externalLiveState,
  liveNotice = null,
  onDismissLiveNotice,
  repository = DEFAULT_SERVICE_JOBS_REPOSITORY,
  onNewJobClick,
  onCreateFollowUpJob,
  onUpdateStatus,
  onUpdateAssignment,
  onAddWorkNote,
  onNavigateToCustomer,
  onNavigateToAppliance,
}: ServiceJobsPageProps) {
  const { t } = useI18n();
  const isLiveMode = Boolean(liveContext);
  const usesExternalLive = Boolean(isLiveMode && externalLiveState);

  const [ownLiveJobs, setOwnLiveJobs] = useState<ServiceJobRecord[]>([]);
  const [ownLiveTechs, setOwnLiveTechs] = useState<SelectableTechnician[]>([]);
  const [ownLiveLoading, setOwnLiveLoading] = useState(false);
  const [ownLiveError, setOwnLiveError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);

  const [localLiveNotice, setLocalLiveNotice] =
    useState<ServiceJobsLiveNotice | null>(null);
  const [actionInFlight, setActionInFlight] = useState<
    'status' | 'assignment' | 'workNote' | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<JobStatusFilter>('All');
  const [selectedApplianceType, setSelectedApplianceType] =
    useState<JobApplianceTypeFilter>('All');
  const [selectedTechnicianId, setSelectedTechnicianId] = useState('All');
  const [selectedPaymentStatus, setSelectedPaymentStatus] =
    useState<JobPaymentStatusFilter>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  const liveOrgId = liveContext?.organizationId ?? null;
  const liveMemberRole = liveContext?.memberRole;
  const tRef = useRef(t);
  tRef.current = t;

  const loadOwnLiveJobs = useCallback(async () => {
    if (!liveOrgId || usesExternalLive) return;
    const seq = ++fetchSeqRef.current;
    setOwnLiveLoading(true);
    setOwnLiveError(null);
    try {
      const [fetchedJobs, fetchedTechs] = await Promise.all([
        repository.fetchShopServiceJobs(liveOrgId, {
          memberRole: liveMemberRole,
        }),
        repository.fetchShopTechniciansForJobs(liveOrgId),
      ]);
      if (seq !== fetchSeqRef.current) return;
      setOwnLiveJobs(fetchedJobs);
      setOwnLiveTechs(fetchedTechs);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setOwnLiveJobs([]);
      setOwnLiveError(resolveServiceJobsErrorMessage(err, tRef.current));
    } finally {
      if (seq === fetchSeqRef.current) {
        setOwnLiveLoading(false);
      }
    }
  }, [liveMemberRole, liveOrgId, repository, usesExternalLive]);

  useEffect(() => {
    if (!isLiveMode || usesExternalLive) {
      setOwnLiveJobs([]);
      setOwnLiveTechs([]);
      setOwnLiveLoading(false);
      setOwnLiveError(null);
      return;
    }
    void loadOwnLiveJobs();
  }, [isLiveMode, usesExternalLive, loadOwnLiveJobs]);

  useEffect(() => {
    if (!initialJobId) return;
    setSelectedJobId(initialJobId);
    onInitialJobHandled?.();
  }, [initialJobId, onInitialJobHandled]);

  useEffect(() => {
    if (!initialApplianceType) return;
    setSelectedApplianceType(initialApplianceType);
    onInitialApplianceTypeHandled?.();
  }, [initialApplianceType, onInitialApplianceTypeHandled]);

  const effectiveJobs = isLiveMode
    ? usesExternalLive
      ? jobs
      : ownLiveJobs
    : jobs;

  const effectiveTechnicians = isLiveMode
    ? usesExternalLive
      ? technicians
      : ownLiveTechs
    : technicians;

  const effectiveLoading = isLiveMode
    ? usesExternalLive
      ? Boolean(externalLiveState?.isLoading)
      : ownLiveLoading
    : false;

  const effectiveError = isLiveMode
    ? usesExternalLive
      ? (externalLiveState?.error ?? null)
      : ownLiveError
    : null;

  const handleRefreshLive = useCallback(async () => {
    if (!isLiveMode) return;
    if (usesExternalLive) {
      await externalLiveState?.onRefresh();
    } else {
      await loadOwnLiveJobs();
    }
  }, [externalLiveState, isLiveMode, loadOwnLiveJobs, usesExternalLive]);

  const canCreateJob = !isLiveMode || liveContext?.memberRole !== 'technician';
  const hideFinancials = Boolean(
    isLiveMode && liveContext?.memberRole === 'technician'
  );

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );
  const applianceMap = useMemo(
    () => new Map(appliances.map((a) => [a.id, a])),
    [appliances]
  );
  const technicianMap = useMemo(
    () => new Map(effectiveTechnicians.map((tech) => [tech.id, tech])),
    [effectiveTechnicians]
  );

  const filteredJobs = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return effectiveJobs.filter((job) => {
      if (selectedStatus !== 'All' && job.status !== selectedStatus) {
        return false;
      }

      const {
        customer,
        appliance,
        primaryTechnician,
        supportingTechnicians,
      } = resolveJobEntities(job, customerMap, applianceMap, technicianMap);

      if (
        selectedApplianceType !== 'All' &&
        appliance?.applianceType !== selectedApplianceType
      ) {
        return false;
      }

      if (selectedTechnicianId === 'Unassigned') {
        if (job.primaryTechnicianId !== null) return false;
      } else if (selectedTechnicianId !== 'All') {
        const isPrimary = job.primaryTechnicianId === selectedTechnicianId;
        const isSupporting = job.supportingTechnicianIds.includes(
          selectedTechnicianId
        );
        if (!isPrimary && !isSupporting) return false;
      }

      if (
        !hideFinancials &&
        selectedPaymentStatus !== 'All' &&
        job.paymentStatus !== selectedPaymentStatus
      ) {
        return false;
      }

      if (dateFrom && job.scheduledDate < dateFrom) {
        return false;
      }

      if (dateTo && job.scheduledDate > dateTo) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const matchesJobId =
        job.jobNumber.toLowerCase().includes(trimmed) ||
        job.id.toLowerCase().includes(trimmed);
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
      const matchesAppliance =
        (appliance?.applianceCode ?? '').toLowerCase().includes(trimmed) ||
        (appliance?.brand ?? '').toLowerCase().includes(trimmed) ||
        (appliance?.model ?? '').toLowerCase().includes(trimmed);
      const matchesTech =
        (primaryTechnician?.name ?? '').toLowerCase().includes(trimmed) ||
        supportingTechnicians.some((tech) =>
          tech.name.toLowerCase().includes(trimmed)
        );

      return (
        matchesJobId ||
        matchesCustomerName ||
        matchesCustomerPhone ||
        matchesAppliance ||
        matchesTech
      );
    });
  }, [
    effectiveJobs,
    customerMap,
    applianceMap,
    technicianMap,
    searchQuery,
    selectedStatus,
    selectedApplianceType,
    selectedTechnicianId,
    selectedPaymentStatus,
    hideFinancials,
    dateFrom,
    dateTo,
  ]);

  const selectedJob = useMemo(
    () => effectiveJobs.find((j) => j.id === selectedJobId) ?? null,
    [effectiveJobs, selectedJobId]
  );

  const selectedEntities = useMemo(
    () =>
      selectedJob
        ? resolveJobEntities(
            selectedJob,
            customerMap,
            applianceMap,
            technicianMap
          )
        : { customer: null, appliance: null },
    [selectedJob, customerMap, applianceMap, technicianMap]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedStatus !== 'All' ||
    selectedApplianceType !== 'All' ||
    selectedTechnicianId !== 'All' ||
    (!hideFinancials && selectedPaymentStatus !== 'All') ||
    dateFrom.length > 0 ||
    dateTo.length > 0;

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedStatus('All');
    setSelectedApplianceType('All');
    setSelectedTechnicianId('All');
    setSelectedPaymentStatus('All');
    setDateFrom('');
    setDateTo('');
  };

  const handleDrawerUpdateStatus = async (
    jobId: string,
    nextStatus: ServiceJobStatus,
    options?: {
      reasonCode?: OnHoldReasonCode | CancelReasonCode;
      note?: string;
      isWorkflowException?: boolean;
    }
  ) => {
    if (!isLiveMode || !liveContext) {
      onUpdateStatus(jobId, nextStatus, options);
      return;
    }

    const targetJob = effectiveJobs.find((j) => j.id === jobId);
    setActionInFlight('status');
    setActionError(null);
    try {
      const result = await repository.transitionShopJobStatus(
        liveContext.organizationId,
        jobId,
        nextStatus,
        options
      );
      await handleRefreshLive();
      setLocalLiveNotice({
        kind: 'statusUpdated',
        jobNumber: targetJob?.jobNumber ?? '',
        status: result.newStatus,
      });
    } catch (err) {
      const message = resolveServiceJobsErrorMessage(err, t);
      setActionError(message);
      throw err;
    } finally {
      setActionInFlight(null);
    }
  };

  const handleDrawerUpdateAssignment = async (
    jobId: string,
    primaryTechnicianId: string | null,
    supportingTechnicianIds: string[]
  ) => {
    if (!isLiveMode || !liveContext) {
      onUpdateAssignment(jobId, primaryTechnicianId, supportingTechnicianIds);
      return;
    }

    const targetJob = effectiveJobs.find((j) => j.id === jobId);
    setActionInFlight('assignment');
    setActionError(null);
    try {
      await repository.assignShopJobTechnicians(
        liveContext.organizationId,
        jobId,
        primaryTechnicianId,
        supportingTechnicianIds
      );
      await handleRefreshLive();
      setLocalLiveNotice({
        kind: 'assignmentUpdated',
        jobNumber: targetJob?.jobNumber ?? '',
      });
    } catch (err) {
      const message = resolveServiceJobsErrorMessage(err, t);
      setActionError(message);
      throw err;
    } finally {
      setActionInFlight(null);
    }
  };

  const handleDrawerAddWorkNote = async (jobId: string, note: string) => {
    if (!isLiveMode || !liveContext) {
      onAddWorkNote(jobId, note);
      return;
    }

    const targetJob = effectiveJobs.find((j) => j.id === jobId);
    setActionInFlight('workNote');
    setActionError(null);
    try {
      await repository.addShopJobWorkNote(
        liveContext.organizationId,
        jobId,
        note
      );
      await handleRefreshLive();
      setLocalLiveNotice({
        kind: 'workNoteAdded',
        jobNumber: targetJob?.jobNumber ?? '',
      });
    } catch (err) {
      const message = resolveServiceJobsErrorMessage(err, t);
      setActionError(message);
      throw err;
    } finally {
      setActionInFlight(null);
    }
  };

  const activeLiveNotice = localLiveNotice ?? liveNotice;
  const resolvedLiveNoticeText = useMemo(() => {
    if (!activeLiveNotice) return null;
    switch (activeLiveNotice.kind) {
      case 'created':
        return t('serviceJobsModule.live.notices.created', {
          jobNumber: activeLiveNotice.jobNumber,
          status: activeLiveNotice.status
            ? getServiceJobStatusLabel(activeLiveNotice.status, t)
            : '',
        });
      case 'statusUpdated':
        return t('serviceJobsModule.live.notices.statusUpdated', {
          jobNumber: activeLiveNotice.jobNumber,
          status: activeLiveNotice.status
            ? getServiceJobStatusLabel(activeLiveNotice.status, t)
            : '',
        });
      case 'assignmentUpdated':
        return t('serviceJobsModule.live.notices.assignmentUpdated', {
          jobNumber: activeLiveNotice.jobNumber,
        });
      case 'workNoteAdded':
        return t('serviceJobsModule.live.notices.workNoteAdded', {
          jobNumber: activeLiveNotice.jobNumber,
        });
    }
  }, [activeLiveNotice, t]);

  const resolvedBannerText = isLiveMode
    ? resolvedLiveNoticeText
    : localizeJobDemoNotice(demoNotice, t);

  const handleDismissBanner = () => {
    if (isLiveMode) {
      setLocalLiveNotice(null);
      onDismissLiveNotice?.();
    } else {
      onDismissNotice?.();
    }
  };

  return (
    <div className="space-y-6">
      <ServiceJobsHeader
        totalCount={effectiveJobs.length}
        onNewJobClick={onNewJobClick}
        isLiveMode={isLiveMode}
        canCreateJob={canCreateJob}
        onRefresh={isLiveMode ? () => void handleRefreshLive() : undefined}
        isRefreshing={effectiveLoading}
      />

      {isLiveMode && liveContext && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-2.5 text-xs text-info-text"
        >
          <span className="inline-flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {t('serviceJobsModule.live.banner', {
                shopName: liveContext.shopName,
              })}
              {!canCreateJob
                ? ` ${t('serviceJobsModule.live.technicianCreateRestricted')}`
                : ''}
            </span>
          </span>
        </div>
      )}

      {resolvedBannerText && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-xs font-medium text-success-text"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {resolvedBannerText}
          </span>
          {(isLiveMode ? localLiveNotice || onDismissLiveNotice : onDismissNotice) && (
            <button
              type="button"
              onClick={handleDismissBanner}
              aria-label={t('serviceJobsModule.notices.dismiss')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {isLiveMode && effectiveError && (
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
                {t('serviceJobsModule.live.errorTitle')}
              </p>
              <p className="mt-0.5">{effectiveError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleRefreshLive()}
          >
            {t('serviceJobsModule.live.retryButton')}
          </Button>
        </div>
      )}

      <ServiceJobSummaryCards
        jobs={effectiveJobs}
        activeStatusFilter={selectedStatus}
        onSelectStatusFilter={setSelectedStatus}
      />

      <ServiceJobsFilterBar
        allJobs={effectiveJobs}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        selectedApplianceType={selectedApplianceType}
        onApplianceTypeChange={setSelectedApplianceType}
        selectedTechnicianId={selectedTechnicianId}
        onTechnicianChange={setSelectedTechnicianId}
        selectedPaymentStatus={selectedPaymentStatus}
        onPaymentStatusChange={setSelectedPaymentStatus}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        technicians={effectiveTechnicians}
        hideFinancials={hideFinancials}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filteredJobs.length}
        totalCount={effectiveJobs.length}
      />

      {isLiveMode && effectiveLoading && effectiveJobs.length === 0 ? (
        <div className="rounded-xl border border-border-default bg-surface px-5 py-10 text-center">
          <p className="text-sm font-semibold text-text-primary">
            {t('serviceJobsModule.live.loadingTitle')}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {t('serviceJobsModule.live.loadingDescription', {
              shopName: liveContext?.shopName ?? '',
            })}
          </p>
        </div>
      ) : (
        <ServiceJobsListSection
          jobs={filteredJobs}
          totalJobsCount={effectiveJobs.length}
          customerMap={customerMap}
          applianceMap={applianceMap}
          technicianMap={technicianMap}
          isLoading={isLiveMode && effectiveLoading}
          hideFinancials={hideFinancials}
          canCreateJob={canCreateJob}
          onSelectJob={(job) => {
            setActionError(null);
            setSelectedJobId(job.id);
          }}
          onClearFilters={handleClearFilters}
          onNewJobClick={onNewJobClick}
        />
      )}

      <JobDetailsDrawer
        job={selectedJob}
        customer={selectedEntities.customer}
        appliance={selectedEntities.appliance}
        technicians={effectiveTechnicians}
        isLiveMode={isLiveMode}
        memberRole={liveContext?.memberRole}
        currentMemberId={liveContext?.memberId ?? null}
        actionInFlight={actionInFlight}
        actionError={actionError}
        onDismissActionError={() => setActionError(null)}
        onClose={() => {
          setActionError(null);
          setSelectedJobId(null);
        }}
        onNavigateToCustomer={onNavigateToCustomer}
        onNavigateToAppliance={onNavigateToAppliance}
        onUpdateStatus={handleDrawerUpdateStatus}
        onUpdateAssignment={handleDrawerUpdateAssignment}
        onAddWorkNote={handleDrawerAddWorkNote}
        onCreateFollowUpJob={onCreateFollowUpJob}
      />
    </div>
  );
}
