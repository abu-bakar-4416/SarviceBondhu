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

test('Customers module renders Bengali (default) and English lists, mobile cards, details drawer, add modal, and empty states', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { CustomersPage } = await vite.ssrLoadModule(
      '/src/features/customers/CustomersPage.tsx'
    );
    const { CustomerListSection } = await vite.ssrLoadModule(
      '/src/features/customers/components/CustomerListSection.tsx'
    );
    const { CustomerDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/customers/components/CustomerDetailsDrawer.tsx'
    );
    const { AddCustomerModal } = await vite.ssrLoadModule(
      '/src/features/customers/components/AddCustomerModal.tsx'
    );
    const { MOCK_CUSTOMERS_DATA, DHAKA_AREAS } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. CustomersPage in Bengali (default) & English
    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(CustomersPage, { onNewJobClick: () => {} })
    );
    assert.ok(bnPageHtml.includes(bnMessages.customers.header.title));
    assert.ok(bnPageHtml.includes(bnMessages.customers.header.addCustomerButton));
    assert.ok(bnPageHtml.includes(bnMessages.customers.summary.totalCustomers));
    assert.ok(bnPageHtml.includes(bnMessages.customers.summary.customersWithDue));
    assert.ok(bnPageHtml.includes(bnMessages.customers.filters.areaLabel));
    assert.ok(bnPageHtml.includes(bnMessages.customers.list.columns.customerName));
    assert.ok(bnPageHtml.includes(bnMessages.customers.list.viewDetailsMobileButton));
    assert.ok(bnPageHtml.includes(bnMessages.customers.areas.dhanmondi));
    assert.ok(bnPageHtml.includes('৳ '));
    assert.ok(bnPageHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnPageHtml.includes('০১৭১১-২৩৪৫৬৭'));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(CustomersPage, { onNewJobClick: () => {} })
    );
    assert.ok(enPageHtml.includes(enMessages.customers.header.title));
    assert.ok(enPageHtml.includes(enMessages.customers.header.addCustomerButton));
    assert.ok(enPageHtml.includes(enMessages.customers.summary.totalCustomers));
    assert.ok(enPageHtml.includes(enMessages.customers.list.viewDetailsMobileButton));
    assert.ok(enPageHtml.includes('01711-234567'));
    assert.ok(enPageHtml.includes('href="tel:+8801711234567"'));

    // 2. Empty directory & no-matches states
    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(CustomerListSection, {
        customers: [],
        totalCustomersCount: 0,
        onSelectCustomer: () => {},
        onClearFilters: () => {},
        onAddCustomerClick: () => {},
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.customers.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(CustomerListSection, {
        customers: [],
        totalCustomersCount: 4,
        onSelectCustomer: () => {},
        onClearFilters: () => {},
        onAddCustomerClick: () => {},
      })
    );
    assert.ok(noMatchEnHtml.includes(enMessages.customers.list.noMatchesTitle));

    // 3. CustomerDetailsDrawer (active & archived) in bn and en
    const activeCust = MOCK_CUSTOMERS_DATA[0];
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(CustomerDetailsDrawer, {
        customer: activeCust,
        onClose: () => {},
        onNewJobClick: () => {},
        onToggleCustomerStatus: () => {},
      })
    );
    assert.ok(bnDrawerHtml.includes(bnMessages.customers.warranty.inWarranty));
    assert.ok(bnDrawerHtml.includes(bnMessages.customers.drawer.archiveButton));
    assert.ok(bnDrawerHtml.includes(bnMessages.customers.drawer.serialLabel));

    const archivedCust = {
      ...activeCust,
      status: 'Archived',
      appliances: [],
      recentHistory: [],
    };
    const archivedEnHtml = renderWithLocale(
      'en',
      React.createElement(CustomerDetailsDrawer, {
        customer: archivedCust,
        onClose: () => {},
        onNewJobClick: () => {},
        onToggleCustomerStatus: () => {},
      })
    );
    assert.ok(archivedEnHtml.includes(enMessages.customers.drawer.archivedBannerTitle));
    assert.ok(archivedEnHtml.includes(enMessages.customers.drawer.reactivateButton));
    assert.ok(archivedEnHtml.includes(enMessages.customers.drawer.noAppliances));
    assert.ok(archivedEnHtml.includes(enMessages.customers.drawer.noServiceHistory));

    // 4. AddCustomerModal in bn and en
    const bnModalHtml = renderWithLocale(
      'bn',
      React.createElement(AddCustomerModal, {
        open: true,
        onClose: () => {},
        areas: DHAKA_AREAS,
        existingCustomers: MOCK_CUSTOMERS_DATA,
        onAddCustomer: () => {},
        onViewExistingCustomer: () => {},
      })
    );
    assert.ok(bnModalHtml.includes(bnMessages.customers.addModal.title));
    assert.ok(bnModalHtml.includes(bnMessages.customers.addModal.nameLabel));
    assert.ok(bnModalHtml.includes(bnMessages.customers.addModal.phoneLabel));
    assert.ok(bnModalHtml.includes(bnMessages.customers.addModal.areaLabel));
    assert.ok(bnModalHtml.includes(bnMessages.customers.addModal.submitButton));

    const enModalHtml = renderWithLocale(
      'en',
      React.createElement(AddCustomerModal, {
        open: true,
        onClose: () => {},
        areas: DHAKA_AREAS,
        existingCustomers: MOCK_CUSTOMERS_DATA,
        onAddCustomer: () => {},
        onViewExistingCustomer: () => {},
      })
    );
    assert.ok(enModalHtml.includes(enMessages.customers.addModal.title));
    assert.ok(enModalHtml.includes(enMessages.customers.addModal.nameLabel));
    assert.ok(enModalHtml.includes(enMessages.customers.addModal.submitButton));
  } finally {
    await vite.close();
  }
});
