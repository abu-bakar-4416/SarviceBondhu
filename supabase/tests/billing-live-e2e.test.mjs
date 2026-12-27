import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(new URL('../../package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.TEST_SUPABASE_URL || 'http://127.0.0.1:54321';
{
  const testHostname = new URL(SUPABASE_URL).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(testHostname) && process.env.ALLOW_REMOTE_TEST_SUPABASE !== 'I_UNDERSTAND_THIS_IS_NOT_PRODUCTION') {
    throw new Error('Refusing to run destructive live E2E tests against a non-local Supabase URL. Set ALLOW_REMOTE_TEST_SUPABASE=I_UNDERSTAND_THIS_IS_NOT_PRODUCTION only for a disposable staging project.');
  }
}
const ANON_KEY =
  process.env.TEST_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const DB_CONTAINER = process.env.TEST_DB_CONTAINER || 'supabase_db_meramot';

const TEST_PASSWORD = 'BillingLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-5555-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-5555-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: {
    phone: `+880141${TS}11`,
    local: `0141${TS}11`,
    name: 'Billing Shop A Owner',
  },
  managerA: {
    phone: `+880142${TS}22`,
    local: `0142${TS}22`,
    name: 'Billing Shop A Manager',
  },
  techPermittedA: {
    phone: `+880143${TS}33`,
    local: `0143${TS}33`,
    name: 'Billing Shop A Tech Permitted',
  },
  techRestrictedA: {
    phone: `+880144${TS}44`,
    local: `0144${TS}44`,
    name: 'Billing Shop A Tech Restricted',
  },
  techToSuspendA: {
    phone: `+880145${TS}55`,
    local: `0145${TS}55`,
    name: 'Billing Shop A Tech Suspend',
  },
  ownerB: {
    phone: `+880146${TS}66`,
    local: `0146${TS}66`,
    name: 'Billing Shop B Owner',
  },
};

const createdUserIds = [];

function psqlExec(sql) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      DB_CONTAINER,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-tA',
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    { input: sql, encoding: 'utf8' }
  ).trim();
}

function makeAuthedClient(accessToken) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

function getDhakaToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getFutureDateIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + 86400000 * 4));
}

async function createAndSignInTestUser(adminClient, userSpec) {
  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      phone: userSpec.phone,
      password: TEST_PASSWORD,
      phone_confirm: true,
      user_metadata: { full_name: userSpec.name },
    });
  if (createErr || !created?.user) {
    throw createErr ?? new Error('Failed to create disposable auth user');
  }
  createdUserIds.push(created.user.id);

  psqlExec(`
    INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at)
    VALUES ('${created.user.id}', '${userSpec.local}', '${userSpec.name}', 'active', now());
  `);

  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signedIn, error: signInErr } =
    await anon.auth.signInWithPassword({
      phone: userSpec.phone,
      password: TEST_PASSWORD,
    });
  if (signInErr || !signedIn.session?.access_token) {
    throw signInErr ?? new Error('Failed to sign in disposable test user');
  }

  return {
    userId: created.user.id,
    client: makeAuthedClient(signedIn.session.access_token),
  };
}

let admin;
let state = {};

