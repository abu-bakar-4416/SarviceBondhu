import { useMemo, useState } from 'react';
import { AlertCircle, Info, RotateCcw } from 'lucide-react';
import { Button } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { DbMemberRole } from '../../types/database.types';
import type { ApplianceRecord } from '../appliances/types/appliance.types';
import { normalizeBdPhone, type CustomerRecord } from '../customers';
import { resolveJobEntities, type ServiceJobRecord } from '../service-jobs';
import { ServiceHistoryDetailDrawer } from './components/ServiceHistoryDetailDrawer';
import {
  ServiceHistoryFilterBar,
  type HistoryApplianceCategoryFilter,
  type HistoryStatusFilter,
  type HistoryTechnicianItem,
} from './components/ServiceHistoryFilterBar';
import { ServiceHistoryHeader } from './components/ServiceHistoryHeader';
import { ServiceHistoryListSection } from './components/ServiceHistoryListSection';
import { ServiceHistorySummaryCards } from './components/ServiceHistorySummaryCards';

export interface ServiceHistoryLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
  memberId?: string;
}

export interface ServiceHistoryPageProps {
  serviceJobs: ServiceJobRecord[];
  customers: CustomerRecord[];
  appliances: ApplianceRecord[];
  technicians: HistoryTechnicianItem[];
  liveContext?: ServiceHistoryLiveContext | null;
  externalLiveState?: {
    isLoading: boolean;
    error: string | null;
    onRefresh: () => void | Promise<void>;
  };
  onNavigateToJob: (jobId: string) => void;
  onNavigateToCustomer: (customerId: string) => void;
  onNavigateToAppliance: (applianceId: string) => void;
}

