import { Banknote, Eye, Phone, Plus, RotateCcw } from 'lucide-react';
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
import type { CustomerRecord } from '../../customers';
import type { ServiceJobRecord } from '../../service-jobs';
import {
  PAYMENT_METHOD_BADGE_VARIANT,
  type PaymentRecord,
} from '../types/billing.types';
import {
  getCollectorDisplayName,
  getCollectorRoleLabel,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
} from '../utils/billingL10n';

export interface PaymentsListSectionProps {
  payments: PaymentRecord[];
  totalPaymentsCount: number;
  jobMap: Map<string, ServiceJobRecord>;
  customerMap: Map<string, CustomerRecord>;
  isLoading?: boolean;
  onSelectPayment: (payment: PaymentRecord) => void;
  onClearFilters: () => void;
  onRecordPaymentClick: () => void;
}

function PaymentsSkeleton({ ariaLabel }: { ariaLabel: string }) {
  return (
    <Card
      className="space-y-3 p-5"
      aria-busy="true"
      aria-label={ariaLabel}
    >
      {[1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="h-12 w-full animate-pulse rounded-lg bg-subtle"
        />
      ))}
    </Card>
  );
}

export function PaymentsListSection({
  payments,
  totalPaymentsCount,
  jobMap,
  customerMap,
  isLoading = false,
  onSelectPayment,
  onClearFilters,
  onRecordPaymentClick,
}: PaymentsListSectionProps) {
  const { t, formatCurrency, formatDate, formatPhone } = useI18n();

  if (isLoading) {
    return (
      <PaymentsSkeleton ariaLabel={t('billingModule.list.loadingAria')} />
    );
  }

  const isRegistryEmpty = totalPaymentsCount === 0;
  const isNoMatches = totalPaymentsCount > 0 && payments.length === 0;

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table aria-label={t('billingModule.list.tableAria')}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('billingModule.list.columns.paymentId')}</TableHead>
              <TableHead>{t('billingModule.list.columns.jobId')}</TableHead>
              <TableHead>{t('billingModule.list.columns.customer')}</TableHead>
              <TableHead>{t('billingModule.list.columns.paymentDate')}</TableHead>
              <TableHead className="text-right">
                {t('billingModule.list.columns.amount')}
              </TableHead>
              <TableHead>{t('billingModule.list.columns.method')}</TableHead>
              <TableHead>{t('billingModule.list.columns.collectedBy')}</TableHead>
              <TableHead>{t('billingModule.list.columns.reference')}</TableHead>
              <TableHead className="text-right">
                {t('billingModule.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isRegistryEmpty ? (
              <TableEmpty
                colSpan={9}
                title={t('billingModule.list.emptyTitle')}
                description={t('billingModule.list.emptyDescription')}
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                    onClick={onRecordPaymentClick}
                  >
                    {t('billingModule.header.recordPaymentButton')}
                  </Button>
                }
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={9}
                title={t('billingModule.list.noMatchesTitle')}
                description={t('billingModule.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('billingModule.filters.clearFilters')}
                  </Button>
                }
              />
            ) : (
              payments.map((payment) => {
                const job = jobMap.get(payment.jobId) ?? null;
                const customer = job
                  ? (customerMap.get(job.customerId) ?? null)
                  : null;
                const refText =
                  payment.transactionId || payment.referenceNote || '—';

                return (
                  <TableRow
                    key={payment.id}
                    onClick={() => onSelectPayment(payment)}
                    className={cn(
                      'cursor-pointer',
                      payment.status === 'Voided' && 'opacity-70'
                    )}
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-0.5">
                        <span className="font-semibold text-text-primary tabular-nums">
                          {payment.paymentCode}
                        </span>
                        {payment.status === 'Voided' && (
                          <div>
                            <Badge variant="neutral">
                              {getPaymentRecordStatusLabel(payment.status, t)}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap font-semibold text-primary-600 tabular-nums">
                      {job ? job.jobNumber : payment.jobId}
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[160px]">
                        <p className="font-medium text-text-primary">
                          {customer
                            ? customer.name
                            : t('billingModule.list.unknownCustomer')}
                        </p>
                        {customer && (
                          <a
                            href={toBdTelHref(customer.phone)}
                            onClick={(event) => event.stopPropagation()}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary-600 hover:underline tabular-nums"
                          >
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {formatPhone(customer.phone)}
                          </a>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs text-text-secondary tabular-nums">
                      {formatDate(payment.paymentDate)}
                    </TableCell>

                    <TableCell className="text-right whitespace-nowrap font-bold text-success-text tabular-nums">
                      {formatCurrency(payment.amount)}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant={
                          PAYMENT_METHOD_BADGE_VARIANT[payment.paymentMethod]
                        }
                        pill={false}
                      >
                        {getPaymentMethodLabel(payment.paymentMethod, t)}
                      </Badge>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <div className="text-xs">
                        <p className="font-medium text-text-primary">
                          {getCollectorDisplayName(payment.collectedByName, t)}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {getCollectorRoleLabel(payment.collectedByRole, t)}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="max-w-[180px] truncate text-xs text-text-secondary tabular-nums">
                      {refText}
                    </TableCell>

                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('billingModule.list.detailsAria', {
                          paymentCode: payment.paymentCode,
                        })}
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectPayment(payment);
                        }}
                      >
                        {t('billingModule.list.detailsButton')}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Compact Cards */}
      <div className="space-y-3 md:hidden">
        {isRegistryEmpty ? (
          <Card className="px-5 py-10 text-center">
            <Banknote
              className="mx-auto h-8 w-8 text-text-muted"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('billingModule.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('billingModule.list.mobileEmptyDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={onRecordPaymentClick}
              >
                {t('billingModule.header.recordPaymentButton')}
              </Button>
            </div>
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('billingModule.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('billingModule.list.mobileNoMatchesDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('billingModule.filters.clearFilters')}
              </Button>
            </div>
          </Card>
        ) : (
          payments.map((payment) => {
            const job = jobMap.get(payment.jobId) ?? null;
            const customer = job
              ? (customerMap.get(job.customerId) ?? null)
              : null;

            return (
              <Card
                key={payment.id}
                className={cn(
                  'space-y-3 p-4',
                  payment.status === 'Voided' && 'opacity-75'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-text-primary tabular-nums">
                        {payment.paymentCode}
                      </span>
                      <span className="text-xs font-semibold text-primary-600 tabular-nums">
                        · {job ? job.jobNumber : payment.jobId}
                      </span>
                      {payment.status === 'Voided' && (
                        <Badge variant="neutral">
                          {getPaymentRecordStatusLabel(payment.status, t)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-text-primary">
                      {customer
                        ? customer.name
                        : t('billingModule.list.unknownCustomer')}
                    </p>
                  </div>

                  <p className="shrink-0 text-base font-bold text-success-text tabular-nums">
                    {formatCurrency(payment.amount)}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.list.columns.method')}
                    </p>
                    <div className="mt-0.5">
                      <Badge
                        variant={
                          PAYMENT_METHOD_BADGE_VARIANT[payment.paymentMethod]
                        }
                        pill={false}
                      >
                        {getPaymentMethodLabel(payment.paymentMethod, t)}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.list.columns.paymentDate')}
                    </p>
                    <p className="mt-0.5 font-medium text-text-primary tabular-nums">
                      {formatDate(payment.paymentDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.list.columns.collectedBy')}
                    </p>
                    <p className="mt-0.5 font-medium text-text-primary">
                      {getCollectorDisplayName(payment.collectedByName, t)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('billingModule.list.columns.reference')}
                    </p>
                    <p className="mt-0.5 truncate font-medium text-text-secondary tabular-nums">
                      {payment.transactionId || payment.referenceNote || '—'}
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onSelectPayment(payment)}
                >
                  {t('billingModule.list.viewDetailsMobileButton')}
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