before(async () => {
  admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ownerA = await createAndSignInTestUser(admin, USERS.ownerA);
  const managerA = await createAndSignInTestUser(admin, USERS.managerA);
  const techPermittedA = await createAndSignInTestUser(
    admin,
    USERS.techPermittedA
  );
  const techRestrictedA = await createAndSignInTestUser(
    admin,
    USERS.techRestrictedA
  );
  const techToSuspendA = await createAndSignInTestUser(
    admin,
    USERS.techToSuspendA
  );
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-5555-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-5555-4aaa-8aaa-0000002${TS}`;
  const memberTechPermittedA = `33333333-5555-4aaa-8aaa-0000003${TS}`;
  const memberTechRestrictedA = `44444444-5555-4aaa-8aaa-0000004${TS}`;
  const memberTechSuspendA = `55555555-5555-4aaa-8aaa-0000005${TS}`;
  const memberOwnerB = `66666666-5555-4bbb-8bbb-0000006${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Billing Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Billing Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', false, '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', false, '${USERS.managerA.name}', NULL),
      ('${memberTechPermittedA}', '${SHOP_A_ID}', '${techPermittedA.userId}', 'technician', 'active', true, '${USERS.techPermittedA.name}', ARRAY['AC', 'IPS']),
      ('${memberTechRestrictedA}', '${SHOP_A_ID}', '${techRestrictedA.userId}', 'technician', 'active', false, '${USERS.techRestrictedA.name}', ARRAY['Refrigerator']),
      ('${memberTechSuspendA}', '${SHOP_A_ID}', '${techToSuspendA.userId}', 'technician', 'active', true, '${USERS.techToSuspendA.name}', ARRAY['AC']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', false, '${USERS.ownerB.name}', NULL);
  `);

  state = {
    ownerA,
    managerA,
    techPermittedA,
    techRestrictedA,
    techToSuspendA,
    ownerB,
    memberOwnerA,
    memberManagerA,
    memberTechPermittedA,
    memberTechRestrictedA,
    memberTechSuspendA,
    memberOwnerB,
  };
});

after(async () => {
  try {
    psqlExec(`
      BEGIN;
      ALTER TABLE public.refunds DISABLE TRIGGER trg_refunds_prevent_hard_delete;
      ALTER TABLE public.payment_correction_requests DISABLE TRIGGER trg_pay_corr_req_prevent_hard_delete;
      ALTER TABLE public.payments DISABLE TRIGGER trg_payments_prevent_hard_delete;
      ALTER TABLE public.bill_correction_history DISABLE TRIGGER trg_bill_corr_hist_immutable;
      ALTER TABLE public.bill_correction_requests DISABLE TRIGGER trg_bill_corr_req_prevent_hard_delete;
      ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.job_work_notes DISABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

      DELETE FROM public.refunds WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.payment_correction_requests WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.payments WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.bill_correction_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.bill_correction_requests WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_bills WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_work_notes WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technician_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_status_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technicians WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.service_jobs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.appliances WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.customers WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.audit_logs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_counters WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_members WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organizations WHERE id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.users WHERE full_name IN (
        'Billing Shop A Owner',
        'Billing Shop A Manager',
        'Billing Shop A Tech Permitted',
        'Billing Shop A Tech Restricted',
        'Billing Shop A Tech Suspend',
        'Billing Shop B Owner'
      );

      ALTER TABLE public.refunds ENABLE TRIGGER trg_refunds_prevent_hard_delete;
      ALTER TABLE public.payment_correction_requests ENABLE TRIGGER trg_pay_corr_req_prevent_hard_delete;
      ALTER TABLE public.payments ENABLE TRIGGER trg_payments_prevent_hard_delete;
      ALTER TABLE public.bill_correction_history ENABLE TRIGGER trg_bill_corr_hist_immutable;
      ALTER TABLE public.bill_correction_requests ENABLE TRIGGER trg_bill_corr_req_prevent_hard_delete;
      ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.job_work_notes ENABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.organization_counters ENABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members ENABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations ENABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users ENABLE TRIGGER trg_users_prevent_hard_delete;
      COMMIT;
    `);
  } catch (err) {
    console.error('Cleanup error (PostgreSQL):', err);
  }

  for (const userId of createdUserIds) {
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch (err) {
      console.error('Cleanup error (Auth):', userId, err);
    }
  }
});

test('Live Billing & Payments ledger, RPCs, permissions, locking, concurrency, voiding, and tenant isolation', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { createShopCustomer } = await vite.ssrLoadModule(
      '/src/features/customers/services/customersApi.ts'
    );
    const { createShopAppliance } = await vite.ssrLoadModule(
      '/src/features/appliances/services/appliancesApi.ts'
    );
    const {
      transitionShopJobStatus,
      createShopServiceJob,
      fetchShopServiceJobs,
    } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );
    const { suspendShopStaff } = await vite.ssrLoadModule(
      '/src/features/technicians/services/techniciansApi.ts'
    );
    const {
      BillingApiError,
      fetchLiveBillingData,
      generatePaymentIdempotencyKey,
      recordShopPayment,
      upsertShopJobBill,
      voidShopPayment,
    } = await vite.ssrLoadModule(
      '/src/features/billing/services/billingApi.ts'
    );

    const todayBdt = getDhakaToday();
    const futureDate = getFutureDateIso();

    // 1. Seed Customer, Appliance & Service Jobs
    const cust = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Tasnim Akter Billing',
        phone: `0181${TS}01`,
        alternativePhone: '',
        address: 'Road 7, Dhanmondi',
        area: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );

    const applianceId = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceType: 'AC',
        brand: 'Daikin',
        model: 'FTKF50TV',
        serialNumber: 'DAI-BILL-01',
        purchaseDate: '2025-05-01',
        installationDate: '2025-05-02',
        warrantyStartDate: '2025-05-02',
        warrantyExpiryDate: '2027-05-02',
        installationAddress: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );

    const jobMain = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Repair',
        issueSummary: 'Cooling coil leak and gas refill',
        priority: 'Normal',
        scheduledDate: todayBdt,
        scheduledTime: '11:00',
        primaryTechnicianId: state.memberTechPermittedA,
        supportingTechnicianIds: [state.memberTechSuspendA],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    const jobOtherTech = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Checkup',
        issueSummary: 'Indoor fan rattle',
        priority: 'Normal',
        scheduledDate: todayBdt,
        scheduledTime: '14:00',
        primaryTechnicianId: state.memberTechRestrictedA,
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    const jobNoCharge = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Filter Maintenance',
        issueSummary: 'Warranty clean check (No Charge)',
        priority: 'Low',
        scheduledDate: todayBdt,
        scheduledTime: '16:00',
        primaryTechnicianId: state.memberTechPermittedA,
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    const jobCancelled = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Installation',
        issueSummary: 'Cancelled relocate job',
        priority: 'Low',
        scheduledDate: todayBdt,
        scheduledTime: '17:00',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      jobCancelled.jobId,
      'Cancelled',
      { reasonCode: 'Customer Cancelled', note: 'Owner cancelled before work' },
      state.ownerA.client
    );

    const jobAdvance = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Repair',
        issueSummary: 'PCB board advance check',
        priority: 'High',
        scheduledDate: todayBdt,
        scheduledTime: '18:00',
        primaryTechnicianId: state.memberTechPermittedA,
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    const jobConcurrent = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId,
        serviceType: 'Repair',
        issueSummary: 'Concurrent lock test job',
        priority: 'Normal',
        scheduledDate: todayBdt,
        scheduledTime: '19:00',
        primaryTechnicianId: state.memberTechPermittedA,
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    // 2. Owner creates Simple bill -> updates Detailed pre-payment bill -> locks after payment
    const simpleBill = await upsertShopJobBill(
      SHOP_A_ID,
      {
        jobId: jobMain.jobId,
        billType: 'simple',
        totalAmount: 3000,
      },
      state.ownerA.client
    );
    assert.equal(simpleBill.billType, 'simple');
    assert.equal(simpleBill.finalBill, 3000);
    assert.equal(simpleBill.dueAmount, 3000);
    assert.equal(simpleBill.jobPaymentStatus, 'Unpaid');

    // Manager updates pre-payment bill to detailed: 2200 + 800 - 500 = 2500
    const detailedBill = await upsertShopJobBill(
      SHOP_A_ID,
      {
        jobId: jobMain.jobId,
        billType: 'detailed',
        serviceCharge: 2200,
        partsCost: 800,
        fixedDiscount: 500,
      },
      state.managerA.client
    );
    assert.equal(detailedBill.billType, 'detailed');
    assert.equal(detailedBill.finalBill, 2500);
    assert.equal(detailedBill.dueAmount, 2500);

    // Technician cannot upsert bills
    await assert.rejects(
      () =>
        upsertShopJobBill(
          SHOP_A_ID,
          { jobId: jobOtherTech.jobId, billType: 'simple', totalAmount: 900 },
          state.techPermittedA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // No Charge bill = 0
    const noChargeBill = await upsertShopJobBill(
      SHOP_A_ID,
      { jobId: jobNoCharge.jobId, billType: 'simple', totalAmount: 0 },
      state.ownerA.client
    );
    assert.equal(noChargeBill.finalBill, 0);
    assert.equal(noChargeBill.jobPaymentStatus, 'No Charge');

    // Cancelled job bill blocked
    await assert.rejects(
      () =>
        upsertShopJobBill(
          SHOP_A_ID,
          { jobId: jobCancelled.jobId, billType: 'simple', totalAmount: 500 },
          state.ownerA.client
        ),
      (err) =>
        err instanceof BillingApiError && err.code === 'NO_CHARGE_OR_CANCELLED'
    );

    // 3. Payment validation: future date, digital without ref, No Charge, Cancelled
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 500,
            paymentMethod: 'Cash',
            paymentDate: futureDate,
            collectedByMemberId: state.memberOwnerA,
          },
          state.ownerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'FUTURE_DATE'
    );

    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 500,
            paymentMethod: 'bKash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberOwnerA,
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof BillingApiError && err.code === 'DIGITAL_REF_REQUIRED'
    );

    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobNoCharge.jobId,
            amount: 100,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberOwnerA,
          },
          state.ownerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'OVERPAYMENT'
    );

    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobCancelled.jobId,
            amount: 100,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberOwnerA,
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof BillingApiError && err.code === 'NO_CHARGE_OR_CANCELLED'
    );

    // 4. Technician Payment Collection Permissions & Restrictions
    // Permitted Tech 1 CAN collect Cash/bKash/Nagad on assigned jobMain
    const techPay1 = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobMain.jobId,
        amount: 1000,
        paymentMethod: 'bKash',
        paymentDate: '2026-01-15', // backdated allowed
        collectedByMemberId: state.memberTechPermittedA,
        transactionId: 'BK-TECH-1000',
      },
      state.techPermittedA.client
    );
    assert.equal(techPay1.amount, 1000);
    assert.equal(techPay1.dueAmount, 1500);
    assert.equal(techPay1.jobPaymentStatus, 'Partial');

    // Permitted Tech 1 CANNOT collect Rocket or Bank Transfer
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 200,
            paymentMethod: 'Rocket',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberTechPermittedA,
            transactionId: 'RCK-99',
          },
          state.techPermittedA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // Permitted Tech 1 CANNOT collect for an unassigned job
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobOtherTech.jobId,
            amount: 200,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberTechPermittedA,
          },
          state.techPermittedA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // Permitted Tech 1 CANNOT record payment attributing collector to Manager
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 200,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberManagerA,
          },
          state.techPermittedA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // Restricted Tech 2 (can_collect_payment = false) CANNOT collect even on assigned jobOtherTech
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobOtherTech.jobId,
            amount: 200,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberTechRestrictedA,
          },
          state.techRestrictedA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // Suspend Tech 3 (even with can_collect_payment = true) -> CANNOT collect on assigned jobMain
    await suspendShopStaff(
      SHOP_A_ID,
      state.memberTechSuspendA,
      'Suspended during billing test',
      state.ownerA.client
    );
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 200,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberTechSuspendA,
          },
          state.techToSuspendA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // After first payment, pre-payment bill update is locked (BILL_LOCKED)
    await assert.rejects(
      () =>
        upsertShopJobBill(
          SHOP_A_ID,
          { jobId: jobMain.jobId, billType: 'simple', totalAmount: 2900 },
          state.ownerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'BILL_LOCKED'
    );

    // 5. Technician RLS check: cannot view summaries, bills, or payments
    const techSnapshot = await fetchLiveBillingData(SHOP_A_ID, {
      client: state.techPermittedA.client,
      memberRole: 'technician',
    });
    assert.deepEqual(techSnapshot.summaries, []);
    assert.deepEqual(techSnapshot.bills, []);
    assert.deepEqual(techSnapshot.payments, []);

    const { data: techDirectSummaries } = await state.techPermittedA.client
      .from('v_job_financial_summary')
      .select('job_id')
      .eq('organization_id', SHOP_A_ID);
    assert.equal(techDirectSummaries?.length ?? 0, 0);

    const { data: techDirectPayments } = await state.techPermittedA.client
      .from('payments')
      .select('id')
      .eq('organization_id', SHOP_A_ID);
    assert.equal(techDirectPayments?.length ?? 0, 0);

    // 6. Idempotency replay & overpayment rejection & full settlement
    const idemKey = generatePaymentIdempotencyKey();
    const mgrPay = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobMain.jobId,
        amount: 1500,
        paymentMethod: 'Bank Transfer',
        paymentDate: todayBdt,
        collectedByMemberId: state.memberManagerA,
        referenceNote: 'DBBL Transfer #4488',
        idempotencyKey: idemKey,
      },
      state.managerA.client
    );
    assert.equal(mgrPay.dueAmount, 0);
    assert.equal(mgrPay.jobPaymentStatus, 'Paid');
    assert.equal(mgrPay.isDuplicateRetry, false);

    // Exact replay returns same payment without double charging
    const mgrReplay = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobMain.jobId,
        amount: 1500,
        paymentMethod: 'Bank Transfer',
        paymentDate: todayBdt,
        collectedByMemberId: state.memberManagerA,
        referenceNote: 'DBBL Transfer #4488',
        idempotencyKey: idemKey,
      },
      state.managerA.client
    );
    assert.equal(mgrReplay.paymentId, mgrPay.paymentId);
    assert.equal(mgrReplay.isDuplicateRetry, true);
    assert.equal(mgrReplay.netPaid, 2500);

    // Reusing same idempotency key with different payload throws DUPLICATE_IDEMPOTENCY
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 500,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberManagerA,
            idempotencyKey: idemKey,
          },
          state.managerA.client
        ),
      (err) =>
        err instanceof BillingApiError && err.code === 'DUPLICATE_IDEMPOTENCY'
    );

    // Overpayment against Paid job rejected
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobMain.jobId,
            amount: 1,
            paymentMethod: 'Cash',
            paymentDate: todayBdt,
            collectedByMemberId: state.memberOwnerA,
          },
          state.ownerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'OVERPAYMENT'
    );

    // 7. Void Payment: Manager blocked (Owner only); Owner voids -> ledger restores due & preserves immutable voided record
    await assert.rejects(
      () =>
        voidShopPayment(
          SHOP_A_ID,
          jobMain.jobId,
          mgrPay.paymentId,
          'Manager attempt',
          state.managerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    const voidRes = await voidShopPayment(
      SHOP_A_ID,
      jobMain.jobId,
      mgrPay.paymentId,
      'Wrong bank reference entered',
      state.ownerA.client
    );
    assert.equal(voidRes.totalPaid, 1000);
    assert.equal(voidRes.dueAmount, 1500);
    assert.equal(voidRes.jobPaymentStatus, 'Partial');

    // 8. Advance Payment before bill + subsequent bill creation backfills bill_id
    const advPay = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobAdvance.jobId,
        amount: 500,
        paymentMethod: 'Nagad',
        paymentDate: todayBdt,
        collectedByMemberId: state.memberOwnerA,
        referenceNote: 'Adv ref 01',
      },
      state.ownerA.client
    );
    assert.equal(advPay.billId, null);
    assert.equal(advPay.jobPaymentStatus, 'Advance Collected');

    const postAdvBill = await upsertShopJobBill(
      SHOP_A_ID,
      {
        jobId: jobAdvance.jobId,
        billType: 'simple',
        totalAmount: 1500,
      },
      state.ownerA.client
    );
    assert.equal(postAdvBill.totalPaid, 500);
    assert.equal(postAdvBill.dueAmount, 1000);
    assert.equal(postAdvBill.jobPaymentStatus, 'Partial');

    // 9. Concurrency test: 2 simultaneous full payments on jobConcurrent -> exactly 1 succeeds, 1 rejects with OVERPAYMENT
    await upsertShopJobBill(
      SHOP_A_ID,
      { jobId: jobConcurrent.jobId, billType: 'simple', totalAmount: 2000 },
      state.ownerA.client
    );
    const concurrentResults = await Promise.allSettled([
      recordShopPayment(
        SHOP_A_ID,
        {
          jobId: jobConcurrent.jobId,
          amount: 2000,
          paymentMethod: 'Cash',
          paymentDate: todayBdt,
          collectedByMemberId: state.memberOwnerA,
        },
        state.ownerA.client
      ),
      recordShopPayment(
        SHOP_A_ID,
        {
          jobId: jobConcurrent.jobId,
          amount: 2000,
          paymentMethod: 'Cash',
          paymentDate: todayBdt,
          collectedByMemberId: state.memberManagerA,
        },
        state.managerA.client
      ),
    ]);
    const fulfilledCount = concurrentResults.filter(
      (r) => r.status === 'fulfilled'
    ).length;
    const rejectedOverpayCount = concurrentResults.filter(
      (r) =>
        r.status === 'rejected' &&
        r.reason instanceof BillingApiError &&
        r.reason.code === 'OVERPAYMENT'
    ).length;
    assert.equal(fulfilledCount, 1);
    assert.equal(rejectedOverpayCount, 1);

    // 10. Manager snapshot & Service Jobs synchronization & Voided badge metadata
    const mgrSnapshot = await fetchLiveBillingData(SHOP_A_ID, {
      client: state.managerA.client,
      memberRole: 'manager',
    });
    const concurrentSummary = mgrSnapshot.summaries.find(
      (s) => s.job_id === jobConcurrent.jobId
    );
    assert.equal(concurrentSummary?.net_paid, 2000);
    assert.equal(concurrentSummary?.due_amount, 0);
    assert.equal(concurrentSummary?.job_payment_status, 'Paid');

    const voidedPaymentRow = mgrSnapshot.payments.find(
      (p) => p.id === mgrPay.paymentId
    );
    assert.equal(voidedPaymentRow?.status, 'Voided');
    assert.equal(voidedPaymentRow?.voidReason, 'Wrong bank reference entered');

    const syncedJobs = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.managerA.client,
      memberRole: 'manager',
    });
    const syncedMainJob = syncedJobs.find((j) => j.id === jobMain.jobId);
    assert.equal(syncedMainJob?.billAmount, 2500);
    assert.equal(syncedMainJob?.paidAmount, 1000);
    assert.equal(syncedMainJob?.paymentStatus, 'Partial');

    // 11. Cross-shop tenant isolation & direct write blocking
    const shopBSnapshot = await fetchLiveBillingData(SHOP_B_ID, {
      client: state.ownerB.client,
      memberRole: 'owner',
    });
    assert.equal(shopBSnapshot.bills.length, 0);
    assert.equal(shopBSnapshot.payments.length, 0);

    const shopBReadsShopA = await fetchLiveBillingData(SHOP_A_ID, {
      client: state.ownerB.client,
      memberRole: 'owner',
    });
    assert.equal(shopBReadsShopA.summaries.length, 0);
    assert.equal(shopBReadsShopA.bills.length, 0);
    assert.equal(shopBReadsShopA.payments.length, 0);

    await assert.rejects(
      () =>
        upsertShopJobBill(
          SHOP_A_ID,
          { jobId: jobOtherTech.jobId, billType: 'simple', totalAmount: 999 },
          state.ownerB.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    const { error: directBillErr } = await state.ownerA.client
      .from('job_bills')
      .insert({
        organization_id: SHOP_A_ID,
        job_id: jobOtherTech.jobId,
        bill_type: 'simple',
        total_amount: 500,
        final_bill: 500,
        created_by_member_id: state.memberOwnerA,
        updated_by_member_id: state.memberOwnerA,
      });
    assert.ok(directBillErr);

    const { error: directPayErr } = await state.ownerA.client
      .from('payments')
      .insert({
        organization_id: SHOP_A_ID,
        job_id: jobMain.jobId,
        amount: 100,
        payment_method: 'Cash',
        payment_date: todayBdt,
        collected_by_member_id: state.memberOwnerA,
        recorded_by_member_id: state.memberOwnerA,
        idempotency_key: 'bypass-key',
      });
    assert.ok(directPayErr);

    const { error: directDeletePayErr } = await state.ownerA.client
      .from('payments')
      .delete()
      .eq('id', techPay1.paymentId);
    assert.ok(directDeletePayErr);

    // 12. Verify audit logs recorded
    const auditActionsRaw = psqlExec(`
      SELECT string_agg(DISTINCT action, ',')
      FROM public.audit_logs
      WHERE organization_id = '${SHOP_A_ID}'
        AND entity_type IN ('job_bill', 'payment');
    `);
    const actions = new Set(auditActionsRaw.split(','));
    for (const expectedAction of [
      'job_bill_created',
      'job_bill_updated',
      'payment_recorded',
      'payment_voided',
    ]) {
      assert.ok(
        actions.has(expectedAction),
        `Missing audit log action: ${expectedAction} (found: ${auditActionsRaw})`
      );
    }
  } finally {
    await vite.close();
  }
});
