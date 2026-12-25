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

test('Appliances module renders Bengali (default) and English lists, mobile cards, details drawer, add/edit modal, and empty states', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { AppliancesPage } = await vite.ssrLoadModule(
      '/src/features/appliances/AppliancesPage.tsx'
    );
    const { ApplianceListSection } = await vite.ssrLoadModule(
      '/src/features/appliances/components/ApplianceListSection.tsx'
    );
    const { ApplianceDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/appliances/components/ApplianceDetailsDrawer.tsx'
    );
    const { ApplianceFormModal } = await vite.ssrLoadModule(
      '/src/features/appliances/components/ApplianceFormModal.tsx'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );

    const customerMap = new Map(MOCK_CUSTOMERS_DATA.map((c) => [c.id, c]));

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. AppliancesPage in Bengali (default) & English
    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(AppliancesPage, { onNavigateToCustomer: () => {} })
    );
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.header.title));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.header.demoBadge));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.header.addButton));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.summary.totalAppliances));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.summary.underWarranty));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.summary.outOfWarranty));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.summary.requiringAttention));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.filters.typeLabel));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.list.columns.serialNumber));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.list.viewDetailsButton));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.types.ac));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.types.refrigerator));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.types.washingMachine));
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.types.waterPurifier));
    assert.ok(bnPageHtml.includes('href="tel:+8801711234567"'));
    assert.ok(bnPageHtml.includes('০১৭১১-২৩৪৫৬৭'));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(AppliancesPage, { onNavigateToCustomer: () => {} })
    );
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.header.title));
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.header.demoBadge));
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.header.addButton));
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.summary.totalAppliances));
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.list.viewDetailsButton));
    assert.ok(enPageHtml.includes(enMessages.appliancesModule.types.waterPurifier));
    assert.ok(enPageHtml.includes('01711-234567'));
    assert.ok(enPageHtml.includes('href="tel:+8801711234567"'));

    // 2. Loading, empty registry & no-matches states
    const loadingBnHtml = renderWithLocale(
      'bn',
      React.createElement(ApplianceListSection, {
        appliances: [],
        totalAppliancesCount: 0,
        customerMap,
        isLoading: true,
        onSelectAppliance: () => {},
        onClearFilters: () => {},
        onAddApplianceClick: () => {},
      })
    );
    assert.ok(loadingBnHtml.includes(bnMessages.appliancesModule.list.loadingAria));

    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(ApplianceListSection, {
        appliances: [],
        totalAppliancesCount: 0,
        customerMap,
        onSelectAppliance: () => {},
        onClearFilters: () => {},
        onAddApplianceClick: () => {},
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.appliancesModule.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(ApplianceListSection, {
        appliances: [],
        totalAppliancesCount: 5,
        customerMap,
        onSelectAppliance: () => {},
        onClearFilters: () => {},
        onAddApplianceClick: () => {},
      })
    );
    assert.ok(noMatchEnHtml.includes(enMessages.appliancesModule.list.noMatchesTitle));

    // 3. ApplianceDetailsDrawer in bn & en + empty history/unresolved customer
    const firstAppliance = MOCK_APPLIANCES_DATA[0];
    const firstCustomer = customerMap.get(firstAppliance.customerId) ?? null;
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(ApplianceDetailsDrawer, {
        appliance: firstAppliance,
        customer: firstCustomer,
        onClose: () => {},
        onEditAppliance: () => {},
        onNavigateToCustomer: () => {},
      })
    );
    assert.ok(bnDrawerHtml.includes(bnMessages.appliancesModule.drawer.requiresAttention));
    assert.ok(bnDrawerHtml.includes(bnMessages.appliancesModule.warranty.underWarranty));
    assert.ok(bnDrawerHtml.includes(bnMessages.appliancesModule.drawer.openInCustomers));
    assert.ok(bnDrawerHtml.includes(bnMessages.customers.areas.dhanmondi));
    assert.ok(bnDrawerHtml.includes(bnMessages.appliancesModule.serviceTypes.repair));
    assert.ok(bnDrawerHtml.includes('৳ '));
    assert.ok(bnDrawerHtml.includes('href="tel:+8801711234567"'));

    const emptyDrawerEnHtml = renderWithLocale(
      'en',
      React.createElement(ApplianceDetailsDrawer, {
        appliance: {
          ...firstAppliance,
          customerId: 'missing-cust',
          serviceHistory: [],
        },
        customer: null,
        onClose: () => {},
        onEditAppliance: () => {},
        onNavigateToCustomer: () => {},
      })
    );
    assert.ok(emptyDrawerEnHtml.includes(enMessages.appliancesModule.drawer.noServiceHistory));
    assert.ok(emptyDrawerEnHtml.includes('missing-cust'));

    // 4. ApplianceFormModal (Add + Edit) in bn & en
    const bnAddModalHtml = renderWithLocale(
      'bn',
      React.createElement(ApplianceFormModal, {
        open: true,
        onClose: () => {},
        customers: MOCK_CUSTOMERS_DATA,
        editingAppliance: null,
        onSubmitAppliance: () => {},
      })
    );
    assert.ok(bnAddModalHtml.includes(bnMessages.appliancesModule.formModal.addTitle));
    assert.ok(bnAddModalHtml.includes(bnMessages.appliancesModule.formModal.customerLabel));
    assert.ok(bnAddModalHtml.includes(bnMessages.appliancesModule.formModal.serialLabel));
    assert.ok(bnAddModalHtml.includes(bnMessages.appliancesModule.formModal.installDateLabel));
    assert.ok(bnAddModalHtml.includes(bnMessages.appliancesModule.formModal.submitButton));

    const enEditModalHtml = renderWithLocale(
      'en',
      React.createElement(ApplianceFormModal, {
        open: true,
        onClose: () => {},
        customers: MOCK_CUSTOMERS_DATA,
        editingAppliance: firstAppliance,
        onSubmitAppliance: () => {},
      })
    );
    assert.ok(enEditModalHtml.includes('Edit Appliance (APP-101)'));
    assert.ok(enEditModalHtml.includes(enMessages.appliancesModule.formModal.saveButton));
  } finally {
    await vite.close();
  }
});
