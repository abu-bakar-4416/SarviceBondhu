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

const TEST_PASSWORD = 'FullIntegTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-0000-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-0000-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880171${TS}11`, local: `0171${TS}11`, name: 'Full Shop A Owner' },
  managerA: { phone: `+880172${TS}22`, local: `0172${TS}22`, name: 'Full Shop A Manager' },
  primaryTechA: { phone: `+880173${TS}33`, local: `0173${TS}33`, name: 'Full Shop A Primary Tech' },
  supportingTechA: { phone: `+880174${TS}44`, local: `0174${TS}44`, name: 'Full Shop A Supporting Tech' },
  ownerB: { phone: `+880175${TS}55`, local: `0175${TS}55`, name: 'Full Shop B Owner' },
  superAdmin: { phone: `+880176${TS}66`, local: `0176${TS}66`, name: 'Full Super Admin' },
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

async function createAndSignIn(admin, spec, isSuperAdmin = false) {
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    phone: spec.phone,
    password: TEST_PASSWORD,
    phone_confirm: true,
    user_metadata: { full_name: spec.name },
  });
  if (createErr || !created?.user) throw createErr ?? new Error('Create auth user failed');
  createdUserIds.push(created.user.id);

  psqlExec(`
    INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at, is_platform_super_admin)
    VALUES ('${created.user.id}', '${spec.local}', '${spec.name}', 'active', now(), ${isSuperAdmin ? 'true' : 'false'});
  `);

  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signedIn, error: signInErr } = await anon.auth.signInWithPassword({
    phone: spec.phone,
    password: TEST_PASSWORD,
  });
  if (signInErr || !signedIn.session?.access_token) throw signInErr ?? new Error('Sign in failed');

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

  const ownerA = await createAndSignIn(admin, USERS.ownerA);
  const managerA = await createAndSignIn(admin, USERS.managerA);
  const primaryTechA = await createAndSignIn(admin, USERS.primaryTechA);
  const supportingTechA = await createAndSignIn(admin, USERS.supportingTechA);
  const ownerB = await createAndSignIn(admin, USERS.ownerB);
  const superAdmin = await createAndSignIn(admin, USERS.superAdmin, true);

  const memberOwnerA = `11111111-0000-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-0000-4aaa-8aaa-0000002${TS}`;
  const memberPrimaryTechA = `33333333-0000-4aaa-8aaa-0000003${TS}`;
  const memberSupportingTechA = `44444444-0000-4aaa-8aaa-0000004${TS}`;
  const memberOwnerB = `55555555-0000-4bbb-8bbb-0000005${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, address, invoice_footer_note, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Integration Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'Road 1, Dhanmondi', 'Initial Note', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Integration Shop B', '${USERS.ownerB.local}', 'Mirpur', 'Road 2, Mirpur', 'Shop B Note', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES ('${SHOP_A_ID}', 0), ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', false, '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', false, '${USERS.managerA.name}', NULL),
      ('${memberPrimaryTechA}', '${SHOP_A_ID}', '${primaryTechA.userId}', 'technician', 'active', true, '${USERS.primaryTechA.name}', ARRAY['AC']),
      ('${memberSupportingTechA}', '${SHOP_A_ID}', '${supportingTechA.userId}', 'technician', 'active', false, '${USERS.supportingTechA.name}', ARRAY['AC']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', false, '${USERS.ownerB.name}', NULL);
  `);

  state = {
    ownerA,
    managerA,
    primaryTechA,
    supportingTechA,
    ownerB,
    superAdmin,
    memberOwnerA,
    memberManagerA,
    memberPrimaryTechA,
    memberSupportingTechA,
    memberOwnerB,
  };
});

