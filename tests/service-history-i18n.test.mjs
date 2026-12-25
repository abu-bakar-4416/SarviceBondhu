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

test('Service History module renders Bengali (default) and English views, derives from serviceJobs sorted by scheduledDate, and handles missing/archived records', async () => {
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
    const { ServiceHistoryListSection } = await vite.ssrLoadModule(
      '/src/features/service-history/components/ServiceHistoryListSection.tsx'
    );
    const { ServiceHistoryDetailDrawer } = await vite.ssrLoadModule(
      '/src/features/service-history/components/ServiceHistoryDetailDrawer.tsx'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
    );
    const { MOCK_TECHNICIANS_DATA } = await vite.ssrLoadModule(
      '/src/features/technicians/data/mockTechniciansData.ts'
    );

    const customerMap = new Map(MOCK_CUSTOMERS_DATA.map((c) => [c.id, c]));
    const applianceMap = new Map(MOCK_APPLIANCES_DATA.map((a) => [a.id, a]));
    const technicianMap = new Map(
      MOCK_TECHNICIANS_DATA.map((t) => [t.id, t])
    );
    const noop = () => {};

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. ServiceHistoryPage in Bengali (default) & English + scheduledDate descending sort verification
    const customSortedJobs = [
      {
        ...MOCK_SERVICE_JOBS_DATA[0],
        id: 'job-older',
        jobNumber: '#JOB-2001',
        scheduledDate: '2026-12-01',
      },
      {
        ...MOCK_SERVICE_JOBS_DATA[0],
        id: 'job-newer',
        jobNumber: '#JOB-2002',
        scheduledDate: '2026-12-23',
      },
    ];

    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: customSortedJobs,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_TECHNICIANS_DATA,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(bnPageHtml.includes(bnMessages.serviceHistoryModule.header.title));
    assert.ok(
      bnPageHtml.includes(bnMessages.serviceHistoryModule.summary.totalRecords)
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.serviceHistoryModule.summary.completedServices
      )
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.serviceHistoryModule.summary.ongoingAndHold)
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.serviceHistoryModule.summary.cancelledRecords
      )
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.serviceHistoryModule.list.columns.serviceDate)
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.serviceHistoryModule.list.auditTimelineButton)
    );
    assert.ok(bnPageHtml.includes('৳ '));
    assert.ok(bnPageHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnPageHtml.includes('০১৭১১-২৩৪৫৬৭'));
    // Verify scheduledDate descending derivation: #JOB-2002 (2026-12-23) appears before #JOB-2001 (2026-12-01)
    assert.ok(
      bnPageHtml.indexOf('#JOB-2002') !== -1 &&
        bnPageHtml.indexOf('#JOB-2001') !== -1 &&
        bnPageHtml.indexOf('#JOB-2002') < bnPageHtml.indexOf('#JOB-2001')
    );

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryPage, {
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_TECHNICIANS_DATA,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(enPageHtml.includes(enMessages.serviceHistoryModule.header.title));
    assert.ok(
      enPageHtml.includes(
        enMessages.serviceHistoryModule.summary.completedServices
      )
    );
    assert.ok(
      enPageHtml.includes(enMessages.serviceHistoryModule.list.auditTimelineButton)
    );
    assert.ok(enPageHtml.includes('01711-234567'));
    assert.ok(enPageHtml.includes('href="tel:+8801711234567"'));

    // 2. Empty & no-matches states
    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryListSection, {
        jobs: [],
        totalJobsCount: 0,
        customerMap,
        applianceMap,
        technicianMap,
        onSelectHistoryItem: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onClearFilters: noop,
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.serviceHistoryModule.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryListSection, {
        jobs: [],
        totalJobsCount: 5,
        customerMap,
        applianceMap,
        technicianMap,
        onSelectHistoryItem: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onClearFilters: noop,
      })
    );
    assert.ok(
      noMatchEnHtml.includes(enMessages.serviceHistoryModule.list.noMatchesTitle)
    );

    // 3. ServiceHistoryDetailDrawer in bn & en + missing/archived customer & missing appliance fallback
    const firstJob = MOCK_SERVICE_JOBS_DATA[0];
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceHistoryDetailDrawer, {
        job: firstJob,
        customer: customerMap.get(firstJob.customerId) ?? null,
        appliance: applianceMap.get(firstJob.applianceId) ?? null,
        primaryTechnician: technicianMap.get(firstJob.primaryTechnicianId) ?? null,
        supportingTechnicians: [],
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(
      bnDrawerHtml.includes(
        bnMessages.serviceHistoryModule.drawer.openServiceJobButton
      )
    );
    assert.ok(
      bnDrawerHtml.includes(
        bnMessages.serviceHistoryModule.drawer.reportedProblemHeading
      )
    );
    assert.ok(
      bnDrawerHtml.includes(
        bnMessages.serviceHistoryModule.drawer.financialSummaryHeading
      )
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.serviceHistoryModule.drawer.auditLogHeading)
    );
    assert.ok(bnDrawerHtml.includes('৳ '));

    const missingRelationsEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceHistoryDetailDrawer, {
        job: {
          ...firstJob,
          customerId: 'missing-cust-99',
          applianceId: 'missing-app-99',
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
    assert.ok(missingRelationsEnHtml.includes('Customer unavailable (missing-cust-99)'));
    assert.ok(missingRelationsEnHtml.includes('Appliance unavailable (missing-app-99)'));
    assert.ok(
      missingRelationsEnHtml.includes(
        enMessages.serviceHistoryModule.drawer.unassignedLabel
      )
    );
  } finally {
    await vite.close();
  }
});
