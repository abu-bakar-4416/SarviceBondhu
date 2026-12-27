import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { APPLIANCE_TYPE_OPTIONS } from '../../appliances';
import type { ApplianceType } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import type { TechnicianOverviewItem } from '../../dashboard';
import type {
  ServiceJobPaymentStatus,
  ServiceJobRecord,
  ServiceJobStatus,
} from '../types/serviceJob.types';
import { SERVICE_JOB_STATUSES } from '../utils/serviceJobHelpers';
import {
  getServiceJobPaymentStatusLabel,
  getServiceJobStatusLabel,
} from '../utils/serviceJobL10n';

export type JobStatusFilter = 'All' | ServiceJobStatus;
export type JobApplianceTypeFilter = 'All' | ApplianceType;
export type JobPaymentStatusFilter = 'All' | ServiceJobPaymentStatus;

export interface ServiceJobsFilterBarProps {
  allJobs: ServiceJobRecord[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedStatus: JobStatusFilter;
  onStatusChange: (value: JobStatusFilter) => void;
  selectedApplianceType: JobApplianceTypeFilter;
  onApplianceTypeChange: (value: JobApplianceTypeFilter) => void;
  selectedTechnicianId: string;
  onTechnicianChange: (value: string) => void;
  selectedPaymentStatus: JobPaymentStatusFilter;
  onPaymentStatusChange: (value: JobPaymentStatusFilter) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  technicians: TechnicianOverviewItem[];
  hideFinancials?: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function ServiceJobsFilterBar({
  allJobs,
  searchQuery,
  onSearchChange,
  selectedStatus,
  onStatusChange,
  selectedApplianceType,
  onApplianceTypeChange,
  selectedTechnicianId,
  onTechnicianChange,
  selectedPaymentStatus,
  onPaymentStatusChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  technicians,
  hideFinancials = false,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: ServiceJobsFilterBarProps) {
  const { t, formatNumber } = useI18n();

  const statusTabs: { value: JobStatusFilter; label: string; count: number }[] = [
    {
      value: 'All',
      label: t('serviceJobsModule.filters.allTab'),
      count: allJobs.length,
    },
    ...SERVICE_JOB_STATUSES.map((status) => ({
      value: status,
      label: getServiceJobStatusLabel(status, t),
      count: allJobs.filter((j) => j.status === status).length,
    })),
  ];

  return (
    <Card className="p-4 sm:p-5 space-y-4">
      {/* Documented 7 Status Quick Tabs */}
      <div
        role="tablist"
        aria-label={t('serviceJobsModule.filters.statusTablistAria')}
        className="flex flex-wrap items-center gap-1.5 border-b border-subtle pb-3"
      >
        {statusTabs.map((tab) => {
          const isActive = selectedStatus === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onStatusChange(tab.value)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                isActive
                  ? 'bg-primary-50 text-primary-800 border border-primary-600/20'
                  : 'bg-canvas text-text-secondary border border-transparent hover:bg-subtle hover:text-text-primary'
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] tabular-nums leading-none',
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'bg-surface text-text-muted border border-border-default'
                )}
              >
                {formatNumber(tab.count)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Clear */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex-1 min-w-0">
          <Input
            label={t('serviceJobsModule.filters.searchLabel')}
            placeholder={t('serviceJobsModule.filters.searchPlaceholder')}
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            leftAddon={
              <Search className="h-4 w-4 text-text-muted" aria-hidden="true" />
            }
            rightAddon={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t('serviceJobsModule.filters.clearSearch')}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="secondary"
            size="md"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={onClearFilters}
            className="w-full lg:w-auto shrink-0"
          >
            {t('serviceJobsModule.filters.clearFilters')}
          </Button>
        )}
      </div>

      {/* Dropdown & Date Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label
            htmlFor="job-appliance-type-filter"
            className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
          >
            {t('serviceJobsModule.filters.applianceTypeLabel')}
          </label>
          <select
            id="job-appliance-type-filter"
            value={selectedApplianceType}
            onChange={(event) =>
              onApplianceTypeChange(event.target.value as JobApplianceTypeFilter)
            }
            className={selectClasses}
          >
            <option value="All">
              {t('serviceJobsModule.filters.allTypes')}
            </option>
            {APPLIANCE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {getApplianceTypeLabel(opt.value, t)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="job-technician-filter"
            className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
          >
            {t('serviceJobsModule.filters.technicianLabel')}
          </label>
          <select
            id="job-technician-filter"
            value={selectedTechnicianId}
            onChange={(event) => onTechnicianChange(event.target.value)}
            className={selectClasses}
          >
            <option value="All">
              {t('serviceJobsModule.filters.allTechnicians')}
            </option>
            <option value="Unassigned">
              {t('serviceJobsModule.filters.unassigned')}
            </option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.name}
              </option>
            ))}
          </select>
        </div>

        {!hideFinancials && (
          <div>
            <label
              htmlFor="job-payment-status-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceJobsModule.filters.paymentStatusLabel')}
            </label>
            <select
              id="job-payment-status-filter"
              value={selectedPaymentStatus}
              onChange={(event) =>
                onPaymentStatusChange(
                  event.target.value as JobPaymentStatusFilter
                )
              }
              className={selectClasses}
            >
              <option value="All">
                {t('serviceJobsModule.filters.allPaymentStatuses')}
              </option>
              <option value="Unpaid">
                {getServiceJobPaymentStatusLabel('Unpaid', t)}
              </option>
              <option value="Partial">
                {getServiceJobPaymentStatusLabel('Partial', t)}
              </option>
              <option value="Paid">
                {getServiceJobPaymentStatusLabel('Paid', t)}
              </option>
              <option value="No Charge">
                {getServiceJobPaymentStatusLabel('No Charge', t)}
              </option>
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="job-date-from-filter"
            className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
          >
            {t('serviceJobsModule.filters.scheduledFromLabel')}
          </label>
          <input
            id="job-date-from-filter"
            type="date"
            value={dateFrom}
            onChange={(event) => onDateFromChange(event.target.value)}
            className={selectClasses}
          />
        </div>

        <div>
          <label
            htmlFor="job-date-to-filter"
            className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
          >
            {t('serviceJobsModule.filters.scheduledToLabel')}
          </label>
          <input
            id="job-date-to-filter"
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(event) => onDateToChange(event.target.value)}
            className={selectClasses}
          />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-subtle pt-3 text-xs text-text-muted">
        <span className="tabular-nums">
          {t('serviceJobsModule.filters.resultCount', {
            filtered: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="font-medium text-primary-600">
            {t('serviceJobsModule.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
