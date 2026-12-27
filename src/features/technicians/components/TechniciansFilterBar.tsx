import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { ApplianceCategory, TechnicianAvailability } from '../../dashboard';
import type { TechnicianAccountStatus } from '../types/technician.types';
import {
  TECHNICIAN_AVAILABILITY_OPTIONS,
  TECHNICIAN_SPECIALIZATION_OPTIONS,
} from '../utils/technicianHelpers';
import {
  getTechnicianAccountStatusLabel,
  getTechnicianAvailabilityStatusLabel,
  getTechnicianPaymentLabel,
  getTechnicianSpecializationLabel,
} from '../utils/technicianL10n';

export type AvailabilityFilter = 'All' | TechnicianAvailability;
export type AccountStatusFilter = 'All' | TechnicianAccountStatus;
export type SpecializationFilter = 'All' | ApplianceCategory;
export type PaymentPermissionFilter = 'All' | 'Allowed' | 'Restricted';

export interface TechniciansFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedAvailability: AvailabilityFilter;
  onAvailabilityChange: (value: AvailabilityFilter) => void;
  selectedAccountStatus: AccountStatusFilter;
  onAccountStatusChange: (value: AccountStatusFilter) => void;
  selectedSpecialization: SpecializationFilter;
  onSpecializationChange: (value: SpecializationFilter) => void;
  selectedPaymentPermission: PaymentPermissionFilter;
  onPaymentPermissionChange: (value: PaymentPermissionFilter) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function TechniciansFilterBar({
  searchQuery,
  onSearchChange,
  selectedAvailability,
  onAvailabilityChange,
  selectedAccountStatus,
  onAccountStatusChange,
  selectedSpecialization,
  onSpecializationChange,
  selectedPaymentPermission,
  onPaymentPermissionChange,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: TechniciansFilterBarProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card className="p-4 sm:p-5">
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 min-w-0">
            <Input
              label={t('techniciansModule.filters.searchLabel')}
              placeholder={t('techniciansModule.filters.searchPlaceholder')}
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
                    aria-label={t('techniciansModule.filters.clearSearch')}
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
              {t('techniciansModule.filters.clearFilters')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="tech-availability-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('techniciansModule.filters.availabilityLabel')}
            </label>
            <select
              id="tech-availability-filter"
              value={selectedAvailability}
              onChange={(event) =>
                onAvailabilityChange(event.target.value as AvailabilityFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('techniciansModule.filters.allAvailability')}
              </option>
              {TECHNICIAN_AVAILABILITY_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {getTechnicianAvailabilityStatusLabel(item, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tech-status-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('techniciansModule.filters.accountStatusLabel')}
            </label>
            <select
              id="tech-status-filter"
              value={selectedAccountStatus}
              onChange={(event) =>
                onAccountStatusChange(event.target.value as AccountStatusFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('techniciansModule.filters.allStatuses')}
              </option>
              <option value="Active">
                {getTechnicianAccountStatusLabel('Active', t)}
              </option>
              <option value="Suspended">
                {getTechnicianAccountStatusLabel('Suspended', t)}
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tech-specialization-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('techniciansModule.filters.specializationLabel')}
            </label>
            <select
              id="tech-specialization-filter"
              value={selectedSpecialization}
              onChange={(event) =>
                onSpecializationChange(
                  event.target.value as SpecializationFilter
                )
              }
              className={selectClasses}
            >
              <option value="All">
                {t('techniciansModule.filters.allSpecializations')}
              </option>
              {TECHNICIAN_SPECIALIZATION_OPTIONS.map((spec) => (
                <option key={spec} value={spec}>
                  {getTechnicianSpecializationLabel(spec, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tech-payment-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('techniciansModule.filters.paymentPermissionLabel')}
            </label>
            <select
              id="tech-payment-filter"
              value={selectedPaymentPermission}
              onChange={(event) =>
                onPaymentPermissionChange(
                  event.target.value as PaymentPermissionFilter
                )
              }
              className={selectClasses}
            >
              <option value="All">
                {t('techniciansModule.filters.allPermissions')}
              </option>
              <option value="Allowed">
                {getTechnicianPaymentLabel(true, t)}
              </option>
              <option value="Restricted">
                {getTechnicianPaymentLabel(false, t)}
              </option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-subtle pt-3 text-xs text-text-muted">
        <span className="tabular-nums">
          {t('techniciansModule.filters.resultCount', {
            filtered: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="font-medium text-primary-600">
            {t('techniciansModule.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
