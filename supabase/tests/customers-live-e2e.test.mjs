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

const TEST_PASSWORD = 'CustLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-aaaa-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-bbbb-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880171${TS}11`, local: `0171${TS}11`, name: 'Shop A Owner' },
  managerA: { phone: `+880172${TS}22`, local: `0172${TS}22`, name: 'Shop A Manager' },
  techA: { phone: `+880173${TS}33`, local: `0173${TS}33`, name: 'Shop A Tech' },
  ownerB: { phone: `+880174${TS}44`, local: `0174${TS}44`, name: 'Shop B Owner' },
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

let admin;
let state = {};

before(async () => {
  admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Remove orphaned auth test user from previous interrupted run if any
  await admin.auth.admin.deleteUser('9ded48a9-4abe-430a-8a61-05a884605b90').catch(() => {});

  const ownerA = await createAndSignInTestUser(admin, USERS.ownerA);
  const managerA = await createAndSignInTestUser(admin, USERS.managerA);
  const techA = await createAndSignInTestUser(admin, USERS.techA);
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-aaaa-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-aaaa-4aaa-8aaa-0000002${TS}`;
  const memberTechA = `33333333-aaaa-4aaa-8aaa-0000003${TS}`;
  const memberOwnerB = `44444444-bbbb-4bbb-8bbb-0000004${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, display_name)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', '${USERS.ownerA.name}'),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', '${USERS.managerA.name}'),
      ('${memberTechA}', '${SHOP_A_ID}', '${techA.userId}', 'technician', 'active', '${USERS.techA.name}'),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', '${USERS.ownerB.name}');
  `);

  state = {
    admin,
    ownerA,
    managerA,
    techA,
    ownerB,
    memberOwnerA,
    memberManagerA,
    memberTechA,
    memberOwnerB,
  };
});

after(async () => {
  // Clean up only the disposable test organizations & users created by this suite
  try {
    psqlExec(`
      BEGIN;
      ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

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
      DELETE FROM public.users WHERE full_name IN ('Shop A Owner', 'Shop A Manager', 'Shop A Tech', 'Shop B Owner');

      ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
      ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.organization_counters ENABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members ENABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations ENABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users ENABLE TRIGGER trg_users_prevent_hard_delete;
      COMMIT;
    `);
  } catch (cleanupErr) {
    console.error('[customers-live-e2e cleanup warning]', cleanupErr);
  }

  for (const uid of createdUserIds) {
    await admin?.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test('Customers live Supabase CRUD, duplicate warning, archive/reactivate, cross-shop RLS, and role authorization', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
  const {
    CustomersApiError,
    createShopCustomer,
    fetchShopCustomers,
    toggleShopCustomerStatus,
  } = await vite.ssrLoadModule('/src/features/customers/services/customersApi.ts');
  const { ownerA, managerA, techA, ownerB, memberTechA } = state;

  // 1. Fresh shop A starts empty
  const initialShopA = await fetchShopCustomers(SHOP_A_ID, {
    client: ownerA.client,
    memberRole: 'owner',
  });
  assert.equal(initialShopA.length, 0);

  // 2. Owner A creates Customer 1 -> no duplicate warning
  const firstRes = await createShopCustomer(
    SHOP_A_ID,
    {
      name: 'Live Customer One',
      phone: '01799-880011',
      alternativePhone: '',
      area: 'Dhanmondi',
      address: 'Road 7, Dhanmondi, Dhaka',
      notes: 'Ring bell twice',
    },
    ownerA.client
  );
  assert.ok(firstRes.customerId);
  assert.equal(firstRes.normalizedMobile, '01799880011');
  assert.equal(firstRes.duplicateWarning, false);
  assert.equal(firstRes.duplicateCount, 0);

  // 3. Manager A creates Customer 2 with same mobile -> allowed, returns duplicateWarning: true
  const secondRes = await createShopCustomer(
    SHOP_A_ID,
    {
      name: 'Live Customer Two',
      phone: '01799-880011',
      alternativePhone: '01811-223344',
      area: 'Mirpur',
      address: 'Section 10, Mirpur, Dhaka',
      notes: '',
    },
    managerA.client
  );
  assert.ok(secondRes.customerId);
  assert.equal(secondRes.duplicateWarning, true);
  assert.equal(secondRes.duplicateCount, 1);

  // 4. Create an appliance + assigned service job + unpaid bill for Customer 2 (testing live details enrichment)
  const appId = await ownerA.client.rpc('rpc_create_appliance', {
    p_organization_id: SHOP_A_ID,
    p_customer_id: secondRes.customerId,
    p_appliance_type: 'AC',
    p_brand: 'Gree',
    p_model: '1.5 Ton Inverter',
    p_serial_number: 'GR-LIVE-01',
    p_installation_date: '2026-01-10',
    p_warranty_expiry_date: '2027-12-31',
    p_notes: null,
  });
  assert.equal(appId.error, null);

  const jobRes = await ownerA.client.rpc('rpc_create_service_job', {
    p_organization_id: SHOP_A_ID,
    p_customer_id: secondRes.customerId,
    p_appliance_id: appId.data,
    p_service_type: 'Repair',
    p_issue_description: 'Outdoor fan motor replacement',
    p_priority: 'normal',
    p_scheduled_at: '2026-12-24T10:00:00.000Z',
    p_follow_up_of_job_id: null,
    p_primary_technician_member_id: memberTechA,
    p_supporting_technician_ids: [],
  });
  assert.equal(jobRes.error, null);
  const createdJobId = Array.isArray(jobRes.data)
    ? jobRes.data[0].job_id
    : jobRes.data.job_id;

  const billRes = await ownerA.client.rpc('rpc_upsert_job_bill', {
    p_organization_id: SHOP_A_ID,
    p_job_id: createdJobId,
    p_bill_type: 'simple',
    p_total_amount: 3200,
  });
  assert.equal(billRes.error, null);

  // 5. Manager A reads Shop A customers and verifies real counts, due, appliance & job history
  const managerList = await fetchShopCustomers(SHOP_A_ID, {
    client: managerA.client,
    memberRole: 'manager',
  });
  assert.equal(managerList.length, 2);
  const c2 = managerList.find((c) => c.id === secondRes.customerId);
  assert.ok(c2);
  assert.equal(c2.totalJobs, 1);
  assert.equal(c2.outstandingDue, 3200);
  assert.equal(c2.appliances.length, 1);
  assert.equal(c2.appliances[0].brandModel, 'Gree 1.5 Ton Inverter');
  assert.equal(c2.recentHistory.length, 1);
  assert.equal(c2.recentHistory[0].amount, 3200);

  // 6. Archive & Reactivate Customer 1 + audit logs recorded
  const archivedStatus = await toggleShopCustomerStatus(
    SHOP_A_ID,
    firstRes.customerId,
    'archived',
    undefined,
    managerA.client
  );
  assert.equal(archivedStatus, 'archived');

  // Double archive fails with ALREADY_IN_STATUS (42501)
  await assert.rejects(
    () =>
      toggleShopCustomerStatus(
        SHOP_A_ID,
        firstRes.customerId,
        'archived',
        undefined,
        ownerA.client
      ),
    (err) => err instanceof CustomersApiError && err.code === 'ALREADY_IN_STATUS'
  );

  const reactivatedStatus = await toggleShopCustomerStatus(
    SHOP_A_ID,
    firstRes.customerId,
    'active',
    undefined,
    ownerA.client
  );
  assert.equal(reactivatedStatus, 'active');

  const auditActions = psqlExec(`
    SELECT string_agg(action, ',' ORDER BY id)
    FROM public.audit_logs
    WHERE organization_id = '${SHOP_A_ID}'
      AND entity_type = 'customer'
      AND entity_id = '${firstRes.customerId}';
  `);
  assert.equal(
    auditActions,
    'customer_created,customer_archived,customer_reactivated'
  );

  // 7. Technician RLS & RPC authorization: sees ONLY assigned Customer 2, no due access, writes rejected
  const techList = await fetchShopCustomers(SHOP_A_ID, {
    client: techA.client,
    memberRole: 'technician',
  });
  assert.equal(techList.length, 1);
  assert.equal(techList[0].id, secondRes.customerId);
  assert.equal(techList[0].outstandingDue, 0);

  await assert.rejects(
    () =>
      createShopCustomer(
        SHOP_A_ID,
        {
          name: 'Unauthorized Tech Create',
          phone: '01755667788',
          alternativePhone: '',
          area: 'Banani',
          address: 'Banani',
          notes: '',
        },
        techA.client
      ),
    (err) => err instanceof CustomersApiError && err.code === 'UNAUTHORIZED'
  );

  await assert.rejects(
    () =>
      toggleShopCustomerStatus(
        SHOP_A_ID,
        secondRes.customerId,
        'archived',
        undefined,
        techA.client
      ),
    (err) => err instanceof CustomersApiError && err.code === 'UNAUTHORIZED'
  );

  // 8. Cross-organization isolation: Shop B Owner cannot read or mutate Shop A customers
  const crossShopRead = await fetchShopCustomers(SHOP_A_ID, {
    client: ownerB.client,
    memberRole: 'owner',
  });
  assert.equal(crossShopRead.length, 0);

  await assert.rejects(
    () =>
      createShopCustomer(
        SHOP_A_ID,
        {
          name: 'Cross Tenant Attack',
          phone: '01755000999',
          alternativePhone: '',
          area: 'Gulshan',
          address: 'Gulshan',
          notes: '',
        },
        ownerB.client
      ),
    (err) => err instanceof CustomersApiError && err.code === 'UNAUTHORIZED'
  );

  await assert.rejects(
    () =>
      toggleShopCustomerStatus(
        SHOP_A_ID,
        firstRes.customerId,
        'archived',
        undefined,
        ownerB.client
      ),
    (err) => err instanceof CustomersApiError && err.code === 'UNAUTHORIZED'
  );

  // 9. Direct table writes from authenticated client are blocked (RPC-only contract)
  const { error: directInsertErr } = await ownerA.client.from('customers').insert({
    organization_id: SHOP_A_ID,
    name: 'Direct Insert Attempt',
    mobile_number: '01711112222',
    normalized_mobile: '01711112222',
    created_by_member_id: state.memberOwnerA,
  });
  assert.ok(directInsertErr);
  assert.equal(directInsertErr.code, '42501');

  const { error: directDeleteErr } = await ownerA.client
    .from('customers')
    .delete()
    .eq('id', firstRes.customerId);
  assert.ok(directDeleteErr);
  } finally {
    await vite.close();
  }
});
