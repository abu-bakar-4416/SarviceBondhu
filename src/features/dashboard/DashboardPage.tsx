import { useMemo } from 'react';
import type { NavRouteId } from '../../components/layout';
import { useI18n } from '../../i18n';
import type { ApplianceRecord } from '../appliances/types/appliance.types';
import type { PaymentRecord } from '../billing';
import { computeBillingSummary } from '../billing';
import type { CustomerRecord } from '../customers';
import type { ServiceJobRecord } from '../service-jobs';
import { DashboardHeader } from './components/DashboardHeader';
import { JobStatusOverviewCard } from './components/JobStatusOverviewCard';
import { KpiSummaryGrid } from './components/KpiSummaryGrid';
import { OutstandingPaymentsCard } from './components/OutstandingPaymentsCard';
import { RecentJobsSection } from './components/RecentJobsSection';
import { TechnicianOverviewCard } from './components/TechnicianOverviewCard';
import { MOCK_DASHBOARD_DATA } from './data/mockDashboardData';
import type {
  DashboardBusinessInfo,
  DashboardKpiMetric,
  JobStatus,
  OutstandingPaymentItem,
  RecentServiceJob,
} from './types/dashboard.types';
import { localizeDashboardBusiness } from './utils/dashboardL10n';

export interface DashboardPageProps {
  onNewJobClick: () => void;
  onNavigate: (route: NavRouteId) => void;
  serviceJobs?: ServiceJobRecord[];
  payments?: PaymentRecord[];
  customers?: CustomerRecord[];
  appliances?: ApplianceRecord[];
  businessOverride?: Partial<DashboardBusinessInfo>;
}

