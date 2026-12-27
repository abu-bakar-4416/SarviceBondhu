import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { APPLIANCE_TYPE_OPTIONS } from '../../appliances';
import type { ApplianceType } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import type { TechnicianOverviewItem } from '../../dashboard';
import {
  SERVICE_JOB_STATUSES,
  type ServiceJobStatus,
} from '../../service-jobs';
import { getServiceJobStatusLabel } from '../../service-jobs/utils/serviceJobL10n';

export type HistoryTechnicianItem = TechnicianOverviewItem & {
  accountStatus?: 'Active' | 'Suspended';
};

export type HistoryStatusFilter = 'All' | ServiceJobStatus;
export type HistoryApplianceCategoryFilter = 'All' | ApplianceType;

export interface ServiceHistoryFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedStatus: HistoryStatusFilter;
  onStatusChange: (value: HistoryStatusFilter) => void;
  selectedCategory: HistoryApplianceCategoryFilter;
  onCategoryChange: (value: HistoryApplianceCategoryFilter) => void;
  selectedTechnicianId: string;
  onTechnicianChange: (value: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  technicians: HistoryTechnicianItem[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function ServiceHistoryFilterBar({
  searchQuery,
  onSearchChange,
  selectedStatus,
  onStatusChange,
  selectedCategory,
  onCategoryChange,
  selectedTechnicianId,
  onTechnicianChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  technicians,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: ServiceHistoryFilterBarProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card className="p-4 sm:p-5">
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 min-w-0">
            <Input
              label={t('serviceHistoryModule.filters.searchLabel')}
              placeholder={t('serviceHistoryModule.filters.searchPlaceholder')}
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
                    aria-label={t('serviceHistoryModule.filters.clearSearch')}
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
              {t('serviceHistoryModule.filters.clearFilters')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="history-status-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceHistoryModule.filters.jobStatusLabel')}
            </label>
            <select
              id="history-status-filter"
              value={selectedStatus}
              onChange={(event) =>
                onStatusChange(event.target.value as HistoryStatusFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('serviceHistoryModule.filters.allStatuses')}
              </option>
              {SERVICE_JOB_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {getServiceJobStatusLabel(status, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="history-category-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceHistoryModule.filters.applianceCategoryLabel')}
            </label>
            <select
              id="history-category-filter"
              value={selectedCategory}
              onChange={(event) =>
                onCategoryChange(
                  event.target.value as HistoryApplianceCategoryFilter
                )
              }
              className={selectClasses}
            >
              <option value="All">
                {t('serviceHistoryModule.filters.allCategories')}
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
              htmlFor="history-technician-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceHistoryModule.filters.technicianLabel')}
            </label>
            <select
              id="history-technician-filter"
              value={selectedTechnicianId}
              onChange={(event) => onTechnicianChange(event.target.value)}
              className={selectClasses}
            >
              <option value="All">
                {t('serviceHistoryModule.filters.allTechnicians')}
              </option>
              <option value="Unassigned">
                {t('serviceHistoryModule.filters.unassigned')}
              </option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name}
                  {tech.accountStatus === 'Suspended'
                    ? ` (${t('serviceHistoryModule.filters.suspendedSuffix')})`
                    : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="history-date-from"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceHistoryModule.filters.dateFromLabel')}
            </label>
            <input
              id="history-date-from"
              type="date"
              value={dateFrom}
              onChange={(event) => onDateFromChange(event.target.value)}
              className={selectClasses}
            />
          </div>

          <div>
            <label
              htmlFor="history-date-to"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceHistoryModule.filters.dateToLabel')}
            </label>
            <input
              id="history-date-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => onDateToChange(event.target.value)}
              className={selectClasses}
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-subtle pt-3 text-xs text-text-muted">
        <span className="tabular-nums">
          {t('serviceHistoryModule.filters.resultCount', {
            filtered: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="font-medium text-primary-600">
            {t('serviceHistoryModule.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
