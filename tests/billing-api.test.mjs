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
    in: () => builder,
    order: () => builder,
    then: (onFulfilled, onRejected) =>
      Promise.resolve(response).then(onFulfilled, onRejected),
  };
  return builder;
}

test('Billing repository & UI support live/demo isolation, error mapping, idempotency, voiding, and technician restrictions', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule(
      '/src/i18n/I18nContext.tsx'
    );
    const { resolveTranslation } = await vite.ssrLoadModule(
      '/src/i18n/translator.ts'
    );
    const {
      BillingApiError,
      derivePaymentDisplayCode,
      fetchLiveBillingData,
      generatePaymentIdempotencyKey,
      mapSupabaseBillingError,
      recordShopPayment,
      resolveBillingErrorMessage,
      upsertShopJobBill,
      voidShopPayment,
    } = await vite.ssrLoadModule(
      '/src/features/billing/services/billingApi.ts'
    );
    const { BillingPage } = await vite.ssrLoadModule(
      '/src/features/billing/BillingPage.tsx'
    );
    const { BillFormModal } = await vite.ssrLoadModule(
      '/src/features/billing/components/BillFormModal.tsx'
    );
    const { PaymentDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/billing/components/PaymentDetailsDrawer.tsx'
    );
    const { RecordPaymentModal } = await vite.ssrLoadModule(
      '/src/features/billing/components/RecordPaymentModal.tsx'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_TECHNICIANS_DATA } = await vite.ssrLoadModule(
      '/src/features/technicians/data/mockTechniciansData.ts'
    );
    const { MOCK_PAYMENTS_DATA } = await vite.ssrLoadModule(
      '/src/features/billing/data/mockPaymentsData.ts'
    );

    const noop = () => {};
    const noopAsync = async () => {};
    const tBn = (key, params, fallback) =>
      resolveTranslation('bn', key, params, fallback);
    const tEn = (key, params, fallback) =>
      resolveTranslation('en', key, params, fallback);

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. Helpers & Error Mappings
    assert.equal(
      derivePaymentDisplayCode('01940000-0000-7000-8000-000000ab9876'),
      'PAY-AB9876'
    );
    const key1 = generatePaymentIdempotencyKey();
    const key2 = generatePaymentIdempotencyKey();
    assert.ok(key1 && key2 && key1 !== key2);

    assert.equal(
      mapSupabaseBillingError({ code: '42501', message: 'Not allowed' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '42501',
        message: 'Bill is locked after payment; use bill correction workflow',
      }).code,
      'BILL_LOCKED'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '23505',
        message: 'idempotency key already used with different payload',
      }).code,
      'DUPLICATE_IDEMPOTENCY'
    );
    assert.equal(
      mapSupabaseBillingError({ code: 'P0002', message: 'Job not found' }).code,
      'NOT_FOUND'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '23514',
        message: 'Payment exceeds current due balance (overpayment blocked)',
      }).code,
      'OVERPAYMENT'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '23514',
        message: 'Future payment date is not allowed',
      }).code,
      'FUTURE_DATE'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '23514',
        message: 'Payments cannot be recorded on cancelled jobs',
      }).code,
      'NO_CHARGE_OR_CANCELLED'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '23514',
        message: 'Cannot void payment while linked refund exists',
      }).code,
      'REFUND_BLOCKS_VOID'
    );
    assert.equal(
      mapSupabaseBillingError({
        code: '22023',
        message: 'Transaction ID or reference note required for digital payment',
      }).code,
      'DIGITAL_REF_REQUIRED'
    );
    assert.equal(
      mapSupabaseBillingError(new TypeError('Failed to fetch')).code,
      'NETWORK_ERROR'
    );

    for (const [code, msg] of [
      ['UNAUTHORIZED', 'Unauthorized'],
      ['BILL_LOCKED', 'Bill locked'],
      ['OVERPAYMENT', 'Overpayment'],
      ['FUTURE_DATE', 'Future date'],
      ['DIGITAL_REF_REQUIRED', 'Digital ref'],
      ['NO_CHARGE_OR_CANCELLED', 'Cancelled'],
      ['DUPLICATE_IDEMPOTENCY', 'Duplicate key'],
      ['REFUND_BLOCKS_VOID', 'Refund blocks void'],
      ['NOT_FOUND', 'Not found'],
      ['INVALID_INPUT', 'Invalid'],
    ]) {
      const err = new BillingApiError(code, msg);
      const bnMsg = resolveBillingErrorMessage(err, tBn);
      const enMsg = resolveBillingErrorMessage(err, tEn);
      assert.ok(bnMsg.length > 0 && !bnMsg.includes('billingModule.'));
      assert.ok(enMsg.length > 0 && !enMsg.includes('billingModule.'));
      assert.notEqual(bnMsg, enMsg);
    }

    // 2. fetchLiveBillingData: Owner reads staff + summaries + bills + payments
    const OWNER_MEM_ID = '11111111-1111-4111-8111-111111111111';
    const TECH_MEM_ID = '22222222-2222-4222-8222-222222222222';
    const JOB_ID = '33333333-3333-4333-8333-333333333333';
    const BILL_ID = '44444444-4444-4444-8444-444444444444';
    const PAY_ID = '55555555-5555-4555-8555-555555555555';

    const mockOwnerClient = {
      from: (table) => {
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [
              {
                id: OWNER_MEM_ID,
                organization_id: 'org-1',
                user_id: 'u-1',
                role: 'owner',
                status: 'active',
                can_collect_payment: true,
                display_name: 'Karim Owner',
                specialization: null,
                status_reason: null,
                joined_at: '2026-01-01T00:00:00Z',
              },
              {
                id: TECH_MEM_ID,
                organization_id: 'org-1',
                user_id: 'u-2',
                role: 'technician',
                status: 'active',
                can_collect_payment: true,
                display_name: 'Tariqul Tech',
                specialization: ['AC'],
                status_reason: null,
                joined_at: '2026-01-02T00:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'users') {
          return makeQueryBuilder({
            data: [
              { id: 'u-1', full_name: 'Karim Owner', mobile_number: '01711000001' },
              { id: 'u-2', full_name: 'Tariqul Tech', mobile_number: '01711000002' },
            ],
            error: null,
          });
        }
        if (table === 'v_job_financial_summary') {
          return makeQueryBuilder({
            data: [
              {
                job_id: JOB_ID,
                organization_id: 'org-1',
                job_number: 'JOB-2026-0001',
                job_status: 'Completed',
                bill_id: BILL_ID,
                bill_exists: true,
                bill_type: 'detailed',
                raw_final_bill: '2500',
                effective_final_bill: '2500',
                total_paid: '1000',
                total_refunded: '0',
                net_paid: '1000',
                pending_refund_amount: '0',
                due_amount: '1500',
                refundable_amount: '0',
                job_payment_status: 'Partial',
              },
            ],
            error: null,
          });
        }
        if (table === 'job_bills') {
          return makeQueryBuilder({
            data: [
              {
                id: BILL_ID,
                organization_id: 'org-1',
                job_id: JOB_ID,
                bill_type: 'detailed',
                total_amount: '0',
                service_charge: '1800',
                parts_cost: '900',
                fixed_discount: '200',
                final_bill: '2500',
                updated_at: '2026-03-10T10:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'payments') {
          return makeQueryBuilder({
            data: [
              {
                id: PAY_ID,
                organization_id: 'org-1',
                job_id: JOB_ID,
                bill_id: BILL_ID,
                amount: '1000',
                payment_method: 'bKash',
                transaction_id: 'BKX123456',
                reference_note: null,
                payment_date: '2026-03-10',
                entry_at: '2026-03-10T11:00:00Z',
                collected_by_member_id: TECH_MEM_ID,
                recorded_by_member_id: OWNER_MEM_ID,
                idempotency_key: 'idem-1',
                status: 'valid',
                voided_by_member_id: null,
                voided_at: null,
                void_reason: null,
              },
            ],
            error: null,
          });
        }
        throw new Error(`Unexpected table query: ${table}`);
      },
    };

    const ownerSnap = await fetchLiveBillingData('org-1', {
      client: mockOwnerClient,
      memberRole: 'owner',
    });
    assert.equal(ownerSnap.staffMembers.length, 2);
    assert.equal(ownerSnap.summaries.length, 1);
    assert.equal(ownerSnap.summaries[0].effective_final_bill, 2500);
    assert.equal(ownerSnap.summaries[0].due_amount, 1500);
    assert.equal(ownerSnap.bills.length, 1);
    assert.equal(ownerSnap.bills[0].finalBill, 2500);
    assert.equal(ownerSnap.payments.length, 1);
    assert.equal(ownerSnap.payments[0].paymentCode, 'PAY-555555');
    assert.equal(ownerSnap.payments[0].collectedByName, 'Tariqul Tech');
    assert.equal(ownerSnap.payments[0].collectedByRole, 'Technician');
    assert.equal(ownerSnap.payments[0].isAdvance, false);

    // 3. fetchLiveBillingData: Technician never queries financial tables
    const queriedTablesByTech = [];
    const mockTechClient = {
      from: (table) => {
        queriedTablesByTech.push(table);
        return makeQueryBuilder({ data: [], error: null });
      },
    };
    const techSnap = await fetchLiveBillingData('org-1', {
      client: mockTechClient,
      memberRole: 'technician',
    });
    assert.deepEqual(queriedTablesByTech, ['organization_members']);
    assert.deepEqual(techSnap.summaries, []);
    assert.deepEqual(techSnap.bills, []);
    assert.deepEqual(techSnap.payments, []);

    // 4. RPC callers: upsertShopJobBill, recordShopPayment (idempotency), voidShopPayment
    const rpcCalls = [];
    const mockRpcClient = {
      rpc: async (fn, params) => {
        rpcCalls.push({ fn, params });
        if (fn === 'rpc_upsert_job_bill') {
          return {
            data: [
              {
                job_id: JOB_ID,
                bill_id: BILL_ID,
                bill_type: params.p_bill_type,
                final_bill: 2500,
                total_paid: 0,
                total_refunded: 0,
                net_paid: 0,
                due_amount: 2500,
                refundable_amount: 0,
                job_payment_status: 'Unpaid',
              },
            ],
            error: null,
          };
        }
        if (fn === 'rpc_record_payment') {
          return {
            data: [
              {
                payment_id: PAY_ID,
                job_id: JOB_ID,
                bill_id: BILL_ID,
                amount: params.p_amount,
                total_paid: 1000,
                net_paid: 1000,
                due_amount: 1500,
                job_payment_status: 'Partial',
                is_duplicate_retry: params.p_idempotency_key === 'fixed-key-1',
              },
            ],
            error: null,
          };
        }
        if (fn === 'rpc_void_or_reverse_payment') {
          return {
            data: [
              {
                payment_id: PAY_ID,
                total_paid: 0,
                total_refunded: 0,
                net_paid: 0,
                due_amount: 2500,
                refundable_amount: 0,
                job_payment_status: 'Unpaid',
              },
            ],
            error: null,
          };
        }
        throw new Error(`Unexpected RPC: ${fn}`);
      },
    };

    const billRes = await upsertShopJobBill(
      'org-1',
      {
        jobId: JOB_ID,
        billType: 'detailed',
        serviceCharge: 1800,
        partsCost: 900,
        fixedDiscount: 200,
      },
      mockRpcClient
    );
    assert.equal(billRes.finalBill, 2500);
    assert.equal(rpcCalls[0].fn, 'rpc_upsert_job_bill');

    const payRes = await recordShopPayment(
      'org-1',
      {
        jobId: JOB_ID,
        amount: 1000,
        paymentMethod: 'bKash',
        paymentDate: '2026-03-10',
        collectedByMemberId: TECH_MEM_ID,
        transactionId: 'BKX123456',
        idempotencyKey: 'fixed-key-1',
      },
      mockRpcClient
    );
    assert.equal(payRes.paymentCode, 'PAY-555555');
    assert.equal(payRes.isDuplicateRetry, true);
    assert.equal(rpcCalls[1].params.p_idempotency_key, 'fixed-key-1');

    await assert.rejects(
      () => voidShopPayment('org-1', JOB_ID, PAY_ID, '   ', mockRpcClient),
      (err) => err instanceof BillingApiError && err.code === 'INVALID_INPUT'
    );

    const voidRes = await voidShopPayment(
      'org-1',
      JOB_ID,
      PAY_ID,
      'Duplicate entry mistake',
      mockRpcClient
    );
    assert.equal(voidRes.dueAmount, 2500);
    assert.equal(voidRes.jobPaymentStatus, 'Unpaid');

    // 5. SSR Live Mode Isolation & Role Views
    const liveCustomer = {
      id: 'cust-live-1',
      name: 'Farhana Yasmin Live',
      phone: '01755667788',
      address: 'House 9, Dhanmondi',
      area: 'Dhanmondi',
      totalJobs: 1,
      outstandingDue: 0,
      lastServiceDate: '2026-03-10',
      status: 'Active',
      notes: '',
      createdAt: '2026-01-01',
    };
    const liveJob = {
      id: JOB_ID,
      jobNumber: 'JOB-2026-0001',
      customerId: 'cust-live-1',
      applianceId: 'app-live-1',
      serviceType: 'Repair',
      issueSummary: 'Compressor noise',
      primaryTechnicianId: TECH_MEM_ID,
      supportingTechnicianIds: [],
      status: 'Completed',
      priority: 'Normal',
      scheduledDate: '2026-03-10',
      scheduledTime: '11:00',
      billAmount: 0,
      paidAmount: 0,
      paymentStatus: 'Unpaid',
      notes: '',
      statusHistory: [],
      assignmentHistory: [],
      workNotes: [],
      createdAt: '2026-03-10',
    };
    const liveCustomerMap = new Map([[liveCustomer.id, liveCustomer]]);

    const livePageOwnerEn = renderWithLocale(
      'en',
      React.createElement(BillingPage, {
        serviceJobs: [liveJob],
        payments: [],
        customers: [liveCustomer],
        appliances: [],
        technicians: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Cool Care',
          memberRole: 'owner',
          memberId: OWNER_MEM_ID,
        },
        onRecordPayment: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(!livePageOwnerEn.includes(MOCK_PAYMENTS_DATA[0].paymentCode));
    assert.ok(!livePageOwnerEn.includes(MOCK_CUSTOMERS_DATA[0].name));
    assert.ok(
      livePageOwnerEn.includes(enMessages.billingModule.live.manageBillButton)
    );

    // Technician restricted view (without collection permission) & permitted view
    const livePageTechBn = renderWithLocale(
      'bn',
      React.createElement(BillingPage, {
        serviceJobs: [liveJob],
        payments: [],
        customers: [liveCustomer],
        appliances: [],
        technicians: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Cool Care',
          memberRole: 'technician',
          memberId: TECH_MEM_ID,
        },
        onRecordPayment: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
      })
    );
    assert.ok(
      livePageTechBn.includes(
        bnMessages.billingModule.live.technicianRestrictedTitle
      )
    );
    assert.ok(
      !livePageTechBn.includes(bnMessages.billingModule.list.tableAria)
    );
    assert.ok(
      !livePageTechBn.includes(bnMessages.billingModule.filters.searchPlaceholder)
    );

    // BillFormModal SSR in bn & en
    const billModalEn = renderWithLocale(
      'en',
      React.createElement(BillFormModal, {
        open: true,
        onClose: noop,
        eligibleJobs: [liveJob],
        existingBillsByJob: new Map(),
        customerMap: liveCustomerMap,
        onSaveBill: noopAsync,
      })
    );
    assert.ok(
      billModalEn.includes(enMessages.billingModule.live.billModal.titleCreate)
    );
    assert.ok(billModalEn.includes('Farhana Yasmin Live'));

    // PaymentDetailsDrawer SSR: Owner sees Void button on valid payment; Manager does not; Voided shows badge/reason
    const validPayment = {
      id: PAY_ID,
      paymentCode: 'PAY-555555',
      jobId: JOB_ID,
      amount: 1000,
      paymentMethod: 'bKash',
      paymentDate: '2026-03-10',
      entryAt: '2026-03-10T11:00:00Z',
      collectedById: TECH_MEM_ID,
      collectedByName: 'Tariqul Tech',
      collectedByRole: 'Technician',
      recordedByName: 'Karim Owner',
      transactionId: 'BKX123456',
      status: 'Valid',
    };
    const drawerOwnerEn = renderWithLocale(
      'en',
      React.createElement(PaymentDetailsDrawer, {
        payment: validPayment,
        job: liveJob,
        customer: liveCustomer,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        isLiveMode: true,
        memberRole: 'owner',
        onVoidPayment: noopAsync,
      })
    );
    assert.ok(
      drawerOwnerEn.includes(enMessages.billingModule.live.voidPayment.button)
    );

    const drawerManagerEn = renderWithLocale(
      'en',
      React.createElement(PaymentDetailsDrawer, {
        payment: validPayment,
        job: liveJob,
        customer: liveCustomer,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        isLiveMode: true,
        memberRole: 'manager',
        onVoidPayment: noopAsync,
      })
    );
    assert.ok(
      !drawerManagerEn.includes(enMessages.billingModule.live.voidPayment.button)
    );

    const drawerVoidedBn = renderWithLocale(
      'bn',
      React.createElement(PaymentDetailsDrawer, {
        payment: {
          ...validPayment,
          status: 'Voided',
          voidReason: 'Wrong bKash txn',
          voidedByName: 'Karim Owner',
          voidedAt: '2026-03-10T12:00:00Z',
        },
        job: liveJob,
        customer: liveCustomer,
        onClose: noop,
        onNavigateToJob: noop,
        onNavigateToCustomer: noop,
        isLiveMode: true,
        memberRole: 'owner',
        onVoidPayment: noopAsync,
      })
    );
    assert.ok(drawerVoidedBn.includes('Wrong bKash txn'));
    assert.ok(
      drawerVoidedBn.includes(
        bnMessages.billingModule.live.voidPayment.voidedTag
      )
    );

    // RecordPaymentModal live Technician mode restricts methods & hides shop bills
    const liveStaff = [
      {
        id: OWNER_MEM_ID,
        userId: 'u-1',
        memberCode: 'OWN-111111',
        name: 'Karim Owner',
        phone: '01711000001',
        role: 'owner',
        dbStatus: 'active',
        accountStatus: 'Active',
        canCollectPayment: true,
        specializations: [],
        joinedAt: '2026-01-01',
      },
      {
        id: TECH_MEM_ID,
        userId: 'u-2',
        memberCode: 'TECH-222222',
        name: 'Tariqul Tech',
        phone: '01711000002',
        role: 'technician',
        dbStatus: 'active',
        accountStatus: 'Active',
        canCollectPayment: true,
        specializations: ['AC'],
        joinedAt: '2026-01-02',
      },
    ];
    const recordModalTechEn = renderWithLocale(
      'en',
      React.createElement(RecordPaymentModal, {
        open: true,
        onClose: noop,
        serviceJobs: [liveJob],
        customerMap: liveCustomerMap,
        technicians: [],
        initialJobId: JOB_ID,
        onConfirmPayment: noop,
        isLiveMode: true,
        memberRole: 'technician',
        currentMemberId: TECH_MEM_ID,
        staffMembers: liveStaff,
        onConfirmLivePayment: noopAsync,
      })
    );
    assert.ok(recordModalTechEn.includes('value="Rocket" disabled'));
    assert.ok(recordModalTechEn.includes('value="Bank Transfer" disabled'));
    assert.ok(
      recordModalTechEn.includes(
        enMessages.billingModule.recordModal.ownerManagerOnlySuffix
      )
    );
    assert.ok(
      recordModalTechEn.includes(
        enMessages.billingModule.recordModal.technicianAllowedMethodsHint
      )
    );
    assert.ok(
      !recordModalTechEn.includes(
        enMessages.billingModule.recordModal.totalBillLabel
      )
    );
    assert.ok(recordModalTechEn.includes('Tariqul Tech'));
    assert.ok(recordModalTechEn.includes('JOB-2026-0001'));

    // Touch mock arrays so unused variable linters / runtime imports are exercised cleanly
    assert.ok(MOCK_APPLIANCES_DATA.length > 0);
    assert.ok(MOCK_SERVICE_JOBS_DATA.length > 0);
    assert.ok(MOCK_TECHNICIANS_DATA.length > 0);
  } finally {
    await vite.close();
  }
});