export function ServiceHistoryPage({
  serviceJobs,
  customers,
  appliances,
  technicians,
  liveContext = null,
  externalLiveState,
  onNavigateToJob,
  onNavigateToCustomer,
  onNavigateToAppliance,
}: ServiceHistoryPageProps) {
  const { t } = useI18n();
  const isLiveMode = Boolean(liveContext);
  const isTechnicianView =
    isLiveMode && liveContext?.memberRole === 'technician';
  const hideFinancials = isTechnicianView;

  const isLoading = Boolean(isLiveMode && externalLiveState?.isLoading);
  const liveError = isLiveMode ? (externalLiveState?.error ?? null) : null;
  const onRefreshLive = isLiveMode ? externalLiveState?.onRefresh : undefined;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] =
    useState<HistoryStatusFilter>('All');
  const [selectedCategory, setSelectedCategory] =
    useState<HistoryApplianceCategoryFilter>('All');
  const [selectedTechnicianId, setSelectedTechnicianId] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedHistoryJobId, setSelectedHistoryJobId] = useState<
    string | null
  >(null);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );
  const applianceMap = useMemo(
    () => new Map(appliances.map((a) => [a.id, a])),
    [appliances]
  );
  const technicianMap = useMemo(
    () => new Map(technicians.map((t) => [t.id, t])),
    [technicians]
  );

  // Derive chronological history directly from shared serviceJobs sorted by scheduledDate
  const chronologicalJobs = useMemo(
    () =>
      [...serviceJobs].sort((a, b) => {
        const dateCmp = b.scheduledDate.localeCompare(a.scheduledDate);
        if (dateCmp !== 0) return dateCmp;
        return b.jobNumber.localeCompare(a.jobNumber);
      }),
    [serviceJobs]
  );

  const filteredJobs = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return chronologicalJobs.filter((job) => {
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
        selectedCategory !== 'All' &&
        appliance?.applianceType !== selectedCategory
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

      if (dateFrom && job.scheduledDate < dateFrom) {
        return false;
      }

      if (dateTo && job.scheduledDate > dateTo) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const matchesJob =
        job.jobNumber.toLowerCase().includes(trimmed) ||
        job.id.toLowerCase().includes(trimmed) ||
        job.serviceType.toLowerCase().includes(trimmed) ||
        job.issueSummary.toLowerCase().includes(trimmed);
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
        supportingTechnicians.some((t) =>
          t.name.toLowerCase().includes(trimmed)
        );

      return (
        matchesJob ||
        matchesCustomerName ||
        matchesCustomerPhone ||
        matchesAppliance ||
        matchesTech
      );
    });
  }, [
    chronologicalJobs,
    customerMap,
    applianceMap,
    technicianMap,
    searchQuery,
    selectedStatus,
    selectedCategory,
    selectedTechnicianId,
    dateFrom,
    dateTo,
  ]);

  const selectedJob = useMemo(
    () =>
      chronologicalJobs.find((j) => j.id === selectedHistoryJobId) ?? null,
    [chronologicalJobs, selectedHistoryJobId]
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
        : {
            customer: null,
            appliance: null,
            primaryTechnician: null,
            supportingTechnicians: [],
          },
    [selectedJob, customerMap, applianceMap, technicianMap]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedStatus !== 'All' ||
    selectedCategory !== 'All' ||
    selectedTechnicianId !== 'All' ||
    dateFrom.length > 0 ||
    dateTo.length > 0;

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedStatus('All');
    setSelectedCategory('All');
    setSelectedTechnicianId('All');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div className="space-y-6">
      <ServiceHistoryHeader
        totalCount={chronologicalJobs.length}
        isLiveMode={isLiveMode}
        onRefresh={onRefreshLive ? () => void onRefreshLive() : undefined}
        isRefreshing={isLoading}
      />

      {isLiveMode && liveContext && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-2.5 text-xs text-info-text"
        >
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {t('serviceHistoryModule.live.banner', {
              shopName: liveContext.shopName,
            })}
            {isTechnicianView
              ? ` ${t('serviceHistoryModule.live.technicianScopeHint')}`
              : ''}
          </span>
        </div>
      )}

      {isLiveMode && liveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {t('serviceHistoryModule.live.errorTitle')}
              </p>
              <p className="mt-0.5">{liveError}</p>
            </div>
          </div>
          {onRefreshLive && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void onRefreshLive()}
            >
              {t('serviceHistoryModule.live.retryButton')}
            </Button>
          )}
        </div>
      )}

      <ServiceHistorySummaryCards
        serviceJobs={chronologicalJobs}
        hideFinancials={hideFinancials}
      />

      <ServiceHistoryFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        selectedTechnicianId={selectedTechnicianId}
        onTechnicianChange={setSelectedTechnicianId}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        technicians={technicians}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filteredJobs.length}
        totalCount={chronologicalJobs.length}
      />

      <ServiceHistoryListSection
        jobs={filteredJobs}
        totalJobsCount={chronologicalJobs.length}
        customerMap={customerMap}
        applianceMap={applianceMap}
        technicianMap={technicianMap}
        isLoading={isLoading && chronologicalJobs.length === 0}
        hideFinancials={hideFinancials}
        onSelectHistoryItem={(job) => setSelectedHistoryJobId(job.id)}
        onNavigateToJob={onNavigateToJob}
        onNavigateToCustomer={onNavigateToCustomer}
        onNavigateToAppliance={onNavigateToAppliance}
        onClearFilters={handleClearFilters}
      />

      <ServiceHistoryDetailDrawer
        job={selectedJob}
        customer={selectedEntities.customer}
        appliance={selectedEntities.appliance}
        primaryTechnician={selectedEntities.primaryTechnician}
        supportingTechnicians={selectedEntities.supportingTechnicians}
        hideFinancials={hideFinancials}
        isLiveTechnicianView={isTechnicianView}
        onClose={() => setSelectedHistoryJobId(null)}
        onNavigateToJob={onNavigateToJob}
        onNavigateToCustomer={onNavigateToCustomer}
        onNavigateToAppliance={onNavigateToAppliance}
      />
    </div>
  );
}