export function DashboardPage({
  onNewJobClick,
  onNavigate,
  serviceJobs,
  payments,
  customers,
  appliances,
  businessOverride,
}: DashboardPageProps) {
  const { locale, t, formatCurrency, formatNumber, formatDate } = useI18n();

  const {
    business: fallbackBusiness,
    kpis: fallbackKpis,
    statusBreakdown,
    recentJobs: fallbackRecentJobs,
    outstandingPayments: fallbackOutstandingPayments,
    technicians,
  } = MOCK_DASHBOARD_DATA;

  const rawBusiness = businessOverride
    ? { ...fallbackBusiness, ...businessOverride }
    : fallbackBusiness;

  const business = useMemo(
    () => localizeDashboardBusiness(rawBusiness, t, locale),
    [rawBusiness, t, locale]
  );

  const { kpis, recentJobs, outstandingPayments } = useMemo(() => {
    const baseLocalizedKpis: DashboardKpiMetric[] = fallbackKpis.map((metric) => {
      if (metric.id === 'todays-jobs') {
        return {
          ...metric,
          label: t('dashboard.kpis.todaysJobs.label'),
          value: formatNumber(14),
          subtext: t('dashboard.kpis.todaysJobs.subtext', {
            completed: formatNumber(6),
            scheduled: formatNumber(8),
          }),
        };
      }
      if (metric.id === 'active-jobs') {
        return {
          ...metric,
          label: t('dashboard.kpis.activeJobs.label'),
          value: formatNumber(9),
          subtext: t('dashboard.kpis.activeJobs.subtext', {
            pending: formatNumber(4),
            inProgress: formatNumber(5),
          }),
        };
      }
      if (metric.id === 'monthly-collection') {
        return {
          ...metric,
          label: t('dashboard.kpis.monthlyCollection.label'),
          value: formatCurrency(148500),
          subtext: t('dashboard.kpis.monthlyCollection.subtext', {
            todayAmount: formatCurrency(18400),
          }),
        };
      }
      return {
        ...metric,
        label: t('dashboard.kpis.totalDue.label'),
        value: formatCurrency(34200),
        subtext: t('dashboard.kpis.totalDue.subtext', {
          count: formatNumber(6),
        }),
      };
    });

    if (!serviceJobs || !payments) {
      return {
        kpis: baseLocalizedKpis,
        recentJobs: fallbackRecentJobs,
        outstandingPayments: fallbackOutstandingPayments,
      };
    }

    const summary = computeBillingSummary(serviceJobs, payments);
    const customerMap = new Map((customers ?? []).map((c) => [c.id, c]));
    const applianceMap = new Map((appliances ?? []).map((a) => [a.id, a]));
    const jobById = new Map(serviceJobs.map((j) => [j.id, j]));

    const updatedKpis: DashboardKpiMetric[] = baseLocalizedKpis.map((metric) => {
      if (metric.id === 'monthly-collection') {
        return {
          ...metric,
          label: t('dashboard.kpis.totalCollected.label'),
          value: formatCurrency(summary.totalCollected),
          subtext: t('dashboard.kpis.totalCollected.subtext', {
            count: formatNumber(summary.validPaymentsCount),
            billed: formatCurrency(summary.totalBilled),
          }),
        };
      }
      if (metric.id === 'total-due') {
        return {
          ...metric,
          label: t('dashboard.kpis.totalDue.label'),
          value: formatCurrency(summary.outstandingDue),
          subtext: t('dashboard.kpis.totalDue.subtext', {
            count: formatNumber(summary.outstandingJobs.length),
          }),
        };
      }
      return metric;
    });

    const updatedRecentJobs: RecentServiceJob[] = fallbackRecentJobs.map(
      (item) => {
        const liveJob = jobById.get(item.id);
        if (!liveJob) return item;
        const mappedStatus: JobStatus =
          liveJob.status === 'On Hold' ? 'Pending' : liveJob.status;
        return {
          ...item,
          status: mappedStatus,
          totalAmount: liveJob.billAmount,
          paymentStatus:
            liveJob.paymentStatus === 'No Charge'
              ? 'Paid'
              : liveJob.paymentStatus,
        };
      }
    );

    const updatedOutstanding: OutstandingPaymentItem[] =
      summary.outstandingJobs.slice(0, 5).map((job) => {
        const cust = customerMap.get(job.customerId);
        const app = applianceMap.get(job.applianceId);
        const dueAmount = Math.max(0, job.billAmount - job.paidAmount);
        return {
          id: job.id,
          jobNumber: job.jobNumber,
          customerName: cust ? cust.name : job.customerId,
          customerPhone: cust ? cust.phone : '',
          serviceLabel: app
            ? `${app.brand} ${app.model} · ${job.serviceType}`
            : job.serviceType,
          totalAmount: job.billAmount,
          paidAmount: job.paidAmount,
          dueAmount,
          paymentStatus: job.paidAmount > 0 ? 'Partial' : 'Unpaid',
          dueSinceLabel: formatDate(job.scheduledDate),
        };
      });

    return {
      kpis: updatedKpis,
      recentJobs: updatedRecentJobs,
      outstandingPayments: updatedOutstanding,
    };
  }, [
    serviceJobs,
    payments,
    customers,
    appliances,
    fallbackKpis,
    fallbackRecentJobs,
    fallbackOutstandingPayments,
    t,
    formatCurrency,
    formatNumber,
    formatDate,
  ]);

  return (
    <div className="space-y-6">
      <DashboardHeader business={business} onNewJobClick={onNewJobClick} />

      <KpiSummaryGrid metrics={kpis} />

      <JobStatusOverviewCard items={statusBreakdown} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentJobsSection
            jobs={recentJobs}
            onViewAllJobs={() => onNavigate('jobs')}
          />
        </div>

        <div className="space-y-6">
          <OutstandingPaymentsCard
            payments={outstandingPayments}
            onViewBilling={() => onNavigate('billing')}
          />
          <TechnicianOverviewCard
            technicians={technicians}
            onViewTechnicians={() => onNavigate('technicians')}
          />
        </div>
      </div>
    </div>
  );
}
