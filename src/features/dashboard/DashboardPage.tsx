import {
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Users,
  Wrench,
  Briefcase,
} from 'lucide-react';
import { useMemo } from 'react';
import type { NavRouteId } from '../../components/layout';
import { Button, Card } from '../../components/ui';
import { useI18n } from '../../i18n';
import { ApplianceCategorySections } from '../appliances/components/ApplianceCategorySections';
import type {
  ApplianceRecord,
  ApplianceType,
} from '../appliances/types/appliance.types';
import type { PaymentRecord } from '../billing/types/billing.types';
import { computeBillingSummary } from '../billing/utils/billingHelpers';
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
  JobStatusCount,
  LiveDashboardState,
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
  isLiveMode?: boolean;
  liveDashboard?: LiveDashboardState;
  /** Open Appliances page filtered to this service category. */
  onViewCategoryAppliances?: (type: ApplianceType) => void;
  /** Open Service Jobs page filtered to this service category. */
  onViewCategoryJobs?: (type: ApplianceType) => void;
}

export function DashboardPage({
  onNewJobClick,
  onNavigate,
  serviceJobs,
  payments,
  customers,
  appliances,
  businessOverride,
  isLiveMode = false,
  liveDashboard,
  onViewCategoryAppliances,
  onViewCategoryJobs,
}: DashboardPageProps) {
  const { locale, t, formatCurrency, formatNumber, formatDate } = useI18n();

  const {
    business: fallbackBusiness,
    kpis: fallbackKpis,
    statusBreakdown: demoStatusBreakdown,
    recentJobs: fallbackRecentJobs,
    outstandingPayments: fallbackOutstandingPayments,
    technicians: demoTechnicians,
  } = MOCK_DASHBOARD_DATA;

  const liveSummary = isLiveMode ? liveDashboard?.summary ?? null : null;

  const rawBusiness: DashboardBusinessInfo = isLiveMode
    ? {
        shopName: businessOverride?.shopName?.trim() || 'ServiceBondhu',
        cityLabel: businessOverride?.cityLabel?.trim() || '',
        dateLabel:
          liveSummary?.bdtToday ??
          businessOverride?.dateLabel ??
          new Date().toISOString().slice(0, 10),
        summaryNote:
          businessOverride?.summaryNote?.trim() ||
          t('dashboard.liveStates.defaultSummaryNote'),
      }
    : businessOverride
      ? { ...fallbackBusiness, ...businessOverride }
      : fallbackBusiness;

  const business = useMemo(
    () =>
      isLiveMode
        ? {
            ...rawBusiness,
            dateLabel: formatDate(rawBusiness.dateLabel, {
              monthFormat: 'long',
            }),
          }
        : localizeDashboardBusiness(rawBusiness, t, locale),
    [isLiveMode, rawBusiness, t, locale, formatDate]
  );

  // Demo mode computation (preserved cleanly, never invoked in Live Mode)
  const demoComputed = useMemo(() => {
    if (isLiveMode) {
      return null;
    }

    const baseLocalizedKpis: DashboardKpiMetric[] = fallbackKpis.map(
      (metric) => {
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
      }
    );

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
    const fallbackJobIds = new Set(fallbackRecentJobs.map((item) => item.id));
    const techNameById = new Map(demoTechnicians.map((tech) => [tech.id, tech.name]));

    const statusCounts: Record<JobStatus, number> = {
      Pending: 0,
      Assigned: 0,
      'In Progress': 0,
      'On Hold': 0,
      Completed: 0,
      Cancelled: 0,
    };
    for (const job of serviceJobs) {
      statusCounts[job.status] = (statusCounts[job.status] ?? 0) + 1;
    }

    const dynamicStatusBreakdown: JobStatusCount[] = [
      { status: 'Pending', count: statusCounts.Pending },
      { status: 'Assigned', count: statusCounts.Assigned },
      { status: 'In Progress', count: statusCounts['In Progress'] },
      ...(statusCounts['On Hold'] > 0
        ? [{ status: 'On Hold' as const, count: statusCounts['On Hold'] }]
        : []),
      { status: 'Completed', count: statusCounts.Completed },
      { status: 'Cancelled', count: statusCounts.Cancelled },
    ];

    const activeDemoJobs =
      statusCounts.Pending +
      statusCounts.Assigned +
      statusCounts['In Progress'] +
      statusCounts['On Hold'];

    const updatedKpis: DashboardKpiMetric[] = baseLocalizedKpis.map((metric) => {
      if (metric.id === 'todays-jobs') {
        return {
          ...metric,
          label: t('dashboard.kpis.todaysJobs.label'),
          value: formatNumber(serviceJobs.length),
          subtext: t('dashboard.kpis.todaysJobs.liveSubtext', {
            completed: formatNumber(statusCounts.Completed),
            total: formatNumber(serviceJobs.length),
          }),
        };
      }
      if (metric.id === 'active-jobs') {
        return {
          ...metric,
          label: t('dashboard.kpis.activeJobs.label'),
          value: formatNumber(activeDemoJobs),
          subtext: t('dashboard.kpis.activeJobs.subtext', {
            pending: formatNumber(statusCounts.Pending),
            inProgress: formatNumber(statusCounts['In Progress']),
          }),
        };
      }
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

    const newlyCreatedJobs: RecentServiceJob[] = serviceJobs
      .filter((job) => !fallbackJobIds.has(job.id))
      .map((job) => {
        const cust = customerMap.get(job.customerId);
        const app = applianceMap.get(job.applianceId);
        const category =
          app?.applianceType && app.applianceType !== 'Other'
            ? app.applianceType
            : 'AC';
        const mappedStatus: JobStatus = job.status;
        return {
          id: job.id,
          jobNumber: job.jobNumber,
          customerName: cust ? cust.name : job.customerId,
          customerPhone: cust ? cust.phone : '',
          area: cust?.area ?? '',
          applianceCategory: category,
          applianceModel: app ? `${app.brand} ${app.model}` : job.serviceType,
          issueSummary: job.issueSummary,
          technicianName: job.primaryTechnicianId
            ? (techNameById.get(job.primaryTechnicianId) ?? null)
            : null,
          scheduledLabel: job.scheduledDate,
          priority: job.priority === 'Urgent' ? 'Urgent' : 'Normal',
          status: mappedStatus,
          totalAmount: job.billAmount,
          paymentStatus:
            job.paymentStatus === 'No Charge'
              ? 'Paid'
              : job.paymentStatus,
        };
      });

    const updatedRecentJobs: RecentServiceJob[] = [
      ...newlyCreatedJobs,
      ...fallbackRecentJobs.map((item) => {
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
      }),
    ].slice(0, 8);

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
      statusBreakdown: dynamicStatusBreakdown,
      recentJobs: updatedRecentJobs,
      outstandingPayments: updatedOutstanding,
      heroMetrics: {
        completedJobs: statusCounts.Completed,
        totalJobs: serviceJobs.length,
        activeJobs: activeDemoJobs,
        totalDue: summary.outstandingDue,
        totalCustomers: customers?.length ?? 0,
        totalAppliances: appliances?.length ?? 0,
        hideFinancials: false,
      },
    };
  }, [
    isLiveMode,
    serviceJobs,
    payments,
    customers,
    appliances,
    demoTechnicians,
    fallbackKpis,
    fallbackRecentJobs,
    fallbackOutstandingPayments,
    t,
    formatCurrency,
    formatNumber,
    formatDate,
  ]);

  // Live mode computation strictly from backend RPC summary
  const liveComputed = useMemo(() => {
    if (!isLiveMode || !liveSummary) {
      return null;
    }

    const statusCount = (status: JobStatus): number =>
      liveSummary.statusBreakdown.find((item) => item.status === status)?.count ??
      0;

    const pendingCount = statusCount('Pending');
    const assignedCount = statusCount('Assigned');
    const inProgressCount = statusCount('In Progress');
    const onHoldCount = statusCount('On Hold');
    const completedCount = statusCount('Completed');
    const activePipelineCount =
      pendingCount + assignedCount + inProgressCount + onHoldCount;

    const kpis: DashboardKpiMetric[] = liveSummary.canViewFinancials
      ? [
          {
            id: 'todays-jobs',
            label: t('dashboard.kpis.todaysJobs.label'),
            value: formatNumber(liveSummary.todaysJobsCount),
            subtext: t('dashboard.kpis.todaysJobs.liveSubtext', {
              completed: formatNumber(liveSummary.todaysCompletedCount),
              total: formatNumber(liveSummary.totalServiceJobs),
            }),
            tone: 'primary',
          },
          {
            id: 'active-jobs',
            label: t('dashboard.kpis.activeJobs.label'),
            value: formatNumber(activePipelineCount),
            subtext: t('dashboard.kpis.activeJobs.liveSubtext', {
              pending: formatNumber(pendingCount),
              assigned: formatNumber(assignedCount),
              inProgress: formatNumber(inProgressCount),
              onHold: formatNumber(onHoldCount),
            }),
            tone: 'info',
          },
          {
            id: 'monthly-collection',
            label: t('dashboard.kpis.monthlyCollection.label'),
            value: formatCurrency(liveSummary.monthlyCollectedAmount ?? 0),
            subtext: t('dashboard.kpis.monthlyCollection.subtext', {
              todayAmount: formatCurrency(liveSummary.todayCollectedAmount ?? 0),
            }),
            tone: 'success',
          },
          {
            id: 'total-due',
            label: t('dashboard.kpis.totalDue.label'),
            value: formatCurrency(liveSummary.totalOutstandingDue ?? 0),
            subtext: t('dashboard.kpis.totalDue.subtext', {
              count: formatNumber(liveSummary.outstandingJobsCount ?? 0),
            }),
            tone: 'danger',
          },
        ]
      : [
          {
            id: 'todays-jobs',
            label: t('dashboard.kpis.assignedJobs.label'),
            value: formatNumber(liveSummary.totalServiceJobs),
            subtext: t('dashboard.kpis.assignedJobs.subtext', {
              todayCount: formatNumber(liveSummary.todaysJobsCount),
              completedToday: formatNumber(liveSummary.todaysCompletedCount),
            }),
            tone: 'primary',
          },
          {
            id: 'active-jobs',
            label: t('dashboard.kpis.activeJobs.label'),
            value: formatNumber(activePipelineCount),
            subtext: t('dashboard.kpis.activeJobs.liveSubtext', {
              pending: formatNumber(pendingCount),
              assigned: formatNumber(assignedCount),
              inProgress: formatNumber(inProgressCount),
              onHold: formatNumber(onHoldCount),
            }),
            tone: 'info',
          },
          {
            id: 'completed-jobs',
            label: t('dashboard.kpis.completedAssigned.label'),
            value: formatNumber(completedCount),
            subtext: t('dashboard.kpis.completedAssigned.subtext'),
            tone: 'success',
          },
          {
            id: 'assigned-customers',
            label: t('dashboard.kpis.assignedScope.label'),
            value: formatNumber(liveSummary.totalCustomers),
            subtext: t('dashboard.kpis.assignedScope.subtext', {
              appliances: formatNumber(liveSummary.totalAppliances),
            }),
            tone: 'primary',
          },
        ];

    const statusBreakdown: JobStatusCount[] = liveSummary.statusBreakdown;

    return {
      kpis,
      statusBreakdown,
      recentJobs: liveSummary.recentJobs,
      outstandingPayments: liveSummary.outstandingPayments,
      technicians: liveSummary.technicians,
      completedCount,
      heroMetrics: {
        completedJobs: completedCount,
        totalJobs: liveSummary.totalServiceJobs,
        activeJobs: activePipelineCount,
        totalDue: liveSummary.canViewFinancials
          ? (liveSummary.totalOutstandingDue ?? 0)
          : null,
        totalCustomers: liveSummary.totalCustomers,
        totalAppliances: liveSummary.totalAppliances,
        hideFinancials: !liveSummary.canViewFinancials,
      },
    };
  }, [isLiveMode, liveSummary, t, formatCurrency, formatNumber]);

  const canCreateJob =
    !isLiveMode || liveSummary?.memberRole !== 'technician';

  // Main dashboard section: one clear section per service/appliance category
  // (AC, fridge, water purifier, …) so a technician/shop owner sees their own
  // service immediately on opening the dashboard. Counts come from the shared
  // appliances/jobs already loaded by App (demo state or live workspace) —
  // no extra fetch here.
  const myServicesSection = (
    <ApplianceCategorySections
      appliances={appliances ?? []}
      serviceJobs={serviceJobs ?? []}
      selectedType="All"
      heading={t('dashboard.myServices.title')}
      subheading={t('dashboard.myServices.subtitle')}
      headingId="dashboard-my-services-heading"
      onSelectCategory={(type) => {
        if (type !== 'All') onViewCategoryAppliances?.(type);
      }}
      onViewCategoryJobs={onViewCategoryJobs}
    />
  );

  if (isLiveMode) {
    return (
      <div className="space-y-6">
        <DashboardHeader
          business={business}
          onNewJobClick={onNewJobClick}
          onNavigate={onNavigate}
          metrics={liveComputed?.heroMetrics}
          isLiveMode
          isRefreshing={Boolean(liveDashboard?.isLoading)}
          onRefresh={liveDashboard?.onRefresh}
          canCreateJob={canCreateJob}
        />

        {liveDashboard?.error && (
          <Card className="border-danger-border bg-danger-bg/60 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-danger-text">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">
                    {t('dashboard.liveStates.errorTitle')}
                  </p>
                  <p className="text-xs opacity-90">{liveDashboard.error}</p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={liveDashboard.onRefresh}
              >
                {t('common.retry')}
              </Button>
            </div>
          </Card>
        )}

        {!liveSummary && liveDashboard?.isLoading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <Card key={idx} className="p-5">
                  <div className="h-4 w-28 animate-pulse rounded bg-subtle" />
                  <div className="mt-4 h-7 w-24 animate-pulse rounded bg-subtle" />
                  <div className="mt-2 h-3 w-36 animate-pulse rounded bg-subtle" />
                </Card>
              ))}
            </div>
            <Card className="p-6 text-center">
              <p className="text-sm font-medium text-text-primary">
                {t('dashboard.liveStates.loadingTitle')}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {t('dashboard.liveStates.loadingDescription')}
              </p>
            </Card>
          </div>
        ) : liveSummary && liveComputed ? (
          <>
            {!liveSummary.canViewFinancials && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-4 py-3 text-xs text-info-text"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('dashboard.liveRegistry.technicianScopeNotice')}</span>
              </div>
            )}

            <KpiSummaryGrid metrics={liveComputed.kpis} />

            {myServicesSection}

            {/* Live Shop Registry Summary Strip (Customers, Appliances, Jobs) */}
            <section aria-label={t('dashboard.liveRegistry.ariaLabel')}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Card className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs font-medium text-text-muted">
                      {liveSummary.canViewFinancials
                        ? t('dashboard.liveRegistry.customersLabel')
                        : t('dashboard.liveRegistry.assignedCustomersLabel')}
                    </p>
                    <p className="mt-1 text-xl font-bold text-text-primary tabular-nums">
                      {formatNumber(liveSummary.totalCustomers)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {t('dashboard.liveRegistry.customersSubtext')}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-default bg-canvas text-primary-600">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Card>

                <Card className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs font-medium text-text-muted">
                      {liveSummary.canViewFinancials
                        ? t('dashboard.liveRegistry.appliancesLabel')
                        : t('dashboard.liveRegistry.assignedAppliancesLabel')}
                    </p>
                    <p className="mt-1 text-xl font-bold text-text-primary tabular-nums">
                      {formatNumber(liveSummary.totalAppliances)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {t('dashboard.liveRegistry.appliancesSubtext')}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-default bg-canvas text-primary-600">
                    <Wrench className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Card>

                <Card className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs font-medium text-text-muted">
                      {t('dashboard.liveRegistry.totalJobsLabel')}
                    </p>
                    <p className="mt-1 text-xl font-bold text-text-primary tabular-nums">
                      {formatNumber(liveSummary.totalServiceJobs)}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-text-muted">
                      <CheckCircle2 className="h-3 w-3 text-success-text" aria-hidden="true" />
                      {t('dashboard.liveRegistry.totalJobsSubtext', {
                        completed: formatNumber(liveComputed.completedCount),
                      })}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-default bg-canvas text-primary-600">
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Card>
              </div>
            </section>

            <JobStatusOverviewCard items={liveComputed.statusBreakdown} />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <RecentJobsSection
                  jobs={liveComputed.recentJobs}
                  hideFinancials={!liveSummary.canViewFinancials}
                  onViewAllJobs={() => onNavigate('jobs')}
                />
              </div>

              <div className="space-y-6">
                {liveSummary.canViewFinancials && (
                  <OutstandingPaymentsCard
                    payments={liveComputed.outstandingPayments}
                    onViewBilling={() => onNavigate('billing')}
                  />
                )}
                <TechnicianOverviewCard
                  technicians={liveComputed.technicians}
                  onViewTechnicians={() => onNavigate('technicians')}
                />
              </div>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeader
        business={business}
        onNewJobClick={onNewJobClick}
        onNavigate={onNavigate}
        metrics={demoComputed?.heroMetrics}
      />

      <KpiSummaryGrid metrics={demoComputed?.kpis ?? []} />

      {myServicesSection}

      <JobStatusOverviewCard
        items={demoComputed?.statusBreakdown ?? demoStatusBreakdown}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentJobsSection
            jobs={demoComputed?.recentJobs ?? []}
            onViewAllJobs={() => onNavigate('jobs')}
          />
        </div>

        <div className="space-y-6">
          <OutstandingPaymentsCard
            payments={demoComputed?.outstandingPayments ?? []}
            onViewBilling={() => onNavigate('billing')}
          />
          <TechnicianOverviewCard
            technicians={demoTechnicians}
            onViewTechnicians={() => onNavigate('technicians')}
          />
        </div>
      </div>
    </div>
  );
}
