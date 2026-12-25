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

test('Technicians module renders Bengali (default) and English lists, cards, details drawer, add/edit modal, and empty states', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { TechniciansPage } = await vite.ssrLoadModule(
      '/src/features/technicians/TechniciansPage.tsx'
    );
    const { TechnicianListSection } = await vite.ssrLoadModule(
      '/src/features/technicians/components/TechnicianListSection.tsx'
    );
    const { TechnicianDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/technicians/components/TechnicianDetailsDrawer.tsx'
    );
    const { TechnicianFormModal } = await vite.ssrLoadModule(
      '/src/features/technicians/components/TechnicianFormModal.tsx'
    );
    const { MOCK_TECHNICIANS_DATA } = await vite.ssrLoadModule(
      '/src/features/technicians/data/mockTechniciansData.ts'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );

    const customerMap = new Map(MOCK_CUSTOMERS_DATA.map((c) => [c.id, c]));
    const noop = () => {};

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. TechniciansPage in Bengali (default) & English
    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(TechniciansPage, {
        technicians: MOCK_TECHNICIANS_DATA,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        onNavigateToJob: noop,
      })
    );
    assert.ok(bnPageHtml.includes(bnMessages.techniciansModule.header.title));
    assert.ok(bnPageHtml.includes(bnMessages.techniciansModule.header.addButton));
    assert.ok(
      bnPageHtml.includes(bnMessages.techniciansModule.summary.totalTechnicians)
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.techniciansModule.summary.availableTechnicians
      )
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.techniciansModule.summary.inFieldTechnicians
      )
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.techniciansModule.summary.activeAssignedJobs
      )
    );
    assert.ok(bnPageHtml.includes(bnMessages.techniciansModule.availability.inField));
    assert.ok(
      bnPageHtml.includes(bnMessages.techniciansModule.availability.available)
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.techniciansModule.paymentPermission.allowed)
    );
    assert.ok(
      bnPageHtml.includes(
        bnMessages.techniciansModule.paymentPermission.restricted
      )
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.techniciansModule.list.viewDetailsMobileButton)
    );
    assert.ok(bnPageHtml.includes(bnMessages.appliancesModule.types.ac));
    assert.ok(bnPageHtml.includes('href="tel:+8801712101010"'));
    assert.ok(bnPageHtml.includes('০১৭১২-১০১০১০'));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(TechniciansPage, {
        technicians: MOCK_TECHNICIANS_DATA,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        onNavigateToJob: noop,
      })
    );
    assert.ok(enPageHtml.includes(enMessages.techniciansModule.header.title));
    assert.ok(enPageHtml.includes(enMessages.techniciansModule.availability.inField));
    assert.ok(
      enPageHtml.includes(enMessages.techniciansModule.paymentPermission.allowed)
    );
    assert.ok(
      enPageHtml.includes(enMessages.techniciansModule.list.viewDetailsMobileButton)
    );
    assert.ok(enPageHtml.includes('01712-101010'));
    assert.ok(enPageHtml.includes('href="tel:+8801712101010"'));

    // 2. Loading, empty & no-matches states
    const loadingBnHtml = renderWithLocale(
      'bn',
      React.createElement(TechnicianListSection, {
        technicians: [],
        totalTechniciansCount: 0,
        serviceJobs: [],
        isLoading: true,
        onSelectTechnician: noop,
        onClearFilters: noop,
        onAddTechnicianClick: noop,
      })
    );
    assert.ok(loadingBnHtml.includes(bnMessages.techniciansModule.list.loadingAria));

    const emptyBnHtml = renderWithLocale(
      'bn',
      React.createElement(TechnicianListSection, {
        technicians: [],
        totalTechniciansCount: 0,
        serviceJobs: [],
        onSelectTechnician: noop,
        onClearFilters: noop,
        onAddTechnicianClick: noop,
      })
    );
    assert.ok(emptyBnHtml.includes(bnMessages.techniciansModule.list.emptyTitle));

    const noMatchEnHtml = renderWithLocale(
      'en',
      React.createElement(TechnicianListSection, {
        technicians: [],
        totalTechniciansCount: 4,
        serviceJobs: [],
        onSelectTechnician: noop,
        onClearFilters: noop,
        onAddTechnicianClick: noop,
      })
    );
    assert.ok(noMatchEnHtml.includes(enMessages.techniciansModule.list.noMatchesTitle));

    // 3. TechnicianDetailsDrawer (active & suspended empty assignments)
    const primaryTech = MOCK_TECHNICIANS_DATA[0];
    const bnDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(TechnicianDetailsDrawer, {
        technician: primaryTech,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customerMap,
        onClose: noop,
        onEditTechnician: noop,
        onToggleAccountStatus: noop,
        onTogglePaymentPermission: noop,
        onNavigateToJob: noop,
      })
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.techniciansModule.drawer.paymentPermissionTitle)
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.techniciansModule.drawer.primaryRoleLabel)
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.techniciansModule.drawer.supportingRoleLabel)
    );
    assert.ok(
      bnDrawerHtml.includes(bnMessages.techniciansModule.drawer.completedJobsLabel)
    );
    assert.ok(bnDrawerHtml.includes(bnMessages.customers.areas.dhanmondi));
    assert.ok(bnDrawerHtml.includes('href="tel:+8801712101010"'));

    const suspendedEnHtml = renderWithLocale(
      'en',
      React.createElement(TechnicianDetailsDrawer, {
        technician: { ...primaryTech, accountStatus: 'Suspended' },
        serviceJobs: [],
        customerMap,
        onClose: noop,
        onEditTechnician: noop,
        onToggleAccountStatus: noop,
        onTogglePaymentPermission: noop,
        onNavigateToJob: noop,
      })
    );
    assert.ok(
      suspendedEnHtml.includes(enMessages.techniciansModule.drawer.suspendedTitle)
    );
    assert.ok(
      suspendedEnHtml.includes(enMessages.techniciansModule.drawer.noActiveJobs)
    );
    assert.ok(
      suspendedEnHtml.includes(enMessages.techniciansModule.drawer.noCompletedJobs)
    );

    // 4. TechnicianFormModal (Add & Edit) in bn & en
    const bnAddModalHtml = renderWithLocale(
      'bn',
      React.createElement(TechnicianFormModal, {
        open: true,
        onClose: noop,
        existingTechnicians: MOCK_TECHNICIANS_DATA,
        editingTechnician: null,
        onSubmitTechnician: noop,
      })
    );
    assert.ok(bnAddModalHtml.includes(bnMessages.techniciansModule.formModal.addTitle));
    assert.ok(
      bnAddModalHtml.includes(bnMessages.techniciansModule.formModal.nameLabel)
    );
    assert.ok(
      bnAddModalHtml.includes(
        bnMessages.techniciansModule.formModal.specializationsLabel
      )
    );
    assert.ok(
      bnAddModalHtml.includes(
        bnMessages.techniciansModule.formModal.paymentCheckboxTitle
      )
    );
    assert.ok(
      bnAddModalHtml.includes(bnMessages.techniciansModule.formModal.addButton)
    );

    const enEditModalHtml = renderWithLocale(
      'en',
      React.createElement(TechnicianFormModal, {
        open: true,
        onClose: noop,
        existingTechnicians: MOCK_TECHNICIANS_DATA,
        editingTechnician: primaryTech,
        onSubmitTechnician: noop,
      })
    );
    assert.ok(enEditModalHtml.includes(`Edit Technician (${primaryTech.technicianCode})`));
    assert.ok(
      enEditModalHtml.includes(enMessages.techniciansModule.formModal.saveButton)
    );
  } finally {
    await vite.close();
  }
});
