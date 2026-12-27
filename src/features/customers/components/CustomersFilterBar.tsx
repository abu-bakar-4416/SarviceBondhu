import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { CustomerStatus } from '../types/customer.types';
import { getLocalizedDhakaArea } from '../utils/customerL10n';

export type CustomerStatusFilter = 'All' | CustomerStatus;

export interface CustomersFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedArea: string;
  onAreaChange: (area: string) => void;
  selectedStatus: CustomerStatusFilter;
  onStatusChange: (status: CustomerStatusFilter) => void;
  availableAreas: string[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

export function CustomersFilterBar({
  searchQuery,
  onSearchChange,
  selectedArea,
  onAreaChange,
  selectedStatus,
  onStatusChange,
  availableAreas,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: CustomersFilterBarProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex-1 min-w-0">
          <Input
            label={t('customers.filters.searchLabel')}
            placeholder={t('customers.filters.searchPlaceholder')}
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            leftAddon={<Search className="h-4 w-4 text-text-muted" aria-hidden="true" />}
            rightAddon={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t('customers.filters.clearSearchAriaLabel')}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
          <div className="w-full lg:w-48">
            <label
              htmlFor="customer-area-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('customers.filters.areaLabel')}
            </label>
            <select
              id="customer-area-filter"
              value={selectedArea}
              onChange={(event) => onAreaChange(event.target.value)}
              className="h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
            >
              <option value="All">{t('customers.filters.allAreas')}</option>
              {availableAreas.map((area) => (
                <option key={area} value={area}>
                  {getLocalizedDhakaArea(area, t)}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full lg:w-40">
            <label
              htmlFor="customer-status-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('customers.filters.statusLabel')}
            </label>
            <select
              id="customer-status-filter"
              value={selectedStatus}
              onChange={(event) =>
                onStatusChange(event.target.value as CustomerStatusFilter)
              }
              className="h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
            >
              <option value="All">{t('customers.filters.allStatuses')}</option>
              <option value="Active">{t('common.active')}</option>
              <option value="Archived">{t('common.archived')}</option>
            </select>
          </div>

          {hasActiveFilters && (
            <Button
              variant="secondary"
              size="md"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onClearFilters}
              className="w-full sm:col-span-2 lg:w-auto"
            >
              {t('common.clearFilters')}
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3 text-xs text-text-muted">
        <span className="tabular-nums">
          {t('customers.filters.resultSummary', {
            count: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="text-primary-600 font-medium">
            {t('customers.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
