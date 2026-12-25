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

function makeQueryBuilder(response) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    then: (onFulfilled, onRejected) =>
      Promise.resolve(response).then(onFulfilled, onRejected),
  };
  return builder;
}

test('Appliances repository handles live fetch, create, update, error mapping, customer sync, and live UI rendering', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const {
      AppliancesApiError,
      createShopAppliance,
      deriveApplianceDisplayCode,
      fetchShopAppliances,
      mapDbApplianceTypeToUi,
      mapSupabaseApplianceError,
      mapUiApplianceTypeToDb,
      resolveAppliancesErrorMessage,
      updateShopAppliance,
    } = await vite.ssrLoadModule('/src/features/appliances/services/appliancesApi.ts');
    const { AppliancesPage } = await vite.ssrLoadModule(
      '/src/features/appliances/AppliancesPage.tsx'
    );
    const { ApplianceFormModal } = await vite.ssrLoadModule(
      '/src/features/appliances/components/ApplianceFormModal.tsx'
    );
    const { ApplianceDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/appliances/components/ApplianceDetailsDrawer.tsx'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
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

    // 1. Display code, DB/UI type mapping, and error mapping
    assert.equal(
      deriveApplianceDisplayCode('01940000-0000-7000-8000-000000ab9012'),
      'APP-AB9012'
    );
    assert.equal(mapUiApplianceTypeToDb('Water Purifier'), 'RO Purifier');
    assert.equal(mapDbApplianceTypeToUi('RO Purifier'), 'Water Purifier');
    assert.equal(mapDbApplianceTypeToUi('Water Filter'), 'Water Purifier');

    assert.equal(
      mapSupabaseApplianceError({ code: '42501', message: 'Forbidden' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseApplianceError({
        code: '42501',
        message: 'Cannot transfer an appliance with existing service job history to another customer.',
      }).code,
      'TRANSFER_WITH_JOBS_BLOCKED'
    );
    assert.equal(
      mapSupabaseApplianceError({
        code: '23514',
        message: 'Cannot register an appliance for an archived customer.',
      }).code,
      'ARCHIVED_CUSTOMER'
    );
    assert.equal(
      mapSupabaseApplianceError({
        code: '22023',
        message: 'Warranty expiry date cannot be earlier than installation date.',
      }).code,
      'INVALID_WARRANTY_DATES'
    );

    assert.equal(
      resolveAppliancesErrorMessage(
        new AppliancesApiError('TRANSFER_WITH_JOBS_BLOCKED', 'blocked', '42501'),
        (k) => enMessages.appliancesModule.live.errors[k.split('.').pop()]
      ),
      enMessages.appliancesModule.live.errors.transferWithJobsBlocked
    );

    // 2. fetchShopAppliances joins job history, technician, bill, and customer address cleanly
    const mockCustomerMap = new Map([
      [
        'cust-1',
        {
          id: 'cust-1',
          customerCode: 'CUST-000001',
          name: 'Tariqul Islam',
          phone: '01711-223344',
          address: 'House 8, Road 4',
          area: 'Mirpur',
          status: 'Active',
          isNewThisMonth: true,
          totalJobs: 1,
          outstandingDue: 0,
          lastServiceDate: '2026-12-20',
          appliances: [],
          recentHistory: [],
        },
      ],
    ]);

    const mockClient = {
      from(table) {
        if (table === 'appliances') {
          return makeQueryBuilder({
            data: [
              {
                id: '01940000-0000-7000-8000-000000000777',
                organization_id: 'org-1',
                customer_id: 'cust-1',
                appliance_type: 'RO Purifier',
                brand: 'Heron',
                model: '7 Stage',
                serial_number: 'HR-99',
                installation_date: '2026-06-15',
                warranty_expiry_date: '2027-06-15',
                notes: 'Kitchen wall',
                created_at: '2026-06-15T06:00:00.000Z',
              },
              {
                id: '01940000-0000-7000-8000-000000000888',
                organization_id: 'org-1',
                customer_id: 'cust-missing',
                appliance_type: 'AC',
                brand: 'Gree',
                model: '1.5 Ton',
                serial_number: null,
                installation_date: null,
                warranty_expiry_date: null,
                notes: null,
                created_at: '2026-12-01T06:00:00.000Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'service_jobs') {
          return makeQueryBuilder({
            data: [
              {
                id: 'job-1',
                job_number: '#JOB-0005',
                appliance_id: '01940000-0000-7000-8000-000000000777',
                service_type: 'Maintenance',
                issue_description: 'Sediment filter change',
                status: 'Completed',
                scheduled_at: '2026-12-20T05:00:00.000Z',
                completed_at: '2026-12-20T09:00:00.000Z',
                created_at: '2026-12-19T05:00:00.000Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'v_job_financial_summary') {
          return makeQueryBuilder({
            data: [{ job_id: 'job-1', effective_final_bill: 1450 }],
            error: null,
          });
        }
        if (table === 'job_technicians') {
          return makeQueryBuilder({
            data: [{ job_id: 'job-1', member_id: 'mem-1', assignment_role: 'primary' }],
            error: null,
          });
        }
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [{ id: 'mem-1', display_name: 'Nayeem Ahmed' }],
            error: null,
          });
        }
        return makeQueryBuilder({ data: [], error: null });
      },
    };

    const fetched = await fetchShopAppliances('org-1', {
      client: mockClient,
      memberRole: 'owner',
      customerMap: mockCustomerMap,
    });
    assert.equal(fetched.length, 2);
    assert.equal(fetched[0].applianceCode, 'APP-000777');
    assert.equal(fetched[0].applianceType, 'Water Purifier');
    assert.equal(fetched[0].installationAddress, 'House 8, Road 4, Mirpur');
    assert.equal(fetched[0].lastServiceDate, '2026-12-20');
    assert.equal(fetched[0].serviceHistory[0].technicianName, 'Nayeem Ahmed');
    assert.equal(fetched[0].serviceHistory[0].amount, 1450);
    // Missing customer resolves gracefully without throwing
    assert.equal(fetched[1].installationAddress, '—');

    // 3. createShopAppliance & updateShopAppliance map Water Purifier -> RO Purifier
    const calls = [];
    const rpcClient = {
      async rpc(fn, args) {
        calls.push({ fn, args });
        return { data: '01940000-0000-7000-8000-000000000777', error: null };
      },
    };
    await createShopAppliance(
      'org-1',
      {
        customerId: 'cust-1',
        applianceType: 'Water Purifier',
        brand: 'Heron',
        model: 'Ultra RO',
        serialNumber: '',
        purchaseDate: '2026-12-24',
        installationDate: '2026-12-24',
        warrantyStartDate: '2026-12-24',
        warrantyExpiryDate: '2027-12-24',
        installationAddress: 'Mirpur 10',
        notes: '',
      },
      rpcClient
    );
    assert.equal(calls[0].fn, 'rpc_create_appliance');
    assert.equal(calls[0].args.p_appliance_type, 'RO Purifier');

    await updateShopAppliance(
      'org-1',
      '01940000-0000-7000-8000-000000000777',
      {
        customerId: 'cust-1',
        applianceType: 'AC',
        brand: 'Gree',
        model: '2.0 Ton',
        serialNumber: 'GR-22',
        purchaseDate: '2026-12-24',
        installationDate: '2026-12-24',
        warrantyStartDate: '',
        warrantyExpiryDate: '',
        installationAddress: 'Mirpur 10',
        notes: 'Updated',
      },
      rpcClient
    );
    assert.equal(calls[1].fn, 'rpc_update_appliance');
    assert.equal(calls[1].args.p_appliance_id, '01940000-0000-7000-8000-000000000777');

    // 4. Live-mode UI renders cleanly in bn & en without leaking mock records
    const bnLivePage = renderWithLocale(
      'bn',
      React.createElement(AppliancesPage, {
        onNavigateToCustomer: noop,
        customers: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Test Cooling',
          memberRole: 'owner',
        },
      })
    );
    assert.ok(bnLivePage.includes(bnMessages.appliancesModule.live.syncedBadge));
    assert.ok(!bnLivePage.includes(bnMessages.appliancesModule.header.demoBadge));
    assert.ok(!bnLivePage.includes(MOCK_APPLIANCES_DATA[0].brand + ' ' + MOCK_APPLIANCES_DATA[0].model));
    assert.ok(!bnLivePage.includes(MOCK_CUSTOMERS_DATA[0].name));
    assert.ok(bnLivePage.includes(bnMessages.appliancesModule.list.loadingAria));

    const enTechLivePage = renderWithLocale(
      'en',
      React.createElement(AppliancesPage, {
        onNavigateToCustomer: noop,
        customers: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Test Cooling',
          memberRole: 'technician',
        },
      })
    );
    assert.ok(enTechLivePage.includes(enMessages.appliancesModule.live.syncedBadge));
    assert.ok(!enTechLivePage.includes(enMessages.appliancesModule.header.addButton));

    // Edit form locks customer selector when appliance has existing service history in live mode
    const bnLiveEditModal = renderWithLocale(
      'bn',
      React.createElement(ApplianceFormModal, {
        open: true,
        onClose: noop,
        customers: Array.from(mockCustomerMap.values()),
        editingAppliance: fetched[0],
        onSubmitAppliance: noop,
        isLiveMode: true,
      })
    );
    assert.ok(bnLiveEditModal.includes(bnMessages.appliancesModule.live.liveBanner));
    assert.ok(!bnLiveEditModal.includes(bnMessages.appliancesModule.formModal.demoWarning));
    assert.ok(bnLiveEditModal.includes(bnMessages.appliancesModule.live.transferHistoryHint));

    // Details drawer hides Edit button for technician & displays missing customer fallback gracefully
    const enTechDrawer = renderWithLocale(
      'en',
      React.createElement(ApplianceDetailsDrawer, {
        appliance: fetched[1],
        customer: null,
        canEditAppliance: false,
        onClose: noop,
        onEditAppliance: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(!enTechDrawer.includes(enMessages.appliancesModule.drawer.editButton));
    assert.ok(
      enTechDrawer.includes(
        enMessages.appliancesModule.drawer.unresolvedCustomer.replace(
          '{{id}}',
          fetched[1].customerId
        )
      )
    );
  } finally {
    await vite.close();
  }
});