after(async () => {
  try {
    psqlExec(`
      BEGIN;
      ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.support_access_sessions DISABLE TRIGGER trg_support_sessions_prevent_hard_delete;
      ALTER TABLE public.payments DISABLE TRIGGER trg_payments_prevent_hard_delete;
      ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.job_work_notes DISABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

      DELETE FROM public.audit_logs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.support_access_sessions WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.payments WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_bills WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_work_notes WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technician_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_status_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technicians WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.service_jobs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.appliances WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.customers WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_counters WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_members WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organizations WHERE id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.users WHERE id IN (${createdUserIds.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'"});

      ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.support_access_sessions ENABLE TRIGGER trg_support_sessions_prevent_hard_delete;
      ALTER TABLE public.payments ENABLE TRIGGER trg_payments_prevent_hard_delete;
      ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.job_work_notes ENABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.organization_counters ENABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members ENABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations ENABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users ENABLE TRIGGER trg_users_prevent_hard_delete;
      COMMIT;
    `);
  } catch (err) {
    console.error('Cleanup error:', err);
  }

  for (const uid of createdUserIds) {
    try {
      await admin.auth.admin.deleteUser(uid);
    } catch (err) {
      console.error('Auth delete error:', uid, err);
    }
  }
});

test('Full cross-module E2E: Customer -> Appliance -> Job -> Technicians -> Work Notes -> Bill -> Partial & Full Payment -> Void -> History -> Settings -> Multi-Tenant Security', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const {
      createShopCustomer,
      fetchShopCustomers,
    } = await vite.ssrLoadModule('/src/features/customers/services/customersApi.ts');
    const {
      createShopAppliance,
      fetchShopAppliances,
    } = await vite.ssrLoadModule('/src/features/appliances/services/appliancesApi.ts');
    const {
      addShopJobWorkNote,
      assignShopJobTechnicians,
      createShopServiceJob,
      fetchShopServiceJobs,
      ServiceJobsApiError,
      transitionShopJobStatus,
    } = await vite.ssrLoadModule('/src/features/service-jobs/services/serviceJobsApi.ts');
    const {
      BillingApiError,
      fetchLiveBillingData,
      recordShopPayment,
      upsertShopJobBill,
      voidShopPayment,
    } = await vite.ssrLoadModule('/src/features/billing/services/billingApi.ts');
    const {
      fetchLiveOrganizationProfile,
      reviewSupportAccessSession,
      revokeSupportAccessSession,
      SettingsApiError,
      updateLiveOrganizationProfile,
    } = await vite.ssrLoadModule('/src/features/settings/services/settingsApi.ts');

    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    // 1. Customer -> Appliance -> Service Job
    const custA = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Mahfuzul Haque E2E',
        phone: `0185${TS}01`,
        alternativePhone: '',
        address: 'Plot 12, Road 6, Dhanmondi',
        area: 'Dhanmondi',
        notes: 'Full flow customer',
      },
      state.ownerA.client
    );
    const customersAfterCreate = await fetchShopCustomers(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    assert.ok(customersAfterCreate.some((c) => c.id === custA.customerId));

    const appA = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: custA.customerId,
        applianceType: 'AC',
        brand: 'Daikin',
        model: 'FTKF60',
        serialNumber: 'DK-FULL-01',
        purchaseDate: '2025-05-01',
        installationDate: '2025-05-02',
        warrantyStartDate: '2025-05-02',
        warrantyExpiryDate: '2027-05-02',
        installationAddress: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const appsAfterCreate = await fetchShopAppliances(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    assert.ok(appsAfterCreate.some((a) => a.id === appA && a.customerId === custA.customerId));

    // Create Pending Job -> Assign Primary & Supporting Technicians -> Status & Work Note
    const jobA = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: custA.customerId,
        applianceId: appA,
        serviceType: 'Repair',
        issueSummary: 'Full cycle refrigerant recharge',
        priority: 'Urgent',
        scheduledDate: todayStr,
        scheduledTime: '11:30',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );
    assert.equal(jobA.status, 'Pending');

    await assignShopJobTechnicians(
      SHOP_A_ID,
      jobA.jobId,
      state.memberPrimaryTechA,
      [state.memberSupportingTechA],
      'Assigned full crew',
      state.managerA.client
    );

    // Supporting Tech adds work note, CANNOT transition status
    await addShopJobWorkNote(
      SHOP_A_ID,
      jobA.jobId,
      'Vacuum pump pressure checked at 500 microns.',
      state.supportingTechA.client
    );
    await assert.rejects(
      () =>
        transitionShopJobStatus(
          SHOP_A_ID,
          jobA.jobId,
          'In Progress',
          undefined,
          state.supportingTechA.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );

    // Primary Tech transitions Assigned -> In Progress -> Completed
    await transitionShopJobStatus(
      SHOP_A_ID,
      jobA.jobId,
      'In Progress',
      undefined,
      state.primaryTechA.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      jobA.jobId,
      'Completed',
      undefined,
      state.primaryTechA.client
    );

    // 2. Detailed Bill (2000 + 500 - 200 = 2300) -> Partial Payment -> Remaining Due -> Full Settlement
    const billRes = await upsertShopJobBill(
      SHOP_A_ID,
      {
        jobId: jobA.jobId,
        billType: 'detailed',
        serviceCharge: 2000,
        partsCost: 500,
        fixedDiscount: 200,
      },
      state.managerA.client
    );
    assert.equal(billRes.finalBill, 2300);
    assert.equal(billRes.dueAmount, 2300);

    // Primary Tech (canCollectPayment = true) collects ৳1,000 bKash
    const pay1 = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobA.jobId,
        amount: 1000,
        paymentMethod: 'bKash',
        paymentDate: todayStr,
        collectedByMemberId: state.memberPrimaryTechA,
        transactionId: 'BK-FULL-1000',
      },
      state.primaryTechA.client
    );
    assert.equal(pay1.dueAmount, 1300);
    assert.equal(pay1.jobPaymentStatus, 'Partial');

    // Supporting Tech (canCollectPayment = false) blocked from collecting
    await assert.rejects(
      () =>
        recordShopPayment(
          SHOP_A_ID,
          {
            jobId: jobA.jobId,
            amount: 500,
            paymentMethod: 'Cash',
            paymentDate: todayStr,
            collectedByMemberId: state.memberSupportingTechA,
          },
          state.supportingTechA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );

    // Owner records remaining ৳1,300 -> Full settlement
    const pay2 = await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: jobA.jobId,
        amount: 1300,
        paymentMethod: 'Cash',
        paymentDate: todayStr,
        collectedByMemberId: state.memberOwnerA,
      },
      state.ownerA.client
    );
    assert.equal(pay2.dueAmount, 0);
    assert.equal(pay2.netPaid, 2300);
    assert.equal(pay2.jobPaymentStatus, 'Paid');

    // 3. Synchronized Customer / Appliance / Service Jobs / Billing / Service History consistency
    const [jobsOwner, billingOwner, customersSynced] = await Promise.all([
      fetchShopServiceJobs(SHOP_A_ID, {
        client: state.ownerA.client,
        memberRole: 'owner',
      }),
      fetchLiveBillingData(SHOP_A_ID, {
        client: state.ownerA.client,
        memberRole: 'owner',
      }),
      fetchShopCustomers(SHOP_A_ID, {
        client: state.ownerA.client,
        memberRole: 'owner',
      }),
    ]);

    const syncedJob = jobsOwner.find((j) => j.id === jobA.jobId);
    assert.equal(syncedJob?.status, 'Completed');
    assert.equal(syncedJob?.billAmount, 2300);
    assert.equal(syncedJob?.paidAmount, 2300);
    assert.equal(syncedJob?.paymentStatus, 'Paid');
    assert.equal(syncedJob?.workNotes.length, 1);
    assert.ok((syncedJob?.statusHistory.length ?? 0) >= 3);
    assert.ok((syncedJob?.assignmentHistory.length ?? 0) >= 2);
    assert.equal(billingOwner.payments.filter((p) => p.jobId === jobA.jobId).length, 2);
    assert.equal(
      customersSynced.find((c) => c.id === custA.customerId)?.totalJobs,
      1
    );

    // Manager CANNOT void payment; Owner voids pay2 -> due restores to 1300 & syncs everywhere
    await assert.rejects(
      () =>
        voidShopPayment(
          SHOP_A_ID,
          jobA.jobId,
          pay2.paymentId,
          'Manager attempt',
          state.managerA.client
        ),
      (err) => err instanceof BillingApiError && err.code === 'UNAUTHORIZED'
    );
    const voidRes = await voidShopPayment(
      SHOP_A_ID,
      jobA.jobId,
      pay2.paymentId,
      'Owner test void',
      state.ownerA.client
    );
    assert.equal(voidRes.dueAmount, 1300);

    // 4. Settings Profile + Support Access + Cross-Shop Security Isolation
    await updateLiveOrganizationProfile(
      SHOP_A_ID,
      {
        shopName: 'Integration Master Care',
        phone: `0171${TS}11`,
        area: 'Gulshan',
        address: 'Road 44, Gulshan 2',
        invoiceFooterNote: 'Full warranty active',
      },
      state.ownerA.client
    );
    const orgAfter = await fetchLiveOrganizationProfile(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(orgAfter.shopName, 'Integration Master Care');

    // Cross-shop isolation checks
    const custB = await createShopCustomer(
      SHOP_B_ID,
      {
        name: 'Shop B Customer',
        phone: `0189${TS}99`,
        alternativePhone: '',
        address: 'Mirpur',
        area: 'Mirpur',
        notes: '',
      },
      state.ownerB.client
    );
    await assert.rejects(() =>
      createShopAppliance(
        SHOP_A_ID,
        {
          customerId: custB.customerId,
          applianceType: 'AC',
          brand: 'Gree',
          model: 'G1',
          serialNumber: 'X1',
          purchaseDate: '2025-01-01',
          installationDate: '2025-01-01',
          warrantyStartDate: '2025-01-01',
          warrantyExpiryDate: '2026-01-01',
          installationAddress: 'Mirpur',
          notes: '',
        },
        state.ownerA.client
      )
    );
    await assert.rejects(
      () =>
        updateLiveOrganizationProfile(
          SHOP_A_ID,
          {
            shopName: 'Cross Shop Hijack',
            phone: USERS.ownerB.local,
            area: 'Mirpur',
            address: 'Road 1',
            invoiceFooterNote: '',
          },
          state.ownerB.client
        ),
      (err) => err instanceof SettingsApiError && err.code === 'UNAUTHORIZED'
    );

    // Super Admin support access end-to-end
    const { data: supId } = await state.superAdmin.client.rpc('rpc_request_support_access', {
      p_organization_id: SHOP_A_ID,
      p_reason: 'Full E2E check',
    });
    await reviewSupportAccessSession(
      SHOP_A_ID,
      supId,
      { approve: true, durationMinutes: 60 },
      state.ownerA.client
    );
    const { data: supReadOk } = await state.superAdmin.client.rpc('rpc_audited_support_read', {
      p_organization_id: SHOP_A_ID,
      p_entity: 'service_jobs',
    });
    assert.equal(supReadOk?.allowed, true);
    await revokeSupportAccessSession(
      SHOP_A_ID,
      supId,
      'Closing E2E session',
      state.ownerA.client
    );
    const { data: supReadRevoked } = await state.superAdmin.client.rpc(
      'rpc_audited_support_read',
      { p_organization_id: SHOP_A_ID, p_entity: 'service_jobs' }
    );
    assert.equal(supReadRevoked?.allowed, false);
  } finally {
    await vite.close();
  }
});
