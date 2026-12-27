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

const TEST_PASSWORD = 'DashLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-d0d0-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-d0d0-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880161${TS}11`, local: `0161${TS}11`, name: 'Dash A Owner' },
  managerA: { phone: `+880162${TS}22`, local: `0162${TS}22`, name: 'Dash A Manager' },
  primaryTechA: { phone: `+880163${TS}33`, local: `0163${TS}33`, name: 'Dash Primary Tech' },
  supportTechA: { phone: `+880164${TS}44`, local: `0164${TS}44`, name: 'Dash Supporting Tech' },
  ownerB: { phone: `+880165${TS}55`, local: `0165${TS}55`, name: 'Dash B Owner' },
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
  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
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
  const { data: signedIn, error: signInErr } = await anon.auth.signInWithPassword({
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

let state = {};

before(async () => {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ownerA = await createAndSignInTestUser(admin, USERS.ownerA);
  const managerA = await createAndSignInTestUser(admin, USERS.managerA);
  const primaryTechA = await createAndSignInTestUser(admin, USERS.primaryTechA);
  const supportTechA = await createAndSignInTestUser(admin, USERS.supportTechA);
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-d0d0-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-d0d0-4aaa-8aaa-0000002${TS}`;
  const memberPrimaryTechA = `33333333-d0d0-4aaa-8aaa-0000003${TS}`;
  const memberSupportTechA = `44444444-d0d0-4aaa-8aaa-0000004${TS}`;
  const memberOwnerB = `55555555-d0d0-4bbb-8bbb-0000005${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Dash Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Dash Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', '${USERS.managerA.name}', NULL),
      ('${memberPrimaryTechA}', '${SHOP_A_ID}', '${primaryTechA.userId}', 'technician', 'active', '${USERS.primaryTechA.name}', ARRAY['AC']),
      ('${memberSupportTechA}', '${SHOP_A_ID}', '${supportTechA.userId}', 'technician', 'active', '${USERS.supportTechA.name}', ARRAY['Refrigerator']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', '${USERS.ownerB.name}', NULL);
  `);

  state = {
    admin,
    ownerA,
    managerA,
    primaryTechA,
    supportTechA,
    ownerB,
    memberOwnerA,
    memberManagerA,
    memberPrimaryTechA,
    memberSupportTechA,
    memberOwnerB,
  };
});

after(async () => {
  try {
    psqlExec(`
      BEGIN;
      SET LOCAL session_replication_role = replica;
      DELETE FROM public.payments WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.refunds WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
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
        'Dash A Owner', 'Dash A Manager', 'Dash Primary Tech', 'Dash Supporting Tech', 'Dash B Owner'
      );
      COMMIT;
    `);
  } catch (cleanupErr) {
    console.error('[dashboard-live-e2e cleanup warning]', cleanupErr);
  }

  for (const uid of createdUserIds) {
    await state.admin.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test('Live Dashboard E2E enforces role isolation, accurate server financial totals, technician scoping, and cross-shop denial', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const {
      DashboardApiError,
      fetchLiveDashboardSummary,
    } = await vite.ssrLoadModule('/src/features/dashboard/services/dashboardApi.ts');

    const bdtToday = psqlExec(`SELECT private.bdt_today()::text;`);

    // 1. Seed real Shop A customers, appliances, 2 jobs, bill + partial payment
    const { data: cust1, error: c1Err } = await state.ownerA.client.rpc('rpc_create_customer', {
      p_organization_id: SHOP_A_ID,
      p_name: 'Dash Customer One',
      p_mobile_number: '01711001122',
      p_area: 'Dhanmondi',
      p_address: 'Road 5',
    });
    assert.equal(c1Err, null);
    const cust1Id = cust1[0].customer_id;

    const { data: cust2, error: c2Err } = await state.ownerA.client.rpc('rpc_create_customer', {
      p_organization_id: SHOP_A_ID,
      p_name: 'Dash Customer Two',
      p_mobile_number: '01811002233',
      p_area: 'Mirpur',
      p_address: 'Block B',
    });
    assert.equal(c2Err, null);
    const cust2Id = cust2[0].customer_id;

    const { data: app1Id, error: a1Err } = await state.ownerA.client.rpc('rpc_create_appliance', {
      p_organization_id: SHOP_A_ID,
      p_customer_id: cust1Id,
      p_appliance_type: 'AC',
      p_brand: 'Gree',
      p_model: '1.5T',
    });
    assert.equal(a1Err, null);

    const { data: app2Id, error: a2Err } = await state.ownerA.client.rpc('rpc_create_appliance', {
      p_organization_id: SHOP_A_ID,
      p_customer_id: cust2Id,
      p_appliance_type: 'Refrigerator',
      p_brand: 'Walton',
      p_model: '280L',
    });
    assert.equal(a2Err, null);

    // Job 1: assigned to Primary Tech ONLY -> Bill 3000, Paid 1000 => Due 2000
    const { data: job1Res, error: j1Err } = await state.ownerA.client.rpc('rpc_create_service_job', {
      p_organization_id: SHOP_A_ID,
      p_customer_id: cust1Id,
      p_appliance_id: app1Id,
      p_service_type: 'Repair',
      p_issue_description: 'Cooling issue',
      p_priority: 'urgent',
      p_scheduled_at: `${bdtToday}T04:00:00Z`,
      p_primary_technician_member_id: state.memberPrimaryTechA,
    });
    assert.equal(j1Err, null);
    const job1Id = job1Res[0].job_id;

    const { error: billErr } = await state.ownerA.client.rpc('rpc_upsert_job_bill', {
      p_organization_id: SHOP_A_ID,
      p_job_id: job1Id,
      p_bill_type: 'simple',
      p_total_amount: 3000,
    });
    assert.equal(billErr, null);

    const { error: payErr } = await state.ownerA.client.rpc('rpc_record_payment', {
      p_organization_id: SHOP_A_ID,
      p_job_id: job1Id,
      p_amount: 1000,
      p_payment_method: 'Cash',
      p_payment_date: bdtToday,
      p_collected_by_member_id: state.memberOwnerA,
    });
    assert.equal(payErr, null);

    // Job 2: unassigned pending job (visible to Owner/Manager ONLY, NOT to Technicians)
    const { error: j2Err } = await state.ownerA.client.rpc('rpc_create_service_job', {
      p_organization_id: SHOP_A_ID,
      p_customer_id: cust2Id,
      p_appliance_id: app2Id,
      p_service_type: 'Checkup',
      p_issue_description: 'Compressor noise',
      p_priority: 'normal',
      p_scheduled_at: `${bdtToday}T06:00:00Z`,
    });
    assert.equal(j2Err, null);

    // 2. Owner and Manager receive identical authoritative shop totals
    for (const [label, client] of [
      ['owner', state.ownerA.client],
      ['manager', state.managerA.client],
    ]) {
      const summary = await fetchLiveDashboardSummary(SHOP_A_ID, { client });
      assert.equal(summary.memberRole, label);
      assert.equal(summary.canViewFinancials, true);
      assert.equal(summary.totalCustomers, 2);
      assert.equal(summary.totalAppliances, 2);
      assert.equal(summary.totalServiceJobs, 2);
      assert.equal(summary.todaysJobsCount, 2);
      assert.equal(summary.monthlyCollectedAmount, 1000);
      assert.equal(summary.todayCollectedAmount, 1000);
      assert.equal(summary.totalOutstandingDue, 2000);
      assert.equal(summary.outstandingJobsCount, 1);
      assert.equal(summary.recentJobs.length, 2);
      assert.equal(summary.outstandingPayments.length, 1);
      assert.equal(summary.outstandingPayments[0].dueAmount, 2000);
      const pendingItem = summary.statusBreakdown.find((s) => s.status === 'Pending');
      const assignedItem = summary.statusBreakdown.find((s) => s.status === 'Assigned');
      assert.equal(pendingItem?.count, 1);
      assert.equal(assignedItem?.count, 1);
    }

    // 3. Primary Tech sees ONLY Job 1 & Customer 1 & Appliance 1, ZERO shop financials
    const primaryDash = await fetchLiveDashboardSummary(SHOP_A_ID, {
      client: state.primaryTechA.client,
    });
    assert.equal(primaryDash.memberRole, 'technician');
    assert.equal(primaryDash.canViewFinancials, false);
    assert.equal(primaryDash.totalCustomers, 1);
    assert.equal(primaryDash.totalAppliances, 1);
    assert.equal(primaryDash.totalServiceJobs, 1);
    assert.equal(primaryDash.monthlyCollectedAmount, null);
    assert.equal(primaryDash.todayCollectedAmount, null);
    assert.equal(primaryDash.totalOutstandingDue, null);
    assert.equal(primaryDash.outstandingJobsCount, null);
    assert.deepEqual(primaryDash.outstandingPayments, []);
    assert.equal(primaryDash.recentJobs.length, 1);
    assert.equal(primaryDash.recentJobs[0].totalAmount, null);
    assert.equal(primaryDash.recentJobs[0].paymentStatus, null);

    // 4. Supporting Tech with 0 assigned jobs sees 0 jobs/customers/appliances and ZERO financials
    const supportDash = await fetchLiveDashboardSummary(SHOP_A_ID, {
      client: state.supportTechA.client,
    });
    assert.equal(supportDash.canViewFinancials, false);
    assert.equal(supportDash.totalCustomers, 0);
    assert.equal(supportDash.totalAppliances, 0);
    assert.equal(supportDash.totalServiceJobs, 0);
    assert.equal(supportDash.recentJobs.length, 0);
    assert.equal(supportDash.totalOutstandingDue, null);

    // 5. Cross-organization and anon access are rejected (42501)
    await assert.rejects(
      () => fetchLiveDashboardSummary(SHOP_A_ID, { client: state.ownerB.client }),
      (err) => err instanceof DashboardApiError && err.code === 'UNAUTHORIZED'
    );

    const anonClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await assert.rejects(
      () => fetchLiveDashboardSummary(SHOP_A_ID, { client: anonClient }),
      (err) => err instanceof DashboardApiError && err.code === 'UNAUTHORIZED'
    );
  } finally {
    await vite.close();
  }
});
