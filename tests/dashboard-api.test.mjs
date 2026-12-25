import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';

function decodeEntities(html) {
  return html.replaceAll('&amp;', '&').replaceAll('&#x27;', "'");
}

test('Dashboard Live API, role isolation, zero-fallback guard, and bilingual SSR rendering', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const {
      DashboardApiError,
      fetchLiveDashboardSummary,
      mapRpcDashboardSummaryRow,
      mapSupabaseDashboardError,
      resolveDashboardErrorMessage,
    } = await vite.ssrLoadModule('/src/features/dashboard/services/dashboardApi.ts');
    const { DashboardPage } = await vite.ssrLoadModule(
      '/src/features/dashboard/DashboardPage.tsx'
    );

    const mockOwnerRow = {
      organization_id: 'org-1',
      member_role: 'owner',
      can_view_financials: true,
      bdt_today: '2026-12-25',
      total_customers: 42,
      total_appliances: 58,
      total_service_jobs: 17,
      todays_jobs_count: 3,
      todays_completed_count: 1,
      monthly_collected_amount: 12500,
      today_collected_amount: 3200,
      total_outstanding_due: 4500,
      outstanding_jobs_count: 2,
      status_breakdown: [
        { status: 'Pending', count: 2 },
        { status: 'Assigned', count: 3 },
        { status: 'In Progress', count: 4 },
        { status: 'On Hold', count: 1 },
        { status: 'Completed', count: 6 },
        { status: 'Cancelled', count: 1 },
      ],
      recent_jobs: [
        {
          id: 'job-1',
          jobNumber: 'JOB-0017',
          customerName: 'Karim Uddin',
          customerPhone: '01711112222',
          area: 'Mirpur',
          applianceCategory: 'AC',
          applianceModel: 'Gree 1.5T',
          issueSummary: 'Gas refill & cooling check',
          technicianName: 'Tariq Tech',
          scheduledAt: '2026-12-25T10:00:00Z',
          createdAt: '2026-12-25T09:00:00Z',
          priority: 'Urgent',
          status: 'In Progress',
          totalAmount: 3500,
          paymentStatus: 'Partial',
        },
      ],
      outstanding_payments: [
        {
          id: 'job-1',
          jobNumber: 'JOB-0017',
          customerName: 'Karim Uddin',
          customerPhone: '01711112222',
          serviceLabel: 'Gree 1.5T · Repair',
          totalAmount: 3500,
          paidAmount: 1000,
          dueAmount: 2500,
          paymentStatus: 'Partial',
          dueSinceIso: '2026-12-25T09:00:00Z',
        },
      ],
      technicians: [
        {
          id: 'tech-1',
          name: 'Tariq Tech',
          phone: '01811112222',
          specializations: ['AC', 'RO Purifier'],
          activeJobsCount: 3,
          completedThisMonth: 5,
          availability: 'In Field',
          currentArea: '',
        },
      ],
    };

    const mappedOwner = mapRpcDashboardSummaryRow(mockOwnerRow);
    assert.equal(mappedOwner.canViewFinancials, true);
    assert.equal(mappedOwner.totalCustomers, 42);
    assert.equal(mappedOwner.totalAppliances, 58);
    assert.equal(mappedOwner.totalServiceJobs, 17);
    assert.equal(mappedOwner.monthlyCollectedAmount, 12500);
    assert.equal(mappedOwner.totalOutstandingDue, 4500);
    assert.deepEqual(mappedOwner.technicians[0].specializations, [
      'AC',
      'Water Purifier',
    ]);

    const fakeClient = {
      rpc: async (fnName, args) => {
        assert.equal(fnName, 'rpc_get_dashboard_summary');
        assert.equal(args.p_organization_id, 'org-1');
        return { data: [mockOwnerRow], error: null };
      },
    };
    const fetched = await fetchLiveDashboardSummary('org-1', { client: fakeClient });
    assert.equal(fetched.organizationId, 'org-1');
    assert.equal(fetched.recentJobs.length, 1);

    // Technician sanitization strips financials even if array items were passed
    const techSummary = mapRpcDashboardSummaryRow({
      ...mockOwnerRow,
      member_role: 'technician',
      can_view_financials: false,
      monthly_collected_amount: 99999,
      today_collected_amount: 999,
      total_outstanding_due: 888,
      outstanding_jobs_count: 5,
    });
    assert.equal(techSummary.canViewFinancials, false);
    assert.equal(techSummary.monthlyCollectedAmount, null);
    assert.equal(techSummary.totalOutstandingDue, null);
    assert.deepEqual(techSummary.outstandingPayments, []);
    assert.equal(techSummary.recentJobs[0].totalAmount, null);
    assert.equal(techSummary.recentJobs[0].paymentStatus, null);

    // Error mapping
    assert.equal(
      mapSupabaseDashboardError({ code: '42501', message: 'Denied' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseDashboardError({ message: 'Failed to fetch' }).code,
      'NETWORK_ERROR'
    );
    assert.equal(
      resolveDashboardErrorMessage(
        new DashboardApiError('UNAUTHORIZED', 'denied'),
        (key) => (key === 'dashboard.liveStates.errors.unauthorized' ? 'No access' : key)
      ),
      'No access'
    );

    const renderDash = (locale, props) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(
            I18nProvider,
            { initialLocale: locale },
            React.createElement(DashboardPage, {
              onNewJobClick: () => {},
              onNavigate: () => {},
              ...props,
            })
          )
        )
      );

    // 1. Live Owner Bangla + English renders live data and NEVER shows Demo badge
    const liveOwnerBn = renderDash('bn', {
      isLiveMode: true,
      businessOverride: { shopName: 'ঢাকা সার্ভিস হাব', cityLabel: 'মিরপুর' },
      liveDashboard: {
        summary: mappedOwner,
        isLoading: false,
        error: null,
        onRefresh: () => {},
      },
    });
    assert.match(liveOwnerBn, /ঢাকা সার্ভিস হাব/);
    assert.match(liveOwnerBn, new RegExp(bnMessages.app.liveSyncedBadge));
    assert.doesNotMatch(liveOwnerBn, new RegExp(bnMessages.app.demoDataBadge));
    assert.doesNotMatch(liveOwnerBn, /Dhaka Cooling/);
    assert.match(liveOwnerBn, /#JOB-0017/);

    const liveOwnerEn = renderDash('en', {
      isLiveMode: true,
      businessOverride: { shopName: 'Dhaka Service Hub', cityLabel: 'Mirpur' },
      liveDashboard: {
        summary: mappedOwner,
        isLoading: false,
        error: null,
        onRefresh: () => {},
      },
    });
    assert.match(liveOwnerEn, /Dhaka Service Hub/);
    assert.match(liveOwnerEn, new RegExp(enMessages.app.liveSyncedBadge));
    assert.match(liveOwnerEn, /Total Customers/);
    assert.match(liveOwnerEn, /Registered Appliances/);
    assert.match(liveOwnerEn, /Total Service Jobs/);

    // 2. Live Technician hides financial KPIs, OutstandingPaymentsCard, and New Job CTA
    const liveTechEn = renderDash('en', {
      isLiveMode: true,
      businessOverride: { shopName: 'Dhaka Service Hub' },
      liveDashboard: {
        summary: techSummary,
        isLoading: false,
        error: null,
        onRefresh: () => {},
      },
    });
    assert.match(liveTechEn, /My Assigned Jobs/);
    assert.match(liveTechEn, /Shop financials are hidden for your role/);
    assert.doesNotMatch(liveTechEn, /Monthly Collection/);
    assert.doesNotMatch(liveTechEn, /Total Due Amount/);
    assert.doesNotMatch(liveTechEn, /Pending & Due Payments/);
    assert.doesNotMatch(liveTechEn, /New Job/);

    // 3. Live error state never falls back to Demo Data
    const liveErrorEn = renderDash('en', {
      isLiveMode: true,
      businessOverride: { shopName: 'Dhaka Service Hub' },
      liveDashboard: {
        summary: null,
        isLoading: false,
        error: 'Access denied',
        onRefresh: () => {},
      },
    });
    assert.match(liveErrorEn, /Failed to load live dashboard data/);
    assert.match(liveErrorEn, /Access denied/);
    assert.doesNotMatch(liveErrorEn, /Dhaka Cooling/);
  } finally {
    await vite.close();
  }
});
