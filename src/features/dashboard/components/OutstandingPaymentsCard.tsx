import { ArrowRight, Phone } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { toBdTelHref } from '../../../utils/formatters';
import type { OutstandingPaymentItem } from '../types/dashboard.types';
import {
  getPaymentStatusLabel,
  localizeScheduleOrDueLabel,
} from '../utils/dashboardL10n';

export interface OutstandingPaymentsCardProps {
  payments: OutstandingPaymentItem[];
  onViewBilling: () => void;
}

export function OutstandingPaymentsCard({
  payments,
  onViewBilling,
}: OutstandingPaymentsCardProps) {
  const { locale, t, formatCurrency, formatPhone } = useI18n();
  const totalListedDue = payments.reduce(
    (sum, item) => sum + item.dueAmount,
    0
  );

  return (
    <Card padded={false}>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>{t('dashboard.outstandingPayments.title')}</CardTitle>
          <CardDescription>
            {t('dashboard.outstandingPayments.subtitle', {
              amount: formatCurrency(totalListedDue),
            })}
          </CardDescription>
        </div>

        <Button
          variant="ghost"
          size="sm"
          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onViewBilling}
          className="shrink-0"
        >
          {t('dashboard.outstandingPayments.viewBilling')}
        </Button>
      </CardHeader>

      <CardContent className="divide-y divide-subtle p-0 sm:p-0">
        {payments.length === 0 ? (
          <div className="px-5 py-6 text-center">
            <p className="text-sm font-medium text-text-primary">
              {t('dashboard.outstandingPayments.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('dashboard.outstandingPayments.emptyDescription')}
            </p>
          </div>
        ) : (
          payments.map((item) => (
            <div key={item.id} className="space-y-1.5 px-5 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-text-muted tabular-nums">
                      {item.jobNumber}
                    </span>
                    <Badge
                      variant={
                        item.paymentStatus === 'Unpaid' ? 'danger' : 'warning'
                      }
                    >
                      {getPaymentStatusLabel(item.paymentStatus, t)}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-text-primary">
                    {item.customerName}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-danger-text tabular-nums">
                    {formatCurrency(item.dueAmount)}
                  </p>
                  <p className="text-[11px] text-text-muted tabular-nums">
                    {t('dashboard.outstandingPayments.ofTotal', {
                      total: formatCurrency(item.totalAmount),
                    })}
                  </p>
                </div>
              </div>

              <p className="truncate text-xs text-text-secondary">
                {item.serviceLabel}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-text-muted">
                {item.customerPhone ? (
                  <a
                    href={toBdTelHref(item.customerPhone)}
                    className="inline-flex items-center gap-1 text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {formatPhone(item.customerPhone)}
                  </a>
                ) : (
                  <span />
                )}
                <span>
                  {t('dashboard.outstandingPayments.dueSince', {
                    when: localizeScheduleOrDueLabel(item.dueSinceLabel, t, locale),
                  })}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
