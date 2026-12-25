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

test('Service History live mode supports scheduledDate sorting, role isolation, loading/error/empty states, and Demo separation', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { ServiceHistoryPage } = await vite.ssrLoadModule(
      '/src/features/service-history/ServiceHistoryPage.tsx'
    );
    const { ServiceHistoryDetailDrawer } = await vite.ssrLoadModule(
      '/src/features/service-history/components/ServiceHistoryDetailDrawer.tsx'
    );
    const { ServiceHistoryListSection } = await vite.ssrLoadModule(
      '/src/features/service-history/components/ServiceHistoryListSection.tsx'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );

    const noop = () => {};
    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    const liveCustomer = {
      id: 'cust-live-sh-1',
      customerCode: 'CUST-100001',
      name: 'Nusrat Jahan Live',
      phone: '01788112233',
      address: 'Road 4, Banani',
      area: 'Banani',
      status: 'Archived',
      isNewThisMonth: false,
      totalJobs: 2,
      outstandingDue: 500,
      lastServiceDate: '2026-12-20',
      appliances: [],
      recentHistory: [],
    };
    const liveAppliance = {
      id: 'app-live-sh-1',
      applianceCode: 'APP-100001',
      customerId: 'cust-live-sh-1',
      applianceType: 'AC',
      brand: 'Gree',
      model: 'GWC18',
      warrantyStatus: 'In Warranty',
      lastServiceDate: '2026-12-20',
      conditionStatus: 'Good',
      totalServices: 2,
    };
    const liveTech = {
      id: 'tech-live-sh-1',
      name: 'Kamrul Tech Live',
      phone: '01799001122',
      specializations: ['AC'],
      activeJobsCount: 1,
      completedThisMonth: 1,
      availability: 'Available',
      currentArea: 'Banani',
      accountStatus: 'Active',
    };

    // Scheduled date descending takes priority over statusHistory timestamps
    const liveJobOlderScheduled = {
      id: 'job-live-old-sched',
      jobNumber: '#JOB-9001',
      customerId: 'cust-live-sh-1',
      applianceId: 'app-live-sh-1',
      serviceType: 'Repair',
      issueSummary: 'Older scheduled date but newer status update',
      priority: 'Normal',
      scheduledDate: '2026-12-10',
      scheduledTime: '10:00',
      status: 'Completed',
      primaryTechnicianId: 'tech-live-sh-1',
      supportingTechnicianIds: [],
      billAmount: 2000,
      paidAmount: 2000,
      paymentStatus: 'Paid',
      statusHistory: [
        {
          id: 'sh-1',
          fromStatus: 'In Progress',
          toStatus: 'Completed',
          changedBy: 'Kamrul Tech Live',
          changedAt: '2026-12-24T18:00:00Z',
        },
      ],
      assignmentHistory: [
        {
          id: 'ah-1',
          technicianId: 'tech-live-sh-1',
          technicianName: 'Kamrul Tech Live',
          role: 'Primary',
          action: 'Assigned',
          changedBy: 'Owner Live',
          changedAt: '2026-12-10T09:00:00Z',
        },
      ],
      workNotes: [],
      createdAt: '2026-12-10T08:00:00Z',
    };

    const liveJobNewerScheduled = {
      ...liveJobOlderScheduled,
      id: 'job-live-new-sched',
      jobNumber: '#JOB-9002',
      scheduledDate: '2026-12-22',
      issueSummary: 'Newer scheduled date record',
      billAmount: 1500,
      paidAmount: 1000,
      paymentStatus: 'Partial',
    };

    // 1. Live Owner view in bn & en: Synced badge, no mock leak, scheduledDate sort order preserved
    const ownerBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: [liveJobOlderScheduled, liveJobNewerScheduled],
        customers: [liveCustomer],
        appliances: [liveAppliance],
        technicians: [liveTech],
        liveContext: {
          organizationId: 'org-sh-1',
          shopName: 'Banani Cool Care',
          memberRole: 'owner',
        },
        externalLiveState: {
          isLoading: false,
          error: null,
          onRefresh: noop,
        },
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(ownerBnHtml.includes(bnMessages.serviceHistoryModule.live.syncedBadge));
    assert.ok(ownerBnHtml.includes('Banani Cool Care'));
    assert.ok(!ownerBnHtml.includes(bnMessages.serviceHistoryModule.header.demoBadge));
    assert.ok(!ownerBnHtml.includes(MOCK_CUSTOMERS_DATA[0].name));
    assert.ok(!ownerBnHtml.includes(MOCK_SERVICE_JOBS_DATA[0].jobNumber));
    assert.ok(
      ownerBnHtml.indexOf('#JOB-9002') !== -1 &&
        ownerBnHtml.indexOf('#JOB-9001') !== -1 &&
        ownerBnHtml.indexOf('#JOB-9002') < ownerBnHtml.indexOf('#JOB-9001')
    );

    const ownerEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: [liveJobNewerScheduled],
        customers: [liveCustomer],
        appliances: [liveAppliance],
        technicians: [liveTech],
        liveContext: {
          organizationId: 'org-sh-1',
          shopName: 'Banani Cool Care',
          memberRole: 'owner',
        },
        externalLiveState: {
          isLoading: false,
          error: null,
          onRefresh: noop,
        },
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(ownerEnHtml.includes(enMessages.serviceHistoryModule.live.syncedBadge));
    assert.ok(ownerEnHtml.includes(enMessages.serviceHistoryModule.list.columns.bill));
    assert.ok(ownerEnHtml.includes(enMessages.serviceHistoryModule.list.columns.payment));
    assert.ok(ownerEnHtml.includes('Nusrat Jahan Live'));
    assert.ok(ownerEnHtml.includes(enMessages.common.archived));

    // 2. Live Technician view hides financials & shows restriction notice (bn & en)
    const techJobsSanitized = [
      {
        ...liveJobNewerScheduled,
        billAmount: 0,
        paidAmount: 0,
        paymentStatus: 'Unpaid',
        assignmentHistory: [],
      },
    ];
    const techEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: techJobsSanitized,
        customers: [liveCustomer],
        appliances: [liveAppliance],
        technicians: [liveTech],
        liveContext: {
          organizationId: 'org-sh-1',
          shopName: 'Banani Cool Care',
          memberRole: 'technician',
          memberId: 'tech-live-sh-1',
        },
        externalLiveState: {
          isLoading: false,
          error: null,
          onRefresh: noop,
        },
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(
      techEnHtml.includes(enMessages.serviceHistoryModule.live.technicianScopeHint)
    );
    assert.ok(
      techEnHtml.includes(
        enMessages.serviceHistoryModule.summary.completedRestrictedSubtext
      )
    );
    assert.ok(!techEnHtml.includes('<th>Bill</th>'));
    assert.ok(!techEnHtml.includes('<th>Payment</th>'));
    assert.ok(!techEnHtml.includes('৳'));

    const techDrawerBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryDetailDrawer, {
        job: techJobsSanitized[0],
        customer: liveCustomer,
        appliance: liveAppliance,
        primaryTechnician: liveTech,
        supportingTechnicians: [],
        hideFinancials: true,
        isLiveTechnicianView: true,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(
      techDrawerBnHtml.includes(
        bnMessages.serviceHistoryModule.live.technicianFinancialRestricted
      )
    );
    assert.ok(
      techDrawerBnHtml.includes(
        bnMessages.serviceHistoryModule.live.technicianAssignmentRestricted
      )
    );
    assert.ok(!techDrawerBnHtml.includes('৳'));

    // 3. Loading, Error & Retry, Empty state, and No-audit fallback
    const loadingEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: [],
        customers: [],
        appliances: [],
        technicians: [],
        liveContext: {
          organizationId: 'org-sh-1',
          shopName: 'Banani Cool Care',
          memberRole: 'manager',
        },
        externalLiveState: {
          isLoading: true,
          error: null,
          onRefresh: noop,
        },
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(loadingEnHtml.includes('aria-busy="true"'));
    assert.ok(loadingEnHtml.includes(enMessages.serviceHistoryModule.list.loadingAria));

    const errorBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: [],
        customers: [],
        appliances: [],
        technicians: [],
        liveContext: {
          organizationId: 'org-sh-1',
          shopName: 'Banani Cool Care',
          memberRole: 'manager',
        },
        externalLiveState: {
          isLoading: false,
          error: 'সার্ভার সংযোগ ব্যর্থ হয়েছে',
          onRefresh: noop,
        },
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(errorBnHtml.includes('role="alert"'));
    assert.ok(errorBnHtml.includes(bnMessages.serviceHistoryModule.live.errorTitle));
    assert.ok(errorBnHtml.includes(bnMessages.serviceHistoryModule.live.retryButton));
    assert.ok(errorBnHtml.includes('সার্ভার সংযোগ ব্যর্থ হয়েছে'));

    const emptyLiveHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryListSection, {
        jobs: [],
        totalJobsCount: 0,
        customerMap: new Map(),
        applianceMap: new Map(),
        technicianMap: new Map(),
        hideFinancials: false,
        onSelectHistoryItem: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onClearFilters: noop,
      })
    );
    assert.ok(emptyLiveHtml.includes(enMessages.serviceHistoryModule.list.emptyTitle));

    const noAuditDrawerEn = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryDetailDrawer, {
        job: {
          ...liveJobNewerScheduled,
          statusHistory: [],
          assignmentHistory: [],
        },
        customer: null,
        appliance: null,
        primaryTechnician: null,
        supportingTechnicians: [],
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(
      noAuditDrawerEn.includes(enMessages.serviceHistoryModule.drawer.noAuditEvents)
    );
  } finally {
    await vite.close();
  }
});
