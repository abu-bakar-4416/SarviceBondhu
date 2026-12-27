import { RotateCcw, Search, X } from 'lucide-react';
import { Button, Card, Input } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { CollectorOption, PaymentMethod } from '../types/billing.types';
import { ALL_PAYMENT_METHODS } from '../utils/billingHelpers';
import {
  formatCollectorOptionLabel,
  getPaymentMethodLabel,
} from '../utils/billingL10n';

export type PaymentMethodFilter = 'All' | PaymentMethod;

export interface PaymentsFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedMethod: PaymentMethodFilter;
  onMethodChange: (value: PaymentMethodFilter) => void;
  selectedCollectorId: string;
  onCollectorChange: (value: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  collectorOptions: CollectorOption[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  resultCount: number;
  totalCount: number;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function PaymentsFilterBar({
  searchQuery,
  onSearchChange,
  selectedMethod,
  onMethodChange,
  selectedCollectorId,
  onCollectorChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  collectorOptions,
  hasActiveFilters,
  onClearFilters,
  resultCount,
  totalCount,
}: PaymentsFilterBarProps) {
  const { t, formatNumber } = useI18n();

  return (
    <Card className="p-4 sm:p-5">
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 min-w-0">
            <Input
              label={t('billingModule.filters.searchLabel')}
              placeholder={t('billingModule.filters.searchPlaceholder')}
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
                    aria-label={t('billingModule.filters.clearSearch')}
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
              {t('billingModule.filters.clearFilters')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="payment-method-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.filters.paymentMethodLabel')}
            </label>
            <select
              id="payment-method-filter"
              value={selectedMethod}
              onChange={(event) =>
                onMethodChange(event.target.value as PaymentMethodFilter)
              }
              className={selectClasses}
            >
              <option value="All">
                {t('billingModule.filters.allMethods')}
              </option>
              {ALL_PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {getPaymentMethodLabel(method, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="payment-collector-filter"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.filters.collectedByLabel')}
            </label>
            <select
              id="payment-collector-filter"
              value={selectedCollectorId}
              onChange={(event) => onCollectorChange(event.target.value)}
              className={selectClasses}
            >
              <option value="All">
                {t('billingModule.filters.allCollectors')}
              </option>
              {collectorOptions.map((col) => (
                <option key={col.id} value={col.id}>
                  {formatCollectorOptionLabel(col.name, col.role, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="payment-date-from"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.filters.dateFromLabel')}
            </label>
            <input
              id="payment-date-from"
              type="date"
              value={dateFrom}
              onChange={(event) => onDateFromChange(event.target.value)}
              className={selectClasses}
            />
          </div>

          <div>
            <label
              htmlFor="payment-date-to"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('billingModule.filters.dateToLabel')}
            </label>
            <input
              id="payment-date-to"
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
          {t('billingModule.filters.resultCount', {
            filtered: formatNumber(resultCount),
            total: formatNumber(totalCount),
          })}
        </span>
        {hasActiveFilters && (
          <span className="font-medium text-primary-600">
            {t('billingModule.filters.filtersActive')}
          </span>
        )}
      </div>
    </Card>
  );
}
