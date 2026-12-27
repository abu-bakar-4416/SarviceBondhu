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

const TEST_PASSWORD = 'AppLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-1111-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-2222-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880181${TS}11`, local: `0181${TS}11`, name: 'App Shop A Owner' },
  managerA: { phone: `+880182${TS}22`, local: `0182${TS}22`, name: 'App Shop A Manager' },
  techA: { phone: `+880183${TS}33`, local: `0183${TS}33`, name: 'App Shop A Tech' },
  ownerB: { phone: `+880184${TS}44`, local: `0184${TS}44`, name: 'App Shop B Owner' },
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

  const ownerA = await createAndSignInTestUser(admin, USERS.ownerA);
  const managerA = await createAndSignInTestUser(admin, USERS.managerA);
  const techA = await createAndSignInTestUser(admin, USERS.techA);
  const ownerB = await createAndSignInTestUser(admin, USERS.ownerB);

  const memberOwnerA = `11111111-2222-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-2222-4aaa-8aaa-0000002${TS}`;
  const memberTechA = `33333333-2222-4aaa-8aaa-0000003${TS}`;
  const memberOwnerB = `44444444-2222-4bbb-8bbb-0000004${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'App Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'App Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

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
      DELETE FROM public.users WHERE full_name IN ('App Shop A Owner', 'App Shop A Manager', 'App Shop A Tech', 'App Shop B Owner');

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
    console.error('[appliances-live-e2e cleanup warning]', cleanupErr);
  }

  for (const uid of createdUserIds) {
    await admin?.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test('Appliances live Supabase CRUD, customer relationship integrity, job protection, cross-shop RLS, and role authorization', async () => {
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
    } = await vite.ssrLoadModule('/src/features/customers/services/customersApi.ts');
    const {
      AppliancesApiError,
      createShopAppliance,
      fetchShopAppliances,
      updateShopAppliance,
    } = await vite.ssrLoadModule('/src/features/appliances/services/appliancesApi.ts');

    const { ownerA, managerA, techA, ownerB, memberTechA } = state;

    // 1. Setup customers: active A1, active A2, archived A3, and Shop B customer B1
    const custA1 = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'App Customer Active 1',
        phone: '01755-100101',
        alternativePhone: '',
        area: 'Dhanmondi',
        address: 'House 10, Road 5, Dhanmondi',
        notes: '',
      },
      ownerA.client
    );
    const custA2 = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'App Customer Active 2',
        phone: '01755-100102',
        alternativePhone: '',
        area: 'Mirpur',
        address: 'Block C, Mirpur 10',
        notes: '',
      },
      ownerA.client
    );
    const custArchived = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'App Customer Archived',
        phone: '01755-100103',
        alternativePhone: '',
        area: 'Banani',
        address: 'Road 11, Banani',
        notes: '',
      },
      ownerA.client
    );
    await toggleShopCustomerStatus(
      SHOP_A_ID,
      custArchived.customerId,
      'archived',
      undefined,
      ownerA.client
    );

    const custB1 = await createShopCustomer(
      SHOP_B_ID,
      {
        name: 'Shop B Customer',
        phone: '01755-200201',
        alternativePhone: '',
        area: 'Uttara',
        address: 'Sector 7, Uttara',
        notes: '',
      },
      ownerB.client
    );

    // Fresh Shop A starts with 0 appliances
    assert.equal(
      (
        await fetchShopAppliances(SHOP_A_ID, {
          client: ownerA.client,
          memberRole: 'owner',
        })
      ).length,
      0
    );

    // 2. Owner A & Manager A register AC & Water Purifier (RO Purifier in DB) under active customer A1
    const acId = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: custA1.customerId,
        applianceType: 'AC',
        brand: 'Gree',
        model: 'GS-18XPUV32',
        serialNumber: 'GR-LIVE-101',
        purchaseDate: '2026-06-01',
        installationDate: '2026-06-01',
        warrantyStartDate: '2026-06-01',
        warrantyExpiryDate: '2028-06-01',
        installationAddress: 'House 10, Road 5, Dhanmondi',
        notes: 'Master room',
      },
      ownerA.client
    );

    const roId = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: custA1.customerId,
        applianceType: 'Water Purifier',
        brand: 'Heron',
        model: 'Max 7 RO',
        serialNumber: 'HR-RO-202',
        purchaseDate: '2026-08-01',
        installationDate: '2026-08-01',
        warrantyStartDate: '2026-08-01',
        warrantyExpiryDate: '2027-08-01',
        installationAddress: 'House 10, Road 5, Dhanmondi',
        notes: '',
      },
      managerA.client
    );
    assert.ok(acId && roId);

    // Verify Customers fetch now reflects both live appliances under custA1
    const shopACustomers = await fetchShopCustomers(SHOP_A_ID, {
      client: ownerA.client,
      memberRole: 'owner',
    });
    const freshCustA1 = shopACustomers.find((c) => c.id === custA1.customerId);
    assert.ok(freshCustA1);
    assert.equal(freshCustA1.appliances.length, 2);

    // 3. Invalid customer/date validations enforced by PostgreSQL
    await assert.rejects(
      () =>
        createShopAppliance(
          SHOP_A_ID,
          {
            customerId: custArchived.customerId,
            applianceType: 'IPS',
            brand: 'Luminous',
            model: 'Eco 1500',
            serialNumber: '',
            purchaseDate: '2026-12-01',
            installationDate: '2026-12-01',
            warrantyStartDate: '',
            warrantyExpiryDate: '',
            installationAddress: 'Banani',
            notes: '',
          },
          ownerA.client
        ),
      (err) => err instanceof AppliancesApiError && err.code === 'ARCHIVED_CUSTOMER'
    );

    await assert.rejects(
      () =>
        createShopAppliance(
          SHOP_A_ID,
          {
            customerId: custA1.customerId,
            applianceType: 'AC',
            brand: 'Walton',
            model: 'Inverter 1.5T',
            serialNumber: '',
            purchaseDate: '2026-10-01',
            installationDate: '2026-10-01',
            warrantyStartDate: '2026-10-01',
            warrantyExpiryDate: '2026-09-01',
            installationAddress: 'Dhanmondi',
            notes: '',
          },
          ownerA.client
        ),
      (err) =>
        err instanceof AppliancesApiError && err.code === 'INVALID_WARRANTY_DATES'
    );

    // Cross-shop customer link rejected (Shop A cannot link an appliance to Shop B customer)
    await assert.rejects(
      () =>
        createShopAppliance(
          SHOP_A_ID,
          {
            customerId: custB1.customerId,
            applianceType: 'AC',
            brand: 'Gree',
            model: 'Cross Link',
            serialNumber: '',
            purchaseDate: '2026-12-01',
            installationDate: '2026-12-01',
            warrantyStartDate: '',
            warrantyExpiryDate: '',
            installationAddress: 'Uttara',
            notes: '',
          },
          ownerA.client
        ),
      (err) => err instanceof AppliancesApiError && err.code === 'NOT_FOUND'
    );

    // 4. Update appliance succeeds and writes audit_logs
    await updateShopAppliance(
      SHOP_A_ID,
      acId,
      {
        customerId: custA1.customerId,
        applianceType: 'AC',
        brand: 'Gree',
        model: 'GS-18XPUV32 Pro',
        serialNumber: 'GR-LIVE-101-UPD',
        purchaseDate: '2026-06-01',
        installationDate: '2026-06-01',
        warrantyStartDate: '2026-06-01',
        warrantyExpiryDate: '2028-06-01',
        installationAddress: 'House 10, Road 5, Dhanmondi',
        notes: 'Updated model name',
      },
      managerA.client
    );

    const customerMap = new Map(shopACustomers.map((c) => [c.id, c]));
    const managerAppliances = await fetchShopAppliances(SHOP_A_ID, {
      client: managerA.client,
      memberRole: 'manager',
      customerMap,
    });
    assert.equal(managerAppliances.length, 2);
    const updatedAc = managerAppliances.find((a) => a.id === acId);
    assert.equal(updatedAc?.model, 'GS-18XPUV32 Pro');
    assert.equal(updatedAc?.serialNumber, 'GR-LIVE-101-UPD');
    assert.equal(updatedAc?.installationAddress, 'House 10, Road 5, Dhanmondi, Dhanmondi');

    // 5. Assign a service job with bill to AC -> verify transfer lock, technician scoping, and audit trail
    const jobRes = await ownerA.client.rpc('rpc_create_service_job', {
      p_organization_id: SHOP_A_ID,
      p_customer_id: custA1.customerId,
      p_appliance_id: acId,
      p_service_type: 'Repair',
      p_issue_description: 'Gas pressure check',
      p_priority: 'normal',
      p_scheduled_at: '2026-12-24T11:00:00.000Z',
      p_follow_up_of_job_id: null,
      p_primary_technician_member_id: memberTechA,
      p_supporting_technician_ids: [],
    });
    assert.equal(jobRes.error, null);
    const createdJobId = Array.isArray(jobRes.data)
      ? jobRes.data[0].job_id
      : jobRes.data.job_id;
    await ownerA.client.rpc('rpc_upsert_job_bill', {
      p_organization_id: SHOP_A_ID,
      p_job_id: createdJobId,
      p_bill_type: 'simple',
      p_total_amount: 1900,
    });

    // Transferring an appliance with existing jobs to another customer is blocked
    await assert.rejects(
      () =>
        updateShopAppliance(
          SHOP_A_ID,
          acId,
          {
            customerId: custA2.customerId,
            applianceType: 'AC',
            brand: 'Gree',
            model: 'GS-18XPUV32 Pro',
            serialNumber: 'GR-LIVE-101-UPD',
            purchaseDate: '2026-06-01',
            installationDate: '2026-06-01',
            warrantyStartDate: '2026-06-01',
            warrantyExpiryDate: '2028-06-01',
            installationAddress: 'Mirpur 10',
            notes: '',
          },
          ownerA.client
        ),
      (err) =>
        err instanceof AppliancesApiError &&
        err.code === 'TRANSFER_WITH_JOBS_BLOCKED'
    );

    // Technician sees ONLY assigned AC (not unassigned Water Purifier), no bill amount, writes blocked
    const techAppliances = await fetchShopAppliances(SHOP_A_ID, {
      client: techA.client,
      memberRole: 'technician',
    });
    assert.equal(techAppliances.length, 1);
    assert.equal(techAppliances[0].id, acId);
    assert.equal(techAppliances[0].serviceHistory.length, 1);
    assert.equal(techAppliances[0].serviceHistory[0].amount, 0);

    await assert.rejects(
      () =>
        createShopAppliance(
          SHOP_A_ID,
          {
            customerId: custA1.customerId,
            applianceType: 'AC',
            brand: 'Tech Attempt',
            model: 'Blocked',
            serialNumber: '',
            purchaseDate: '2026-12-01',
            installationDate: '2026-12-01',
            warrantyStartDate: '',
            warrantyExpiryDate: '',
            installationAddress: 'Dhanmondi',
            notes: '',
          },
          techA.client
        ),
      (err) => err instanceof AppliancesApiError && err.code === 'UNAUTHORIZED'
    );

    // 6. Cross-organization isolation: Shop B Owner cannot read or mutate Shop A appliances
    const crossShopAppliances = await fetchShopAppliances(SHOP_A_ID, {
      client: ownerB.client,
      memberRole: 'owner',
    });
    assert.equal(crossShopAppliances.length, 0);

    await assert.rejects(
      () =>
        updateShopAppliance(
          SHOP_A_ID,
          acId,
          {
            customerId: custA1.customerId,
            applianceType: 'AC',
            brand: 'Cross Shop Attack',
            model: 'Blocked',
            serialNumber: '',
            purchaseDate: '2026-06-01',
            installationDate: '2026-06-01',
            warrantyStartDate: '',
            warrantyExpiryDate: '',
            installationAddress: 'Dhanmondi',
            notes: '',
          },
          ownerB.client
        ),
      (err) => err instanceof AppliancesApiError && err.code === 'UNAUTHORIZED'
    );

    // 7. Direct table writes from authenticated client rejected (RPC-only writes)
    const { error: directInsertErr } = await ownerA.client
      .from('appliances')
      .insert({
        organization_id: SHOP_A_ID,
        customer_id: custA1.customerId,
        appliance_type: 'AC',
        brand: 'Direct Bypass',
        created_by_member_id: state.memberOwnerA,
      });
    assert.ok(directInsertErr);
    assert.equal(directInsertErr.code, '42501');

    const { error: directDeleteErr } = await ownerA.client
      .from('appliances')
      .delete()
      .eq('id', acId);
    assert.ok(directDeleteErr);

    const auditActions = psqlExec(`
      SELECT string_agg(action, ',' ORDER BY id)
      FROM public.audit_logs
      WHERE organization_id = '${SHOP_A_ID}'
        AND entity_type = 'appliance'
        AND entity_id = '${acId}';
    `);
    assert.equal(auditActions, 'appliance_created,appliance_updated');
  } finally {
    await vite.close();
  }
});
