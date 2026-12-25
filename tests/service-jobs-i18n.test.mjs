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

test('Service Jobs module renders Bengali (default) and English lists, cards, details drawer, create modal, statuses, and empty states', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { ServiceJobsPage } = await vite.ssrLoadModule(
      '/src/features/service-jobs/ServiceJobsPage.tsx'
    );
    const { ServiceJobsListSection } = await vite.ssrLoadModule(
      '/src/features/service-jobs/components/ServiceJobsListSection.tsx'
    );
    const { JobDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/service-jobs/components/JobDetailsDrawer.tsx'
    );
    const { CreateServiceJobModal } = await vite.ssrLoadModule(
      '/src/features/service-jobs/components/CreateServiceJobModal.tsx'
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
    const { MOCK_DASHBOARD_DATA } = await vite.ssrLoadModule(
      '/src/features/dashboard/data/mockDashboardData.ts'
    );

    const customerMap = new Map(MOCK_CUSTOMERS_DATA.map((c) => [c.id, c]));
    const applianceMap = new Map(MOCK_APPLIANCES_DATA.map((a) => [a.id, a]));
    const technicianMap = new Map(
      MOCK_DASHBOARD_DATA.technicians.map((t) => [t.id, t])
    );

    const noop = () => {};

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. ServiceJobsPage in Bengali (default) & English
    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceJobsPage, {
        jobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        demoNotice:
          'Demo service job #JOB-1049 (Pending) created in local in-memory state.',
        onDismissNotice: noop,
        onNewJobClick: noop,
        onCreateFollowUpJob: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.header.title));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.header.newJobButton));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.pending));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.assigned));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.inProgress));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.onHold));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.completed));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.statuses.cancelled));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.list.columns.jobId));
    assert.ok(bnPageHtml.includes(bnMessages.serviceJobsModule.list.viewDetailsMobileButton));
    assert.ok(bnPageHtml.includes('#JOB-1049'));
    assert.ok(bnPageHtml.includes('সেশনের মেমোরিতে'));
    assert.ok(bnPageHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnPageHtml.includes('০১৭১১-২৩৪৫৬৭'));
    assert.ok(bnPageHtml.includes('৳ '));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(ServiceJobsPage, {
        jobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        onNewJobClick: noop,
        onCreateFollowUpJob: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(enPageHtml.includes(enMessages.serviceJobsModule.header.title));
    assert.ok(enPageHtml.includes(enMessages.serviceJobsModule.statuses.inProgress));
    assert.ok(enPageHtml.includes(enMessages.serviceJobsModule.list.viewDetailsMobileButton));
    assert.ok(enPageHtml.includes('01711-234567'));
    assert.ok(enPageHtml.includes('href="tel:+8801711234567"'));

    // 2. Loading, empty & no-matches states
    const loadingBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceJobsListSection, {
        jobs: [],
        totalJobsCount: 0,
        customerMap,
        applianceMap,
        technicianMap,
        isLoading: true,
        onSelectJob: noop,
        onClearFilters: noop,
        onNewJobClick: noop,
      })
    );
    assert.ok(loadingBnHtml.includes(bnMessages.serviceJobsModule.list.loadingAria));

    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(ServiceJobsListSection, {
        jobs: [],
        totalJobsCount: 0,
        customerMap,
        applianceMap,
        technicianMap,
        onSelectJob: noop,
        onClearFilters: noop,
        onNewJobClick: noop,
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.serviceJobsModule.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(ServiceJobsListSection, {
        jobs: [],
        totalJobsCount: 6,
        customerMap,
        applianceMap,
        technicianMap,
        onSelectJob: noop,
        onClearFilters: noop,
        onNewJobClick: noop,
      })
    );
    assert.ok(noMatchEnHtml.includes(enMessages.serviceJobsModule.list.noMatchesTitle));

    // 3. JobDetailsDrawer (in-progress + terminal states)
    const activeJob = MOCK_SERVICE_JOBS_DATA[0];
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(JobDetailsDrawer, {
        job: activeJob,
        customer: customerMap.get(activeJob.customerId) ?? null,
        appliance: applianceMap.get(activeJob.applianceId) ?? null,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        onClose: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onCreateFollowUpJob: noop,
      })
    );
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.markCompletedAction));
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.putOnHoldAction));
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.cancelJobAction));
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.billSummaryTitle));
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.primaryBadge));
    assert.ok(bnDrawerHtml.includes(bnMessages.serviceJobsModule.drawer.supportingBadge));

    const completedJob =
      MOCK_SERVICE_JOBS_DATA.find((j) => j.status === 'Completed') ?? {
        ...activeJob,
        status: 'Completed',
      };
    const enTerminalDrawerHtml = renderWithLocale(
      'en',
      React.createElement(JobDetailsDrawer, {
        job: completedJob,
        customer: customerMap.get(completedJob.customerId) ?? null,
        appliance: applianceMap.get(completedJob.applianceId) ?? null,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        onClose: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onCreateFollowUpJob: noop,
      })
    );
    assert.ok(
      enTerminalDrawerHtml.includes(
        enMessages.serviceJobsModule.drawer.createFollowUpButton
      )
    );

    // 4. CreateServiceJobModal in bn & en (including follow-up mode)
    const bnModalHtml = renderWithLocale(
      'bn',
      React.createElement(CreateServiceJobModal, {
        open: true,
        onClose: noop,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        onQuickAddCustomer: () => MOCK_CUSTOMERS_DATA[0],
        onQuickAddAppliance: () => MOCK_APPLIANCES_DATA[0],
        onCreateJob: noop,
      })
    );
    assert.ok(bnModalHtml.includes(bnMessages.serviceJobsModule.createModal.title));
    assert.ok(
      bnModalHtml.includes(
        bnMessages.serviceJobsModule.createModal.quickAddCustomerButton
      )
    );
    assert.ok(
      bnModalHtml.includes(bnMessages.serviceJobsModule.createModal.issueLabel)
    );
    assert.ok(
      bnModalHtml.includes(
        bnMessages.serviceJobsModule.createModal.estimatedChargeLabel
      )
    );
    assert.ok(
      bnModalHtml.includes(bnMessages.serviceJobsModule.createModal.submitButton)
    );

    const enFollowUpModalHtml = renderWithLocale(
      'en',
      React.createElement(CreateServiceJobModal, {
        open: true,
        onClose: noop,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_DASHBOARD_DATA.technicians,
        prefill: {
          customerId: MOCK_CUSTOMERS_DATA[0].id,
          applianceId: MOCK_APPLIANCES_DATA[0].id,
          followUpOfJobId: activeJob.id,
          followUpOfJobNumber: activeJob.jobNumber,
        },
        onQuickAddCustomer: () => MOCK_CUSTOMERS_DATA[0],
        onQuickAddAppliance: () => MOCK_APPLIANCES_DATA[0],
        onCreateJob: noop,
      })
    );
    assert.ok(enFollowUpModalHtml.includes(`Create Follow-up Job (${activeJob.jobNumber})`));
    assert.ok(
      enFollowUpModalHtml.includes(
        enMessages.serviceJobsModule.createModal.submitButton
      )
    );
  } finally {
    await vite.close();
  }
});
