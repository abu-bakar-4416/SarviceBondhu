import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type {
  ApplianceAttentionStatus,
  ApplianceType,
  ApplianceWarrantyStatus,
} from '../types/appliance.types';
import { APPLIANCE_TYPE_OPTIONS } from '../utils/applianceHelpers';
import {
  getApplianceAttentionLabel,
  getApplianceTypeLabel,
  getApplianceWarrantyLabel,
} from '../utils/applianceL10n';

export type ApplianceTypeFilter = 'All' | ApplianceType;
export type WarrantyStatusFilter = 'All' | ApplianceWarrantyStatus;
export type AttentionFilter = 'All' | ApplianceAttentionStatus;

export interface AppliancesFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedType: ApplianceTypeFilter;
  onTypeChange: (value: ApplianceTypeFilter) => void;
  selectedBrand: string;
  onBrandChange: (value: string) => void;
  selectedWarranty: WarrantyStatusFilter;
  onWarrantyChange: (value: WarrantyStatusFilter) => void;
  selectedAttention: AttentionFilter;
  onAttentionChange: (value: AttentionFilter) => void;
  availableBrands: string[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function AppliancesFilterBar({
  searchQuery,
  onSearchChange,
  selectedType,
  onTypeChange,
  selectedBrand,
  onBrandChange,
  selectedWarranty,
  onWarrantyChange,
  selectedAttention,
  onAttentionChange,
  availableBrands,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: AppliancesFilterBarProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card className="p-4 sm:p-5">
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 min-w-0">
            <Input
              label={t('appliancesModule.filters.searchLabel')}
              placeholder={t('appliancesModule.filters.searchPlaceholder')}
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
                    aria-label={t('appliancesModule.filters.clearSearch')}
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
              {t('appliancesModule.filters.clearFilters')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="appliance-type-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('appliancesModule.filters.typeLabel')}
            </label>
            <select
              id="appliance-type-filter"
              value={selectedType}
              onChange={(event) =>
                onTypeChange(event.target.value as ApplianceTypeFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('appliancesModule.filters.allTypes')}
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
              htmlFor="appliance-brand-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('appliancesModule.filters.brandLabel')}
            </label>
            <select
              id="appliance-brand-filter"
              value={selectedBrand}
              onChange={(event) => onBrandChange(event.target.value)}
              className={selectClasses}
            >
              <option value="All">
                {t('appliancesModule.filters.allBrands')}
              </option>
              {availableBrands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="appliance-warranty-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('appliancesModule.filters.warrantyLabel')}
            </label>
            <select
              id="appliance-warranty-filter"
              value={selectedWarranty}
              onChange={(event) =>
                onWarrantyChange(event.target.value as WarrantyStatusFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('appliancesModule.filters.allWarranty')}
              </option>
              <option value="Under Warranty">
                {getApplianceWarrantyLabel('Under Warranty', t)}
              </option>
              <option value="Out of Warranty">
                {getApplianceWarrantyLabel('Out of Warranty', t)}
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="appliance-attention-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('appliancesModule.filters.conditionLabel')}
            </label>
            <select
              id="appliance-attention-filter"
              value={selectedAttention}
              onChange={(event) =>
                onAttentionChange(event.target.value as AttentionFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('appliancesModule.filters.allConditions')}
              </option>
              <option value="Needs Attention">
                {getApplianceAttentionLabel('Needs Attention', t)}
              </option>
              <option value="Normal">
                {getApplianceAttentionLabel('Normal', t)}
              </option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-subtle pt-3 text-xs text-text-muted">
        <span className="tabular-nums">
          {t('appliancesModule.filters.resultCount', {
            filtered: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="font-medium text-primary-600">
            {t('appliancesModule.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
