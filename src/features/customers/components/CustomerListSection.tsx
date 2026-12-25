import { Eye, MapPin, Phone, Plus, RotateCcw, Tv, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { CustomerRecord } from '../types/customer.types';
import {
  formatCustomerDateLabel,
  getCustomerStatusLabel,
  getLocalizedDhakaArea,
} from '../utils/customerL10n';

export interface CustomerListSectionProps {
  customers: CustomerRecord[];
  totalCustomersCount: number;
  isLoading?: boolean;
  canCreateCustomer?: boolean;
  onSelectCustomer: (customer: CustomerRecord) => void;
  onClearFilters: () => void;
  onAddCustomerClick: () => void;
}

function CustomerListSkeleton({ ariaLabel }: { ariaLabel: string }) {
  return (
    <Card className="p-5 space-y-3" aria-busy="true" aria-label={ariaLabel}>
      {[1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="h-12 w-full animate-pulse rounded-lg bg-subtle"
        />
      ))}
    </Card>
  );
}

export function CustomerListSection({
  customers,
  totalCustomersCount,
  isLoading = false,
  canCreateCustomer = true,
  onSelectCustomer,
  onClearFilters,
  onAddCustomerClick,
}: CustomerListSectionProps) {
  const { locale, t, formatCurrency, formatNumber, formatPhone } = useI18n();

  if (isLoading) {
    return <CustomerListSkeleton ariaLabel={t('customers.list.loadingAriaLabel')} />;
  }

  const isDirectoryEmpty = totalCustomersCount === 0;
  const isNoMatches = totalCustomersCount > 0 && customers.length === 0;

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('customers.list.columns.customerName')}</TableHead>
              <TableHead>{t('customers.list.columns.phoneNumber')}</TableHead>
              <TableHead>{t('customers.list.columns.areaAddress')}</TableHead>
              <TableHead className="text-center">
                {t('customers.list.columns.appliances')}
              </TableHead>
              <TableHead className="text-center">
                {t('customers.list.columns.totalJobs')}
              </TableHead>
              <TableHead className="text-right">
                {t('customers.list.columns.outstandingDue')}
              </TableHead>
              <TableHead>{t('customers.list.columns.lastService')}</TableHead>
              <TableHead>{t('customers.list.columns.status')}</TableHead>
              <TableHead className="text-right">
                {t('customers.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isDirectoryEmpty ? (
              <TableEmpty
                colSpan={9}
                title={t('customers.list.emptyTitle')}
                description={t('customers.list.emptyDescription')}
                action={
                  canCreateCustomer ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={onAddCustomerClick}
                    >
                      {t('customers.header.addCustomerButton')}
                    </Button>
                  ) : undefined
                }
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={9}
                title={t('customers.list.noMatchesTitle')}
                description={t('customers.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={onClearFilters}
                  >
                    {t('common.clearFilters')}
                  </Button>
                }
              />
            ) : (
              customers.map((customer) => (
                <TableRow
                  key={customer.id}
                  onClick={() => onSelectCustomer(customer)}
                  className={cn(
                    'cursor-pointer',
                    customer.status === 'Archived' && 'opacity-75'
                  )}
                >
                  <TableCell>
                    <div className="min-w-[170px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-text-primary">
                          {customer.name}
                        </span>
                        {customer.isNewThisMonth && (
                          <Badge variant="primary" pill={false}>
                            {t('customers.list.newBadge')}
                          </Badge>
                        )}
                      </div>
                      <span className="mt-0.5 block text-xs text-text-muted tabular-nums">
                        {customer.customerCode}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <div className="space-y-0.5">
                      <a
                        href={toBdTelHref(customer.phone)}
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex items-center gap-1.5 font-medium text-primary-600 hover:underline tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatPhone(customer.phone)}
                      </a>
                      {customer.alternativePhone && (
                        <p className="text-xs text-text-muted tabular-nums">
                          {t('customers.list.altPhonePrefix')}{' '}
                          {formatPhone(customer.alternativePhone)}
                        </p>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <div className="min-w-[170px] max-w-[230px]">
                      <p className="font-medium text-text-primary">
                        {getLocalizedDhakaArea(customer.area, t)}
                      </p>
                      <p className="truncate text-xs text-text-muted">
                        {customer.address}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="text-center whitespace-nowrap">
                    <Badge variant="neutral" className="tabular-nums">
                      <Tv className="h-3 w-3" aria-hidden="true" />
                      {formatNumber(customer.appliances.length)}
                    </Badge>
                  </TableCell>

                  <TableCell className="text-center whitespace-nowrap tabular-nums text-text-primary font-semibold">
                    {formatNumber(customer.totalJobs)}
                  </TableCell>

                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    <span
                      className={cn(
                        'font-semibold',
                        customer.outstandingDue > 0
                          ? 'text-danger-text'
                          : 'text-text-secondary'
                      )}
                    >
                      {formatCurrency(customer.outstandingDue)}
                    </span>
                  </TableCell>

                  <TableCell className="whitespace-nowrap text-xs text-text-secondary">
                    {formatCustomerDateLabel(customer.lastServiceDate, t, locale)}
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <Badge
                      variant={customer.status === 'Active' ? 'success' : 'neutral'}
                      dot
                    >
                      {getCustomerStatusLabel(customer.status, t)}
                    </Badge>
                  </TableCell>

                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('customers.list.viewDetailsAriaLabel', {
                        name: customer.name,
                      })}
                      leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectCustomer(customer);
                      }}
                    >
                      {t('customers.list.detailsButton')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Compact Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {isDirectoryEmpty ? (
          <Card className="px-5 py-10 text-center">
            <Users
              className="mx-auto h-8 w-8 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('customers.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('customers.list.emptyMobileDescription')}
            </p>
            {canCreateCustomer && (
              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={onAddCustomerClick}
                >
                  {t('customers.header.addCustomerButton')}
                </Button>
              </div>
            )}
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('customers.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('customers.list.noMatchesMobileDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('common.clearFilters')}
              </Button>
            </div>
          </Card>
        ) : (
          customers.map((customer) => (
            <Card
              key={customer.id}
              className={cn(
                'p-4 space-y-3',
                customer.status === 'Archived' && 'opacity-80'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-text-primary">
                      {customer.name}
                    </h3>
                    {customer.isNewThisMonth && (
                      <Badge variant="primary" pill={false}>
                        {t('customers.list.newBadge')}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                    {customer.customerCode} · {t('customers.list.lastServicePrefix')}{' '}
                    {formatCustomerDateLabel(customer.lastServiceDate, t, locale)}
                  </p>
                </div>

                <Badge
                  variant={customer.status === 'Active' ? 'success' : 'neutral'}
                  dot
                >
                  {getCustomerStatusLabel(customer.status, t)}
                </Badge>
              </div>

              <div className="space-y-1.5 text-xs">
                <div>
                  <a
                    href={toBdTelHref(customer.phone)}
                    className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {formatPhone(customer.phone)}
                  </a>
                </div>
                <p className="flex items-start gap-1.5 text-text-secondary">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
                  <span>
                    <strong className="font-medium text-text-primary">
                      {getLocalizedDhakaArea(customer.area, t)}
                    </strong>{' '}
                    — {customer.address}
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-center">
                <div>
                  <p className="text-[11px] text-text-muted">
                    {t('customers.list.columns.appliances')}
                  </p>
                  <p className="text-xs font-semibold text-text-primary tabular-nums">
                    {formatNumber(customer.appliances.length)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-text-muted">
                    {t('customers.list.columns.totalJobs')}
                  </p>
                  <p className="text-xs font-semibold text-text-primary tabular-nums">
                    {formatNumber(customer.totalJobs)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-text-muted">
                    {t('customers.list.dueShortLabel')}
                  </p>
                  <p
                    className={cn(
                      'text-xs font-semibold tabular-nums',
                      customer.outstandingDue > 0
                        ? 'text-danger-text'
                        : 'text-text-primary'
                    )}
                  >
                    {formatCurrency(customer.outstandingDue)}
                  </p>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                fullWidth
                leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => onSelectCustomer(customer)}
              >
                {t('customers.list.viewDetailsMobileButton')}
              </Button>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
