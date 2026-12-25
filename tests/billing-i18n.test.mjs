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

test('Billing & Payments module renders Bengali (default) and English views, methods, Voided/Valid statuses, drawer, record modal, and preserves financial rules', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { BillingPage } = await vite.ssrLoadModule(
      '/src/features/billing/BillingPage.tsx'
    );
    const { PaymentsListSection } = await vite.ssrLoadModule(
      '/src/features/billing/components/PaymentsListSection.tsx'
    );
    const { PaymentDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/billing/components/PaymentDetailsDrawer.tsx'
    );
    const { RecordPaymentModal } = await vite.ssrLoadModule(
      '/src/features/billing/components/RecordPaymentModal.tsx'
    );
    const {
      computeBillingSummary,
      getAllowedMethodsForCollector,
      getEligibleCollectors,
      isJobEligibleForPayment,
    } = await vite.ssrLoadModule('/src/features/billing/utils/billingHelpers.ts');
    const { MOCK_PAYMENTS_DATA } = await vite.ssrLoadModule(
      '/src/features/billing/data/mockPaymentsData.ts'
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

    const jobMap = new Map(MOCK_SERVICE_JOBS_DATA.map((j) => [j.id, j]));
    const customerMap = new Map(MOCK_CUSTOMERS_DATA.map((c) => [c.id, c]));
    const noop = () => {};

    // Verify core financial calculations & permission helpers remain unchanged
    const summary = computeBillingSummary(MOCK_SERVICE_JOBS_DATA, MOCK_PAYMENTS_DATA);
    assert.ok(summary.totalBilled > 0);
    assert.equal(summary.totalCollected, 11300);
    assert.ok(summary.outstandingDue > 0);
    const collectors = getEligibleCollectors(MOCK_TECHNICIANS_DATA);
    assert.ok(collectors.some((c) => c.id === 'tech-1'));
    assert.ok(!collectors.some((c) => c.id === 'tech-3'));
    assert.deepEqual(
      getAllowedMethodsForCollector('tech-1', MOCK_TECHNICIANS_DATA),
      ['Cash', 'bKash', 'Nagad']
    );
    const noChargeJob = MOCK_SERVICE_JOBS_DATA.find((j) => j.paymentStatus === 'No Charge');
    if (noChargeJob) {
      assert.equal(isJobEligibleForPayment(noChargeJob), false);
    }

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. BillingPage in Bengali (default) & English
    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(BillingPage, {
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        payments: MOCK_PAYMENTS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_TECHNICIANS_DATA,
        demoNotice:
          'Demo payment PAY-1005 (৳ 1,500) recorded for #JOB-1048 · Remaining due: ৳ 1,700.',
        onDismissNotice: noop,
        onRecordPayment: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.header.title));
    assert.ok(
      bnPageHtml.includes(bnMessages.billingModule.header.recordPaymentButton)
    );
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.summary.totalBilled));
    assert.ok(
      bnPageHtml.includes(bnMessages.billingModule.summary.totalCollected)
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.billingModule.summary.outstandingDue)
    );
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.methods.cash));
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.methods.bkash));
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.methods.nagad));
    assert.ok(bnPageHtml.includes(bnMessages.billingModule.methods.rocket));
    assert.ok(
      bnPageHtml.includes(bnMessages.billingModule.methods.bankTransfer)
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.billingModule.list.viewDetailsMobileButton)
    );
    assert.ok(bnPageHtml.includes('PAY-1005'));
    assert.ok(bnPageHtml.includes('#JOB-1048'));
    assert.ok(bnPageHtml.includes('৳ '));
    assert.ok(bnPageHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnPageHtml.includes('০১৭১১-২৩৪৫৬৭'));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(BillingPage, {
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        payments: MOCK_PAYMENTS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: MOCK_TECHNICIANS_DATA,
        onRecordPayment: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(enPageHtml.includes(enMessages.billingModule.header.title));
    assert.ok(enPageHtml.includes(enMessages.billingModule.summary.totalBilled));
    assert.ok(
      enPageHtml.includes(enMessages.billingModule.summary.totalCollected)
    );
    assert.ok(enPageHtml.includes(enMessages.billingModule.methods.bankTransfer));
    assert.ok(enPageHtml.includes('01711-234567'));
    assert.ok(enPageHtml.includes('href="tel:+8801711234567"'));

    // 2. Loading, empty, no-matches & Voided payment badge
    const loadingBnHtml = renderWithLocale(
      'bn',
      React.createElement(PaymentsListSection, {
        payments: [],
        totalPaymentsCount: 0,
        jobMap,
        customerMap,
        isLoading: true,
        onSelectPayment: noop,
        onClearFilters: noop,
        onRecordPaymentClick: noop,
      })
    );
    assert.ok(loadingBnHtml.includes(bnMessages.billingModule.list.loadingAria));

    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(PaymentsListSection, {
        payments: [],
        totalPaymentsCount: 0,
        jobMap,
        customerMap,
        onSelectPayment: noop,
        onClearFilters: noop,
        onRecordPaymentClick: noop,
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.billingModule.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(PaymentsListSection, {
        payments: [],
        totalPaymentsCount: 4,
        jobMap,
        customerMap,
        onSelectPayment: noop,
        onClearFilters: noop,
        onRecordPaymentClick: noop,
      })
    );
    assert.ok(noMatchEnHtml.includes(enMessages.billingModule.list.noMatchesTitle));

    const voidedBnHtml = renderWithLocale(
      'bn',
      React.createElement(PaymentsListSection, {
        payments: [{ ...MOCK_PAYMENTS_DATA[0], status: 'Voided' }],
        totalPaymentsCount: 1,
        jobMap,
        customerMap,
        onSelectPayment: noop,
        onClearFilters: noop,
        onRecordPaymentClick: noop,
      })
    );
    assert.ok(
      voidedBnHtml.includes(bnMessages.billingModule.recordStatus.voided)
    );

    // 3. PaymentDetailsDrawer in bn & en
    const firstPayment = MOCK_PAYMENTS_DATA[0];
    const firstJob = jobMap.get(firstPayment.jobId) ?? null;
    const firstCust = firstJob ? (customerMap.get(firstJob.customerId) ?? null) : null;
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(PaymentDetailsDrawer, {
        payment: firstPayment,
        job: firstJob,
        customer: firstCust,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.billingModule.recordStatus.valid)
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.billingModule.drawer.readOnlyNotice)
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.billingModule.drawer.amountReceivedLabel)
    );
    assert.ok(bnDrawerHtml.includes(firstPayment.transactionId));
    assert.ok(bnDrawerHtml.includes('৳ '));

    const enDrawerHtml = renderWithLocale(
      'en',
      React.createElement(PaymentDetailsDrawer, {
        payment: firstPayment,
        job: firstJob,
        customer: firstCust,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(enDrawerHtml.includes(enMessages.billingModule.recordStatus.valid));
    assert.ok(
      enDrawerHtml.includes(enMessages.billingModule.drawer.amountReceivedLabel)
    );

    // 4. RecordPaymentModal in bn & en (including restricted assigned tech banner for job-1048)
    const bnModalHtml = renderWithLocale(
      'bn',
      React.createElement(RecordPaymentModal, {
        open: true,
        onClose: noop,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customerMap,
        technicians: MOCK_TECHNICIANS_DATA,
        initialJobId: 'job-1048',
        onConfirmPayment: noop,
      })
    );
    assert.ok(bnModalHtml.includes(bnMessages.billingModule.recordModal.title));
    assert.ok(
      bnModalHtml.includes(
        bnMessages.billingModule.recordModal.paymentAmountLabel
      )
    );
    assert.ok(
      bnModalHtml.includes(
        bnMessages.billingModule.recordModal.paymentMethodLabel
      )
    );
    assert.ok(
      bnModalHtml.includes(bnMessages.billingModule.recordModal.payFullButton)
    );
    assert.ok(bnModalHtml.includes('Nayeem Ahmed'));
    assert.ok(
      bnModalHtml.includes(bnMessages.billingModule.recordModal.confirmButton)
    );

    const enModalHtml = renderWithLocale(
      'en',
      React.createElement(RecordPaymentModal, {
        open: true,
        onClose: noop,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customerMap,
        technicians: MOCK_TECHNICIANS_DATA,
        initialJobId: 'job-1048',
        onConfirmPayment: noop,
      })
    );
    assert.ok(enModalHtml.includes(enMessages.billingModule.recordModal.title));
    assert.ok(
      enModalHtml.includes(
        enMessages.billingModule.recordModal.collectorHelper
      )
    );
    assert.ok(enModalHtml.includes('Nayeem Ahmed'));
    assert.ok(
      enModalHtml.includes(enMessages.billingModule.recordModal.confirmButton)
    );
  } finally {
    await vite.close();
  }
});
