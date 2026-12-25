import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';

test('Dashboard renders localized Bengali (default) and English UI with BDT, dates, phones, and empty states', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { DashboardPage } = await vite.ssrLoadModule('/src/features/dashboard/DashboardPage.tsx');
    const { OutstandingPaymentsCard } = await vite.ssrLoadModule(
      '/src/features/dashboard/components/OutstandingPaymentsCard.tsx'
    );
    const { TechnicianOverviewCard } = await vite.ssrLoadModule(
      '/src/features/dashboard/components/TechnicianOverviewCard.tsx'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_PAYMENTS_DATA } = await vite.ssrLoadModule(
      '/src/features/billing/data/mockPaymentsData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
    );

    const renderDash = (locale) =>
      renderToStaticMarkup(
        React.createElement(
          I18nProvider,
          { initialLocale: locale },
          React.createElement(DashboardPage, {
            onNewJobClick: () => {},
            onNavigate: () => {},
            serviceJobs: MOCK_SERVICE_JOBS_DATA,
            payments: MOCK_PAYMENTS_DATA,
            customers: MOCK_CUSTOMERS_DATA,
            appliances: MOCK_APPLIANCES_DATA,
          })
        )
      );

    const decodeEntities = (html) =>
      html.replaceAll('&amp;', '&').replaceAll('&#x27;', "'");

    // Bengali default rendering
    const bnHtml = decodeEntities(renderDash('bn'));
    assert.ok(bnHtml.includes('স্বাগতম, Dhaka Cooling'));
    assert.ok(bnHtml.includes(bnMessages.dashboard.kpis.todaysJobs.label));
    assert.ok(bnHtml.includes(bnMessages.dashboard.kpis.totalCollected.label));
    assert.ok(bnHtml.includes(bnMessages.dashboard.kpis.totalDue.label));
    assert.ok(bnHtml.includes(bnMessages.dashboard.statusOverview.title));
    assert.ok(bnHtml.includes(bnMessages.dashboard.recentJobs.title));
    assert.ok(bnHtml.includes(bnMessages.dashboard.outstandingPayments.title));
    assert.ok(bnHtml.includes(bnMessages.dashboard.technicians.title));
    assert.ok(bnHtml.includes(bnMessages.dashboard.technicians.availability.inField));
    assert.ok(bnHtml.includes(bnMessages.dashboard.technicians.availability.available));
    assert.ok(bnHtml.includes(bnMessages.dashboard.recentJobs.urgent));
    assert.ok(bnHtml.includes(bnMessages.dashboard.recentJobs.unassigned));
    assert.ok(bnHtml.includes('৳ '));
    // Verify Bengali phone display preserves ASCII tel: dialer URI
    assert.ok(bnHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnHtml.includes('০১৭১১-২৩৪৫৬৭'));

    // English rendering
    const enHtml = decodeEntities(renderDash('en'));
    assert.ok(enHtml.includes('Welcome back, Dhaka Cooling'));
    assert.ok(enHtml.includes(enMessages.dashboard.kpis.todaysJobs.label));
    assert.ok(enHtml.includes(enMessages.dashboard.kpis.totalCollected.label));
    assert.ok(enHtml.includes(enMessages.dashboard.statusOverview.title));
    assert.ok(enHtml.includes(enMessages.dashboard.recentJobs.title));
    assert.ok(enHtml.includes(enMessages.dashboard.outstandingPayments.title));
    assert.ok(enHtml.includes(enMessages.dashboard.technicians.title));
    assert.ok(enHtml.includes('01711-234567'));

    // Empty state rendering in bn and en
    const emptyOutstandingBn = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'bn' },
        React.createElement(OutstandingPaymentsCard, {
          payments: [],
          onViewBilling: () => {},
        })
      )
    );
    assert.ok(emptyOutstandingBn.includes(bnMessages.dashboard.outstandingPayments.emptyTitle));

    const emptyTechEn = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        { initialLocale: 'en' },
        React.createElement(TechnicianOverviewCard, {
          technicians: [],
          onViewTechnicians: () => {},
        })
      )
    );
    assert.ok(emptyTechEn.includes(enMessages.dashboard.technicians.emptyTitle));
  } finally {
    await vite.close();
  }
});
