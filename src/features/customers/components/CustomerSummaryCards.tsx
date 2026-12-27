import { AlertCircle, UserCheck, UserPlus, Users } from 'lucide-react';
import { Card } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { CustomerRecord } from '../types/customer.types';

export interface CustomerSummaryCardsProps {
  customers: CustomerRecord[];
}

export function CustomerSummaryCards({ customers }: CustomerSummaryCardsProps) {
  const { t, formatNumber, formatCurrency } = useI18n();

  const totalCustomers = customers.length;
  const activeCustomers = customers.filter((c) => c.status === 'Active').length;
  const newThisMonth = customers.filter((c) => c.isNewThisMonth).length;
  const customersWithDue = customers.filter((c) => c.outstandingDue > 0);
  const totalOutstandingDue = customersWithDue.reduce(
    (sum, c) => sum + c.outstandingDue,
    0
  );
  const totalAppliancesCount = customers.reduce(
    (sum, c) => sum + c.appliances.length,
    0
  );

  const cards = [
    {
      id: 'total-customers',
      label: t('customers.summary.totalCustomers'),
      value: formatNumber(totalCustomers),
      subtext: t('customers.summary.totalCustomersSubtext', {
        count: formatNumber(totalAppliancesCount),
      }),
      icon: Users,
      toneClass: 'bg-primary-50 text-primary-600 border-primary-600/15',
    },
    {
      id: 'active-customers',
      label: t('customers.summary.activeCustomers'),
      value: formatNumber(activeCustomers),
      subtext: t('customers.summary.activeCustomersSubtext', {
        count: formatNumber(totalCustomers - activeCustomers),
      }),
      icon: UserCheck,
      toneClass: 'bg-success-bg text-success-text border-success-border',
    },
    {
      id: 'new-this-month',
      label: t('customers.summary.newThisMonth'),
      value: formatNumber(newThisMonth),
      subtext: t('customers.summary.newThisMonthSubtext'),
      icon: UserPlus,
      toneClass: 'bg-info-bg text-info-text border-info-border',
    },
    {
      id: 'customers-with-due',
      label: t('customers.summary.customersWithDue'),
      value: formatNumber(customersWithDue.length),
      subtext: t('customers.summary.customersWithDueSubtext', {
        amount: formatCurrency(totalOutstandingDue),
      }),
      icon: AlertCircle,
      toneClass: 'bg-danger-bg text-danger-text border-danger-border',
    },
  ];

  return (
    <section aria-label={t('customers.summary.ariaLabel')}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.id} className="sb-card-hover sb-rise-in p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-medium leading-5 text-text-secondary">
                  {item.label}
                </p>
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                    item.toneClass
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4 stroke-[1.75]" />
                </span>
              </div>

              <p className="mt-3 break-words text-[22px] font-bold leading-8 tracking-tight text-text-primary tabular-nums sm:text-[26px]">
                {item.value}
              </p>

              <p className="mt-1.5 text-xs leading-5 text-text-muted tabular-nums">
                {item.subtext}
              </p>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
