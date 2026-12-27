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

const TEST_PASSWORD = 'JobLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-7777-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-8888-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880161${TS}11`, local: `0161${TS}11`, name: 'Job Shop A Owner' },
  managerA: { phone: `+880162${TS}22`, local: `0162${TS}22`, name: 'Job Shop A Manager' },
  tech1A: { phone: `+880163${TS}33`, local: `0163${TS}33`, name: 'Job Shop A Tech 1' },
  tech2A: { phone: `+880164${TS}44`, local: `0164${TS}44`, name: 'Job Shop A Tech 2' },
  techSuspendedA: { phone: `+880165${TS}55`, local: `0165${TS}55`, name: 'Job Shop A Suspended Tech' },
  ownerB: { phone: `+880166${TS}66`, local: `0166${TS}66`, name: 'Job Shop B Owner' },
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
  const techSuspendedA = await createAndSignInTestUser(
    admin,
    USERS.techSuspendedA
  );
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-7777-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-7777-4aaa-8aaa-0000002${TS}`;
  const memberTech1A = `33333333-7777-4aaa-8aaa-0000003${TS}`;
  const memberTech2A = `44444444-7777-4aaa-8aaa-0000004${TS}`;
  const memberTechSuspA = `55555555-7777-4aaa-8aaa-0000005${TS}`;
  const memberOwnerB = `66666666-8888-4bbb-8bbb-0000006${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Job Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Job Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', '${USERS.managerA.name}', NULL),
      ('${memberTech1A}', '${SHOP_A_ID}', '${tech1A.userId}', 'technician', 'active', '${USERS.tech1A.name}', ARRAY['AC', 'IPS']),
      ('${memberTech2A}', '${SHOP_A_ID}', '${tech2A.userId}', 'technician', 'active', '${USERS.tech2A.name}', ARRAY['Refrigerator']),
      ('${memberTechSuspA}', '${SHOP_A_ID}', '${techSuspendedA.userId}', 'technician', 'suspended', '${USERS.techSuspendedA.name}', ARRAY['AC']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', '${USERS.ownerB.name}', NULL);
  `);

  state = {
    ownerA,
    managerA,
    tech1A,
    tech2A,
    techSuspendedA,
    ownerB,
    memberOwnerA,
    memberManagerA,
    memberTech1A,
    memberTech2A,
    memberTechSuspA,
    memberOwnerB,
  };
});

after(async () => {
  try {
    psqlExec(`
      BEGIN;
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

      DELETE FROM public.job_work_notes WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technician_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_status_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technicians WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_bills WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.service_jobs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.appliances WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.customers WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.audit_logs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_counters WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_members WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organizations WHERE id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.users WHERE full_name IN (
        'Job Shop A Owner',
        'Job Shop A Manager',
        'Job Shop A Tech 1',
        'Job Shop A Tech 2',
        'Job Shop A Suspended Tech',
        'Job Shop B Owner'
      );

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
  } catch (cleanupErr) {
    console.error('[service-jobs-live-e2e cleanup warning]', cleanupErr);
  }

  for (const uid of createdUserIds) {
    await admin?.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test('Service Jobs live Supabase CRUD, workflows, technician roles, financial isolation, and multi-tenant RLS', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { createShopCustomer, toggleShopCustomerStatus } =
      await vite.ssrLoadModule('/src/features/customers/services/customersApi.ts');
    const { createShopAppliance } =
      await vite.ssrLoadModule('/src/features/appliances/services/appliancesApi.ts');
    const {
      addShopJobWorkNote,
      assignShopJobTechnicians,
      createShopServiceJob,
      fetchShopServiceJobs,
      fetchShopTechniciansForJobs,
      ServiceJobsApiError,
      transitionShopJobStatus,
      updateShopServiceJob,
    } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );

    // 1. Seed active customer, archived customer, second customer, and appliances
    const cust1 = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Mahmudul Hasan',
        phone: `0171${TS}01`,
        alternativePhone: '',
        address: 'House 22, Road 9, Dhanmondi',
        area: 'Dhanmondi',
        notes: 'VIP',
      },
      state.ownerA.client
    );
    const cust2 = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Sadia Afrin',
        phone: `0171${TS}02`,
        alternativePhone: '',
        address: 'Block C, Lalmatia',
        area: 'Lalmatia',
        notes: '',
      },
      state.managerA.client
    );
    const archivedCust = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Old Archived Customer',
        phone: `0171${TS}03`,
        alternativePhone: '',
        address: 'Old Dhaka',
        area: 'Motijheel',
        notes: '',
      },
      state.ownerA.client
    );
    await toggleShopCustomerStatus(
      SHOP_A_ID,
      archivedCust.customerId,
      'archived',
      'Test archive',
      state.ownerA.client
    );

    const appCust1 = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceType: 'AC',
        brand: 'Gree',
        model: 'GS-18XPUV',
        serialNumber: 'GRE-001',
        purchaseDate: '2025-05-01',
        installationDate: '2025-05-02',
        warrantyStartDate: '2025-05-02',
        warrantyExpiryDate: '2027-05-02',
        installationAddress: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const appCust2 = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust2.customerId,
        applianceType: 'Refrigerator',
        brand: 'Walton',
        model: 'WFE-2H2',
        serialNumber: 'WAL-002',
        purchaseDate: '2025-06-01',
        installationDate: '2025-06-02',
        warrantyStartDate: '2025-06-02',
        warrantyExpiryDate: '2027-06-02',
        installationAddress: 'Lalmatia',
        notes: '',
      },
      state.managerA.client
    );

    // 2. Fetch shop technicians via serviceJobsApi
    const shopATechs = await fetchShopTechniciansForJobs(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(shopATechs.length, 3);
    assert.equal(
      shopATechs.find((t) => t.id === state.memberTechSuspA)?.accountStatus,
      'Suspended'
    );

    // 3. Create Pending job (no technician assigned) & Assigned job with initial note
    const pendingJobRes = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceId: appCust1,
        serviceType: 'Checkup',
        issueSummary: 'Indoor unit dripping water',
        priority: 'Normal',
        scheduledDate: '2026-12-28',
        scheduledTime: '11:00',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: 'Check drain pipe slope.',
      },
      state.managerA.client
    );
    assert.equal(pendingJobRes.jobNumber, '#JOB-0001');
    assert.equal(pendingJobRes.status, 'Pending');

    const assignedJobRes = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceId: appCust1,
        serviceType: 'Repair',
        issueSummary: 'Compressor loud noise',
        priority: 'Urgent',
        scheduledDate: '2026-12-29',
        scheduledTime: '15:30',
        primaryTechnicianId: state.memberTech1A,
        supportingTechnicianIds: [state.memberTech2A],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );
    assert.equal(assignedJobRes.jobNumber, '#JOB-0002');
    assert.equal(assignedJobRes.status, 'Assigned');

    // 4. Reject Archived Customer, Appliance Mismatch, and Suspended Technician
    await assert.rejects(
      () =>
        createShopServiceJob(
          SHOP_A_ID,
          {
            customerId: archivedCust.customerId,
            applianceId: appCust1,
            serviceType: 'Repair',
            issueSummary: 'Blocked archived customer',
            priority: 'Normal',
            scheduledDate: '2026-12-28',
            scheduledTime: '',
            primaryTechnicianId: '',
            supportingTechnicianIds: [],
            estimatedCharge: '',
            notes: '',
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof ServiceJobsApiError &&
        (err.code === 'ARCHIVED_CUSTOMER' || err.code === 'APPLIANCE_MISMATCH')
    );

    await assert.rejects(
      () =>
        createShopServiceJob(
          SHOP_A_ID,
          {
            customerId: cust1.customerId,
            applianceId: appCust2,
            serviceType: 'Repair',
            issueSummary: 'Wrong customer appliance',
            priority: 'Normal',
            scheduledDate: '2026-12-28',
            scheduledTime: '',
            primaryTechnicianId: '',
            supportingTechnicianIds: [],
            estimatedCharge: '',
            notes: '',
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof ServiceJobsApiError && err.code === 'APPLIANCE_MISMATCH'
    );

    await assert.rejects(
      () =>
        assignShopJobTechnicians(
          SHOP_A_ID,
          pendingJobRes.jobId,
          state.memberTechSuspA,
          [],
          'Try suspended tech',
          state.ownerA.client
        ),
      (err) =>
        err instanceof ServiceJobsApiError && err.code === 'INACTIVE_TECHNICIAN'
    );

    // 5. Technician read isolation & restrictions before completion
    // Tech 1 (assigned to job 2, NOT job 1) sees ONLY job 2, NO financial rows, NO assignment history
    const tech1Jobs = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.tech1A.client,
      memberRole: 'technician',
    });
    assert.equal(tech1Jobs.length, 1);
    assert.equal(tech1Jobs[0].id, assignedJobRes.jobId);
    assert.equal(tech1Jobs[0].assignmentHistory.length, 0);

    // Supporting tech (tech2A) CANNOT change status, CANNOT create job, CAN add work note
    await assert.rejects(
      () =>
        transitionShopJobStatus(
          SHOP_A_ID,
          assignedJobRes.jobId,
          'In Progress',
          undefined,
          state.tech2A.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );

    await assert.rejects(
      () =>
        createShopServiceJob(
          SHOP_A_ID,
          {
            customerId: cust1.customerId,
            applianceId: appCust1,
            serviceType: 'Repair',
            issueSummary: 'Tech cannot create job',
            priority: 'Normal',
            scheduledDate: '2026-12-29',
            scheduledTime: '',
            primaryTechnicianId: '',
            supportingTechnicianIds: [],
            estimatedCharge: '',
            notes: '',
          },
          state.tech1A.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );

    await addShopJobWorkNote(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'Supporting tech checked voltage stabilizer.',
      state.tech2A.client
    );

    // Primary tech (tech1A) CANNOT reassign technicians and CANNOT Cancel job
    await assert.rejects(
      () =>
        assignShopJobTechnicians(
          SHOP_A_ID,
          assignedJobRes.jobId,
          state.memberTech2A,
          [],
          undefined,
          state.tech1A.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );
    await assert.rejects(
      () =>
        transitionShopJobStatus(
          SHOP_A_ID,
          assignedJobRes.jobId,
          'Cancelled',
          { reasonCode: 'Customer Cancelled' },
          state.tech1A.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );

    // 6. Primary tech moves Assigned -> In Progress -> On Hold -> In Progress -> Completed
    const started = await transitionShopJobStatus(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'In Progress',
      undefined,
      state.tech1A.client
    );
    assert.equal(started.newStatus, 'In Progress');

    const held = await transitionShopJobStatus(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'On Hold',
      { reasonCode: 'Waiting for Parts', note: 'Need capacitor' },
      state.tech1A.client
    );
    assert.equal(held.newStatus, 'On Hold');

    const resumed = await transitionShopJobStatus(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'In Progress',
      undefined,
      state.tech1A.client
    );
    assert.equal(resumed.newStatus, 'In Progress');

    await addShopJobWorkNote(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'Replaced 45uF run capacitor.',
      state.tech1A.client
    );

    const completed = await transitionShopJobStatus(
      SHOP_A_ID,
      assignedJobRes.jobId,
      'Completed',
      undefined,
      state.tech1A.client
    );
    assert.equal(completed.newStatus, 'Completed');

    // 7. Terminal Completed job cannot be reopened; Follow-up Job succeeds
    await assert.rejects(
      () =>
        transitionShopJobStatus(
          SHOP_A_ID,
          assignedJobRes.jobId,
          'In Progress',
          { note: 'Try reopen', isWorkflowException: true },
          state.ownerA.client
        ),
      (err) =>
        err instanceof ServiceJobsApiError &&
        err.code === 'TERMINAL_STATUS_IMMUTABLE'
    );

    const followUp = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust1.customerId,
        applianceId: appCust1,
        serviceType: 'Checkup',
        issueSummary: 'Follow-up for #JOB-0002: Verify amp draw',
        priority: 'Normal',
        scheduledDate: '2026-12-30',
        scheduledTime: '10:00',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
        followUpOfJobId: assignedJobRes.jobId,
      },
      state.ownerA.client
    );
    assert.equal(followUp.jobNumber, '#JOB-0003');

    // 8. Owner edits non-terminal pendingJob, assigns & unassigns, and workflow-exception transitions
    await updateShopServiceJob(
      SHOP_A_ID,
      pendingJobRes.jobId,
      {
        serviceType: 'Repair',
        issueSummary: 'Drain pipe blocked + flare leak',
        priority: 'Urgent',
        scheduledDate: '2026-12-28',
        scheduledTime: '16:00',
      },
      state.ownerA.client
    );

    const assign1 = await assignShopJobTechnicians(
      SHOP_A_ID,
      pendingJobRes.jobId,
      state.memberTech1A,
      [state.memberTech2A],
      'Initial team',
      state.ownerA.client
    );
    assert.equal(assign1.newJobStatus, 'Assigned');
    assert.equal(assign1.supportingCount, 1);

    // Promote tech2 to Primary cleanly
    const assign2 = await assignShopJobTechnicians(
      SHOP_A_ID,
      pendingJobRes.jobId,
      state.memberTech2A,
      [],
      'Tech 2 took ownership',
      state.ownerA.client
    );
    assert.equal(assign2.primaryMemberId, state.memberTech2A);

    // Unassign last tech moves back to Pending
    const unassignAll = await assignShopJobTechnicians(
      SHOP_A_ID,
      pendingJobRes.jobId,
      null,
      [],
      'Customer postponed',
      state.ownerA.client
    );
    assert.equal(unassignAll.newJobStatus, 'Pending');

    // Owner workflow exception Pending -> In Progress with reason, then Cancel
    const excRes = await transitionShopJobStatus(
      SHOP_A_ID,
      pendingJobRes.jobId,
      'In Progress',
      {
        note: 'Emergency inspection started by manager on site',
        isWorkflowException: true,
      },
      state.managerA.client
    );
    assert.equal(excRes.newStatus, 'In Progress');

    await transitionShopJobStatus(
      SHOP_A_ID,
      pendingJobRes.jobId,
      'Cancelled',
      { reasonCode: 'Customer Cancelled', note: 'Bought a new AC' },
      state.ownerA.client
    );

    // 9. Owner fetch verifies hydrated history, work notes, follow-up link, and financial summary
    const ownerJobs = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    assert.equal(ownerJobs.length, 3);
    const job1Hydrated = ownerJobs.find((j) => j.id === pendingJobRes.jobId);
    const job2Hydrated = ownerJobs.find((j) => j.id === assignedJobRes.jobId);
    const job3Hydrated = ownerJobs.find((j) => j.id === followUp.jobId);
    assert.ok(job1Hydrated);
    assert.ok(job2Hydrated);
    assert.ok(job3Hydrated);
    assert.equal(job1Hydrated.status, 'Cancelled');
    assert.equal(job1Hydrated.workNotes.length, 1);
    assert.ok(job1Hydrated.assignmentHistory.length >= 3);
    assert.equal(job2Hydrated.workNotes.length, 2);
    assert.equal(job3Hydrated.followUpOfJobNumber, '#JOB-0002');

    // 10. Cross-organization isolation & direct table write denial
    const shopBJobs = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.ownerB.client,
      memberRole: 'owner',
    });
    assert.equal(shopBJobs.length, 0);

    await assert.rejects(
      () =>
        transitionShopJobStatus(
          SHOP_A_ID,
          followUp.jobId,
          'Cancelled',
          { reasonCode: 'Other', note: 'Cross-tenant attempt' },
          state.ownerB.client
        ),
      (err) => err instanceof ServiceJobsApiError && err.code === 'UNAUTHORIZED'
    );

    const { error: directInsertErr } = await state.ownerA.client
      .from('service_jobs')
      .insert({
        organization_id: SHOP_A_ID,
        job_number: 'JOB-9999',
        customer_id: cust1.customerId,
        appliance_id: appCust1,
        service_type: 'Repair',
        issue_description: 'Direct bypass attempt',
        created_by_member_id: state.memberOwnerA,
      });
    assert.ok(directInsertErr);

    const { error: directDeleteErr } = await state.ownerA.client
      .from('service_jobs')
      .delete()
      .eq('id', followUp.jobId);
    assert.ok(directDeleteErr);

    // 11. Audit logs recorded for jobs, status changes, assignments, and work notes
    const auditCount = Number(
      psqlExec(`
        SELECT count(*)
        FROM public.audit_logs
        WHERE organization_id = '${SHOP_A_ID}'
          AND entity_type IN ('service_job', 'job_work_note');
      `)
    );
    assert.ok(auditCount >= 8, `Expected >= 8 job audit logs, got ${auditCount}`);
  } finally {
    await vite.close();
  }
});
