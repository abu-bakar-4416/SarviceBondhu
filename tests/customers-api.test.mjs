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

test('Customers repository handles live fetch, create, duplicate warning, archive/reactivate, error mapping, and live UI rendering', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const {
      CustomersApiError,
      createShopCustomer,
      deriveCustomerDisplayCode,
      fetchShopCustomers,
      mapSupabaseCustomerError,
      resolveCustomersErrorMessage,
      toggleShopCustomerStatus,
    } = await vite.ssrLoadModule('/src/features/customers/services/customersApi.ts');
    const { CustomersPage } = await vite.ssrLoadModule(
      '/src/features/customers/CustomersPage.tsx'
    );
    const { AddCustomerModal } = await vite.ssrLoadModule(
      '/src/features/customers/components/AddCustomerModal.tsx'
    );
    const { CustomerDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/customers/components/CustomerDetailsDrawer.tsx'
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

    // 1. Display code + error mapping unit checks
    assert.equal(
      deriveCustomerDisplayCode('01940000-0000-7000-8000-00000012ab3f'),
      'CUST-12AB3F'
    );

    assert.equal(
      mapSupabaseCustomerError({ code: '42501', message: 'Forbidden' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseCustomerError({
        code: '42501',
        message: 'Customer is already in status archived.',
      }).code,
      'ALREADY_IN_STATUS'
    );
    assert.equal(
      mapSupabaseCustomerError({ code: 'P0002', message: 'Customer not found' }).code,
      'NOT_FOUND'
    );
    assert.equal(
      mapSupabaseCustomerError({
        code: '22023',
        message: 'Invalid Bangladeshi mobile number',
      }).code,
      'INVALID_MOBILE'
    );
    assert.equal(
      mapSupabaseCustomerError(new Error('Failed to fetch')).code,
      'NETWORK_ERROR'
    );

    assert.equal(
      resolveCustomersErrorMessage(
        new CustomersApiError('UNAUTHORIZED', 'denied', '42501'),
        (k) => enMessages.customers.live.errors[k.split('.').pop()]
      ),
      enMessages.customers.live.errors.unauthorized
    );

    // 2. fetchShopCustomers aggregates live customer, appliance, job, and due summary records
    const fakeNow = new Date('2026-12-24T12:00:00.000Z');
    const mockClient = {
      from(table) {
        if (table === 'customers') {
          return makeQueryBuilder({
            data: [
              {
                id: '01940000-0000-7000-8000-000000000101',
                organization_id: 'org-1',
                name: 'Tariqul Islam',
                mobile_number: '01711223344',
                normalized_mobile: '01711223344',
                alt_phone: null,
                address: 'House 8, Road 4, Mirpur 10',
                area: 'Mirpur',
                notes: 'Call before arrival',
                status: 'active',
                created_at: '2026-12-10T08:00:00.000Z',
                archived_at: null,
                reactivated_at: null,
              },
            ],
            error: null,
          });
        }
        if (table === 'appliances') {
          return makeQueryBuilder({
            data: [
              {
                id: 'app-1',
                customer_id: '01940000-0000-7000-8000-000000000101',
                appliance_type: 'RO Purifier',
                brand: 'Heron',
                model: 'Max 7',
                serial_number: 'HR-77',
                installation_date: '2026-06-01',
                warranty_expiry_date: '2027-06-01',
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
                job_number: '#JOB-0001',
                customer_id: '01940000-0000-7000-8000-000000000101',
                appliance_id: 'app-1',
                service_type: 'Maintenance',
                issue_description: 'Filter cartridge change',
                status: 'Completed',
                scheduled_at: '2026-12-20T05:00:00.000Z',
                completed_at: '2026-12-20T08:00:00.000Z',
                created_at: '2026-12-19T08:00:00.000Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'v_job_financial_summary') {
          return makeQueryBuilder({
            data: [{ job_id: 'job-1', effective_final_bill: 1800, due_amount: 600 }],
            error: null,
          });
        }
        if (table === 'job_technicians') {
          return makeQueryBuilder({
            data: [{ job_id: 'job-1', member_id: 'mem-tech-1', assignment_role: 'primary' }],
            error: null,
          });
        }
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [{ id: 'mem-tech-1', display_name: 'Nayeem Ahmed' }],
            error: null,
          });
        }
        return makeQueryBuilder({ data: [], error: null });
      },
    };

    const fetched = await fetchShopCustomers('org-1', {
      client: mockClient,
      memberRole: 'owner',
      now: fakeNow,
    });
    assert.equal(fetched.length, 1);
    assert.equal(fetched[0].customerCode, 'CUST-000101');
    assert.equal(fetched[0].phone, '01711-223344');
    assert.equal(fetched[0].status, 'Active');
    assert.equal(fetched[0].isNewThisMonth, true);
    assert.equal(fetched[0].totalJobs, 1);
    assert.equal(fetched[0].outstandingDue, 600);
    assert.equal(fetched[0].lastServiceDate, '2026-12-20');
    assert.equal(fetched[0].appliances[0].category, 'Water Purifier');
    assert.equal(fetched[0].appliances[0].warrantyStatus, 'In Warranty');
    assert.equal(fetched[0].recentHistory[0].technicianName, 'Nayeem Ahmed');
    assert.equal(fetched[0].recentHistory[0].amount, 1800);

    // 3. createShopCustomer forwards trimmed RPC arguments and surfaces duplicate warnings
    let rpcCallArgs = null;
    const rpcClient = {
      async rpc(fn, args) {
        rpcCallArgs = { fn, args };
        if (fn === 'rpc_create_customer') {
          return {
            data: [
              {
                customer_id: '01940000-0000-7000-8000-000000000202',
                normalized_mobile: '01711223344',
                duplicate_warning: true,
                duplicate_count: 1,
                existing_matches: [{ id: 'cust-1', name: 'Tariqul', status: 'active' }],
              },
            ],
            error: null,
          };
        }
        if (fn === 'rpc_archive_or_reactivate_customer') {
          return { data: args.p_target_status, error: null };
        }
        return { data: null, error: null };
      },
    };

    const created = await createShopCustomer(
      'org-1',
      {
        name: '  Kamrul Hasan ',
        phone: '01711-223344',
        alternativePhone: '',
        area: 'Banani',
        address: 'Road 11, Banani',
        notes: '',
      },
      rpcClient
    );
    assert.equal(rpcCallArgs.fn, 'rpc_create_customer');
    assert.equal(rpcCallArgs.args.p_organization_id, 'org-1');
    assert.equal(created.duplicateWarning, true);
    assert.equal(created.duplicateCount, 1);

    const archived = await toggleShopCustomerStatus(
      'org-1',
      '01940000-0000-7000-8000-000000000202',
      'archived',
      undefined,
      rpcClient
    );
    assert.equal(archived, 'archived');

    // 4. Live-mode CustomersPage does not leak mock data and preserves bn/en rendering
    const bnLivePage = renderWithLocale(
      'bn',
      React.createElement(CustomersPage, {
        onNewJobClick: noop,
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Test Cooling',
          memberRole: 'owner',
        },
      })
    );
    assert.ok(bnLivePage.includes(bnMessages.customers.live.syncedBadge));
    assert.ok(!bnLivePage.includes(bnMessages.app.demoDataBadge));
    assert.ok(!bnLivePage.includes(MOCK_CUSTOMERS_DATA[0].name));
    assert.ok(bnLivePage.includes(bnMessages.customers.list.loadingAriaLabel));

    const enTechLivePage = renderWithLocale(
      'en',
      React.createElement(CustomersPage, {
        onNewJobClick: noop,
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Test Cooling',
          memberRole: 'technician',
        },
      })
    );
    assert.ok(enTechLivePage.includes(enMessages.customers.live.syncedBadge));
    // Technicians cannot create customers in live mode
    assert.ok(
      !enTechLivePage.includes(enMessages.customers.header.addCustomerButton)
    );

    // AddCustomerModal in live mode shows Live Shop Database banner (not Demo Mode)
    const enLiveModal = renderWithLocale(
      'en',
      React.createElement(AddCustomerModal, {
        open: true,
        onClose: noop,
        areas: ['Mirpur'],
        existingCustomers: [],
        onAddCustomer: noop,
        onViewExistingCustomer: noop,
        isLiveMode: true,
      })
    );
    assert.ok(enLiveModal.includes(enMessages.customers.live.liveBannerPrefix));
    assert.ok(!enLiveModal.includes(enMessages.customers.addModal.demoBannerPrefix));

    // CustomerDetailsDrawer hides Archive/Reactivate when canManageStatus=false
    const bnTechDrawer = renderWithLocale(
      'bn',
      React.createElement(CustomerDetailsDrawer, {
        customer: { ...fetched[0], appliances: [] },
        onClose: noop,
        onNewJobClick: noop,
        onToggleCustomerStatus: noop,
        isLiveMode: true,
        canManageStatus: false,
      })
    );
    assert.ok(bnTechDrawer.includes(bnMessages.customers.live.noAppliancesLive));
    assert.ok(!bnTechDrawer.includes(bnMessages.customers.drawer.archiveButton));
  } finally {
    await vite.close();
  }
});
