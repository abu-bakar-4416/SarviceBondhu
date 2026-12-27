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

const TEST_PASSWORD = 'HistoryLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-4444-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-4444-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: {
    phone: `+880131${TS}11`,
    local: `0131${TS}11`,
    name: 'History Shop A Owner',
  },
  managerA: {
    phone: `+880132${TS}22`,
    local: `0132${TS}22`,
    name: 'History Shop A Manager',
  },
  tech1A: {
    phone: `+880133${TS}33`,
    local: `0133${TS}33`,
    name: 'History Shop A Tech 1',
  },
  tech2A: {
    phone: `+880134${TS}44`,
    local: `0134${TS}44`,
    name: 'History Shop A Tech 2',
  },
  ownerB: {
    phone: `+880135${TS}55`,
    local: `0135${TS}55`,
    name: 'History Shop B Owner',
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
  const tech1A = await createAndSignInTestUser(admin, USERS.tech1A);
  const tech2A = await createAndSignInTestUser(admin, USERS.tech2A);
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-4444-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-4444-4aaa-8aaa-0000002${TS}`;
  const memberTech1A = `33333333-4444-4aaa-8aaa-0000003${TS}`;
  const memberTech2A = `44444444-4444-4aaa-8aaa-0000004${TS}`;
  const memberOwnerB = `55555555-4444-4bbb-8bbb-0000005${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'History Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'History Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', false, '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', false, '${USERS.managerA.name}', NULL),
      ('${memberTech1A}', '${SHOP_A_ID}', '${tech1A.userId}', 'technician', 'active', true, '${USERS.tech1A.name}', ARRAY['AC', 'IPS']),
      ('${memberTech2A}', '${SHOP_A_ID}', '${tech2A.userId}', 'technician', 'active', false, '${USERS.tech2A.name}', ARRAY['Refrigerator']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', false, '${USERS.ownerB.name}', NULL);
  `);

  state = {
    ownerA,
    managerA,
    tech1A,
    tech2A,
    ownerB,
    memberOwnerA,
    memberManagerA,
    memberTech1A,
    memberTech2A,
    memberOwnerB,
  };
});

after(async () => {
  try {
    psqlExec(`
      BEGIN;
      ALTER TABLE public.payments DISABLE TRIGGER trg_payments_prevent_hard_delete;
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

      DELETE FROM public.payments WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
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
        'History Shop A Owner',
        'History Shop A Manager',
        'History Shop A Tech 1',
        'History Shop A Tech 2',
        'History Shop B Owner'
      );

      ALTER TABLE public.payments ENABLE TRIGGER trg_payments_prevent_hard_delete;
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

test('Live Service History derives accurately from service_jobs with scheduledDate order, RLS scoping, audit permissions, and archived customer handling', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const {
      createShopCustomer,
      fetchShopCustomers,
      toggleShopCustomerStatus,
    } = await vite.ssrLoadModule(
      '/src/features/customers/services/customersApi.ts'
    );
    const { createShopAppliance, fetchShopAppliances } = await vite.ssrLoadModule(
      '/src/features/appliances/services/appliancesApi.ts'
    );
    const {
      addShopJobWorkNote,
      createShopServiceJob,
      fetchShopServiceJobs,
      fetchShopTechniciansForJobs,
      transitionShopJobStatus,
    } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );
    const { recordShopPayment, upsertShopJobBill } = await vite.ssrLoadModule(
      '/src/features/billing/services/billingApi.ts'
    );

    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    // 1. Seed customers (1 active, 1 later archived) + appliances
    const cust1 = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Shafiqul History Customer',
        phone: `0191${TS}01`,
        alternativePhone: '',
        address: 'House 5, Road 2, Dhanmondi',
        area: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const cust2ArchivedAfter = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Rafiq Archived After Job',
        phone: `0191${TS}02`,
        alternativePhone: '',
        address: 'Road 11, Mirpur',
        area: 'Mirpur',
        notes: '',
      },
      state.ownerA.client
    );

    const app1 = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceType: 'AC',
        brand: 'General',
        model: 'ASGA18',
        serialNumber: 'GEN-HIST-1',
        purchaseDate: '2025-05-01',
        installationDate: '2025-05-02',
        warrantyStartDate: '2025-05-02',
        warrantyExpiryDate: '2027-05-02',
        installationAddress: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const app2 = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust2ArchivedAfter.customerId,
        applianceType: 'Refrigerator',
        brand: 'Samsung',
        model: 'RT34',
        serialNumber: 'SAM-HIST-2',
        purchaseDate: '2025-04-01',
        installationDate: '2025-04-02',
        warrantyStartDate: '2025-04-02',
        warrantyExpiryDate: '2027-04-02',
        installationAddress: 'Mirpur',
        notes: '',
      },
      state.ownerA.client
    );

    // 2. Seed 3 jobs across scheduledDates & assignments:
    // Job 1 (older scheduledDate): Tech 1 only, Completed + Paid
    const job1 = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceId: app1,
        serviceType: 'Repair',
        issueSummary: 'Capacitor replacement completed',
        priority: 'Normal',
        scheduledDate: '2026-12-10',
        scheduledTime: '10:00',
        primaryTechnicianId: state.memberTech1A,
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: 'Initial inspection note',
      },
      state.ownerA.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      job1.jobId,
      'In Progress',
      undefined,
      state.tech1A.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      job1.jobId,
      'Completed',
      undefined,
      state.tech1A.client
    );
    await upsertShopJobBill(
      SHOP_A_ID,
      { jobId: job1.jobId, billType: 'simple', totalAmount: 1800 },
      state.ownerA.client
    );
    await recordShopPayment(
      SHOP_A_ID,
      {
        jobId: job1.jobId,
        amount: 1800,
        paymentMethod: 'Cash',
        paymentDate: todayStr,
        collectedByMemberId: state.memberOwnerA,
      },
      state.ownerA.client
    );

    // Job 2 (newer scheduledDate): Tech 2 primary, Tech 1 supporting, work note added, On Hold + customer archived afterward
    const job2 = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust2ArchivedAfter.customerId,
        applianceId: app2,
        serviceType: 'Checkup',
        issueSummary: 'Thermostat ice buildup check',
        priority: 'Urgent',
        scheduledDate: '2026-12-22',
        scheduledTime: '14:00',
        primaryTechnicianId: state.memberTech2A,
        supportingTechnicianIds: [state.memberTech1A],
        estimatedCharge: '',
        notes: '',
      },
      state.managerA.client
    );
    await addShopJobWorkNote(
      SHOP_A_ID,
      job2.jobId,
      'Ordered replacement thermostat sensor.',
      state.tech2A.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      job2.jobId,
      'On Hold',
      { reasonCode: 'Waiting for Parts', note: 'Thermostat sensor on order' },
      state.managerA.client
    );

    // Archive Customer 2 AFTER Job 2 created -> Job 2 historical reference must still resolve safely
    await toggleShopCustomerStatus(
      SHOP_A_ID,
      cust2ArchivedAfter.customerId,
      'archived',
      'Customer moved',
      state.ownerA.client
    );

    // Job 3 (middle scheduledDate): Unassigned Pending -> Cancelled
    const job3Cancelled = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceId: app1,
        serviceType: 'Installation',
        issueSummary: 'Cancelled second AC bracket mount',
        priority: 'Low',
        scheduledDate: '2026-12-15',
        scheduledTime: '16:00',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );
    await transitionShopJobStatus(
      SHOP_A_ID,
      job3Cancelled.jobId,
      'Cancelled',
      { reasonCode: 'Customer Cancelled', note: 'Postponed indefinitely' },
      state.ownerA.client
    );

    // 3. Owner & Manager derived Service History checks
    const [ownerJobs, ownerCustomers, ownerAppliances, ownerTechs] =
      await Promise.all([
        fetchShopServiceJobs(SHOP_A_ID, {
          client: state.ownerA.client,
          memberRole: 'owner',
        }),
        fetchShopCustomers(SHOP_A_ID, {
          client: state.ownerA.client,
          memberRole: 'owner',
        }),
        fetchShopAppliances(SHOP_A_ID, {
          client: state.ownerA.client,
          memberRole: 'owner',
        }),
        fetchShopTechniciansForJobs(SHOP_A_ID, {
          client: state.ownerA.client,
        }),
      ]);

    assert.equal(ownerJobs.length, 3);
    assert.equal(ownerTechs.length, 2);

    const sortedByScheduled = [...ownerJobs].sort((a, b) => {
      const dateCmp = b.scheduledDate.localeCompare(a.scheduledDate);
      return dateCmp !== 0 ? dateCmp : b.jobNumber.localeCompare(a.jobNumber);
    });
    assert.deepEqual(
      sortedByScheduled.map((j) => j.id),
      [job2.jobId, job3Cancelled.jobId, job1.jobId]
    );

    const ownerJob1 = ownerJobs.find((j) => j.id === job1.jobId);
    const ownerJob2 = ownerJobs.find((j) => j.id === job2.jobId);
    const archivedCustomerInLive = ownerCustomers.find(
      (c) => c.id === cust2ArchivedAfter.customerId
    );
    assert.equal(archivedCustomerInLive?.status, 'Archived');
    assert.equal(
      ownerAppliances.some((a) => a.id === app2),
      true
    );
    assert.equal(ownerJob1?.billAmount, 1800);
    assert.equal(ownerJob1?.paidAmount, 1800);
    assert.equal(ownerJob1?.paymentStatus, 'Paid');
    assert.ok((ownerJob1?.statusHistory.length ?? 0) >= 3);
    assert.ok((ownerJob1?.assignmentHistory.length ?? 0) >= 1);
    assert.equal(ownerJob2?.workNotes.length, 1);

    const mgrJobs = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.managerA.client,
      memberRole: 'manager',
    });
    assert.equal(mgrJobs.length, 3);

    // 4. Technician RLS Scoping & Audit/Financial Isolation:
    // Tech 2 is assigned ONLY to Job 2 -> must NOT see Job 1, Job 3, Customer 1, assignmentHistory, or financial summaries
    const [tech2Jobs, tech2Customers, tech2Appliances] = await Promise.all([
      fetchShopServiceJobs(SHOP_A_ID, {
        client: state.tech2A.client,
        memberRole: 'technician',
      }),
      fetchShopCustomers(SHOP_A_ID, {
        client: state.tech2A.client,
        memberRole: 'technician',
      }),
      fetchShopAppliances(SHOP_A_ID, {
        client: state.tech2A.client,
        memberRole: 'technician',
      }),
    ]);

    assert.deepEqual(
      tech2Jobs.map((j) => j.id),
      [job2.jobId]
    );
    assert.deepEqual(tech2Jobs[0].assignmentHistory, []);
    assert.equal(tech2Jobs[0].billAmount, 0);
    assert.equal(tech2Jobs[0].paidAmount, 0);
    assert.ok((tech2Jobs[0].statusHistory.length ?? 0) >= 1);
    assert.equal(
      tech2Customers.some((c) => c.id === cust1.customerId),
      false
    );
    assert.equal(
      tech2Customers.some((c) => c.id === cust2ArchivedAfter.customerId),
      true
    );
    assert.equal(
      tech2Appliances.some((a) => a.id === app1),
      false
    );

    // Direct RLS verification for Tech 2 against job_technician_history, audit_logs, and v_job_financial_summary
    const [{ data: tech2Jth }, { data: tech2Audit }, { data: tech2Fin }] =
      await Promise.all([
        state.tech2A.client
          .from('job_technician_history')
          .select('id')
          .eq('organization_id', SHOP_A_ID),
        state.tech2A.client
          .from('audit_logs')
          .select('id')
          .eq('organization_id', SHOP_A_ID),
        state.tech2A.client
          .from('v_job_financial_summary')
          .select('job_id')
          .eq('organization_id', SHOP_A_ID),
      ]);
    assert.equal(tech2Jth?.length ?? 0, 0);
    assert.equal(tech2Audit?.length ?? 0, 0);
    assert.equal(tech2Fin?.length ?? 0, 0);

    // 5. Cross-organization tenant isolation: Shop B Owner sees zero Shop A history/statusHistory/notes/customers
    const [shopBReadsShopA, shopBJobs, shopBStatusHist, shopBWorkNotes] =
      await Promise.all([
        fetchShopServiceJobs(SHOP_A_ID, {
          client: state.ownerB.client,
          memberRole: 'owner',
        }),
        fetchShopServiceJobs(SHOP_B_ID, {
          client: state.ownerB.client,
          memberRole: 'owner',
        }),
        state.ownerB.client
          .from('job_status_history')
          .select('id')
          .eq('organization_id', SHOP_A_ID),
        state.ownerB.client
          .from('job_work_notes')
          .select('id')
          .eq('organization_id', SHOP_A_ID),
      ]);
    assert.equal(shopBReadsShopA.length, 0);
    assert.equal(shopBJobs.length, 0);
    assert.equal(shopBStatusHist.data?.length ?? 0, 0);
    assert.equal(shopBWorkNotes.data?.length ?? 0, 0);
  } finally {
    await vite.close();
  }
});
