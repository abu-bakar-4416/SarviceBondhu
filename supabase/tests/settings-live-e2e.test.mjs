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

const TEST_PASSWORD = 'SettingsLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-2222-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-2222-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880161${TS}11`, local: `0161${TS}11`, name: 'Settings Shop A Owner' },
  managerA: { phone: `+880162${TS}22`, local: `0162${TS}22`, name: 'Settings Shop A Manager' },
  tech1A: { phone: `+880163${TS}33`, local: `0163${TS}33`, name: 'Settings Shop A Tech 1' },
  tech2A: { phone: `+880164${TS}44`, local: `0164${TS}44`, name: 'Settings Shop A Tech 2' },
  ownerB: { phone: `+880165${TS}55`, local: `0165${TS}55`, name: 'Settings Shop B Owner' },
  superAdmin: { phone: `+880166${TS}66`, local: `0166${TS}66`, name: 'Settings Super Admin' },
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

async function createAndSignInTestUser(adminClient, userSpec, isSuperAdmin = false) {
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
    INSERT INTO public.users (id, mobile_number, full_name, status, password_set_at, is_platform_super_admin)
    VALUES ('${created.user.id}', '${userSpec.local}', '${userSpec.name}', 'active', now(), ${isSuperAdmin ? 'true' : 'false'});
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
  const superAdmin = await createAndSignInTestUser(admin, USERS.superAdmin, true);

  const memberOwnerA = `11111111-2222-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-2222-4aaa-8aaa-0000002${TS}`;
  const memberTech1A = `33333333-2222-4aaa-8aaa-0000003${TS}`;
  const memberTech2A = `44444444-2222-4aaa-8aaa-0000004${TS}`;
  const memberOwnerB = `55555555-2222-4bbb-8bbb-0000005${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, address, invoice_footer_note, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Settings Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'Road 4, Dhanmondi', 'Initial note', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Settings Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'Road 1, Mirpur', 'Shop B note', 'active', 'self_registration', '${ownerB.userId}');

    INSERT INTO public.organization_counters (organization_id, last_job_sequence)
    VALUES
      ('${SHOP_A_ID}', 0),
      ('${SHOP_B_ID}', 0);

    INSERT INTO public.organization_members (id, organization_id, user_id, role, status, can_collect_payment, display_name, specialization)
    VALUES
      ('${memberOwnerA}', '${SHOP_A_ID}', '${ownerA.userId}', 'owner', 'active', false, '${USERS.ownerA.name}', NULL),
      ('${memberManagerA}', '${SHOP_A_ID}', '${managerA.userId}', 'manager', 'active', false, '${USERS.managerA.name}', NULL),
      ('${memberTech1A}', '${SHOP_A_ID}', '${tech1A.userId}', 'technician', 'active', false, '${USERS.tech1A.name}', ARRAY['AC']),
      ('${memberTech2A}', '${SHOP_A_ID}', '${tech2A.userId}', 'technician', 'active', false, '${USERS.tech2A.name}', ARRAY['IPS']),
      ('${memberOwnerB}', '${SHOP_B_ID}', '${ownerB.userId}', 'owner', 'active', false, '${USERS.ownerB.name}', NULL);
  `);

  state = {
    ownerA,
    managerA,
    tech1A,
    tech2A,
    ownerB,
    superAdmin,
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
      ALTER TABLE public.support_access_sessions DISABLE TRIGGER trg_support_sessions_prevent_hard_delete;
      ALTER TABLE public.service_jobs DISABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances DISABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers DISABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history DISABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history DISABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.job_work_notes DISABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.audit_logs DISABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.staff_invitations DISABLE TRIGGER trg_staff_invitations_prevent_hard_delete;
      ALTER TABLE public.organization_counters DISABLE TRIGGER trg_organization_counters_prevent_hard_delete;
      ALTER TABLE public.organization_members DISABLE TRIGGER trg_organization_members_prevent_hard_delete;
      ALTER TABLE public.organizations DISABLE TRIGGER trg_organizations_prevent_hard_delete;
      ALTER TABLE public.users DISABLE TRIGGER trg_users_prevent_hard_delete;

      DELETE FROM public.audit_logs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.support_access_sessions WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_work_notes WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technician_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_status_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technicians WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.service_jobs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.appliances WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.customers WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.staff_invitations WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_counters WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_members WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organizations WHERE id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.users WHERE id IN (${createdUserIds.map((id) => `'${id}'`).join(', ') || "'00000000-0000-0000-0000-000000000000'"});

      ALTER TABLE public.support_access_sessions ENABLE TRIGGER trg_support_sessions_prevent_hard_delete;
      ALTER TABLE public.service_jobs ENABLE TRIGGER trg_service_jobs_prevent_hard_delete;
      ALTER TABLE public.appliances ENABLE TRIGGER trg_appliances_prevent_hard_delete;
      ALTER TABLE public.customers ENABLE TRIGGER trg_customers_prevent_hard_delete;
      ALTER TABLE public.job_technician_history ENABLE TRIGGER trg_job_technician_history_immutable;
      ALTER TABLE public.job_status_history ENABLE TRIGGER trg_job_status_history_immutable;
      ALTER TABLE public.job_work_notes ENABLE TRIGGER trg_job_work_notes_immutable;
      ALTER TABLE public.audit_logs ENABLE TRIGGER trg_audit_logs_immutable;
      ALTER TABLE public.staff_invitations ENABLE TRIGGER trg_staff_invitations_prevent_hard_delete;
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

test('Live Settings: Business Profile, Staff reuse, Role enforcement, Super Admin 1-hr Read-Only Support Access, and RLS', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const {
      SettingsApiError,
      computeEffectiveSupportSessionStatus,
      fetchLiveOrganizationProfile,
      fetchLiveSupportSessions,
      reviewSupportAccessSession,
      revokeSupportAccessSession,
      updateLiveOrganizationProfile,
    } = await vite.ssrLoadModule(
      '/src/features/settings/services/settingsApi.ts'
    );
    const {
      fetchShopStaffMembers,
      setTechnicianPaymentPermission,
      suspendShopStaff,
      TechniciansApiError,
    } = await vite.ssrLoadModule(
      '/src/features/technicians/services/techniciansApi.ts'
    );
    const { createShopCustomer } = await vite.ssrLoadModule(
      '/src/features/customers/services/customersApi.ts'
    );
    const { createShopAppliance } = await vite.ssrLoadModule(
      '/src/features/appliances/services/appliancesApi.ts'
    );
    const { createShopServiceJob } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );

    // 1. Business Profile read across roles & cross-shop isolation
    const ownerProfile = await fetchLiveOrganizationProfile(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(ownerProfile.shopName, 'Settings Test Shop A');
    assert.equal(ownerProfile.invoiceFooterNote, 'Initial note');

    const techReadsProfile = await fetchLiveOrganizationProfile(SHOP_A_ID, {
      client: state.tech1A.client,
    });
    assert.equal(techReadsProfile.shopName, 'Settings Test Shop A');

    await assert.rejects(
      () =>
        fetchLiveOrganizationProfile(SHOP_A_ID, {
          client: state.ownerB.client,
        }),
      (err) => err instanceof SettingsApiError && err.code === 'NOT_FOUND'
    );

    // 2. Business Profile Update: Owner succeeds & updates rpc_get_my_shops; Manager/Tech/ShopB blocked (42501)
    await assert.rejects(
      () =>
        updateLiveOrganizationProfile(
          SHOP_A_ID,
          {
            shopName: 'Hijacked Manager Name',
            phone: USERS.managerA.local,
            area: 'Mirpur',
            address: 'Road 1',
            invoiceFooterNote: '',
          },
          state.managerA.client
        ),
      (err) => err instanceof SettingsApiError && err.code === 'UNAUTHORIZED'
    );
    await assert.rejects(
      () =>
        updateLiveOrganizationProfile(
          SHOP_A_ID,
          {
            shopName: 'Hijacked Tech Name',
            phone: USERS.tech1A.local,
            area: 'Mirpur',
            address: 'Road 1',
            invoiceFooterNote: '',
          },
          state.tech1A.client
        ),
      (err) => err instanceof SettingsApiError && err.code === 'UNAUTHORIZED'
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

    await updateLiveOrganizationProfile(
      SHOP_A_ID,
      {
        shopName: 'Updated Dhanmondi Appliance Care',
        phone: `0179${TS}99`,
        area: 'Banani',
        address: 'House 18, Road 11, Banani',
        invoiceFooterNote: '60-day service warranty included',
      },
      state.ownerA.client
    );

    const updatedProfile = await fetchLiveOrganizationProfile(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(updatedProfile.shopName, 'Updated Dhanmondi Appliance Care');
    assert.equal(updatedProfile.area, 'Banani');
    assert.equal(updatedProfile.invoiceFooterNote, '60-day service warranty included');

    const { data: myShopsAfter } = await state.ownerA.client.rpc('rpc_get_my_shops');
    assert.equal(myShopsAfter?.[0]?.shop_name, 'Updated Dhanmondi Appliance Care');

    // 3. Staff Management Reuse + Owner Protections + Primary/Supporting Tech RLS scoping
    const cust = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Tariq Settings Customer',
        phone: `0175${TS}01`,
        alternativePhone: '',
        address: 'Banani',
        area: 'Banani',
        notes: '',
      },
      state.ownerA.client
    );
    const appId = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceType: 'AC',
        brand: 'LG',
        model: 'LS18',
        serialNumber: 'LG-SET-1',
        purchaseDate: '2025-01-01',
        installationDate: '2025-01-02',
        warrantyStartDate: '2025-01-02',
        warrantyExpiryDate: '2027-01-02',
        installationAddress: 'Banani',
        notes: '',
      },
      state.ownerA.client
    );
    await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId: appId,
        serviceType: 'Repair',
        issueSummary: 'Shared primary and supporting job',
        priority: 'Normal',
        scheduledDate: '2026-12-26',
        scheduledTime: '11:00',
        primaryTechnicianId: state.memberTech1A,
        supportingTechnicianIds: [state.memberTech2A],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    const ownerStaff = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(ownerStaff.length, 4);

    // Primary Tech 1 & Supporting Tech 2 only see themselves + each other (shared active job), never Owner/Manager
    const tech1Staff = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.tech1A.client,
    });
    assert.equal(tech1Staff.length, 2);
    assert.ok(tech1Staff.every((m) => m.role === 'technician'));

    // Manager CANNOT toggle payment permission or suspend staff; Owner cannot suspend self
    await assert.rejects(
      () =>
        setTechnicianPaymentPermission(
          SHOP_A_ID,
          state.memberTech1A,
          true,
          'Manager unauthorized',
          state.managerA.client
        ),
      (err) => err instanceof TechniciansApiError && err.code === 'UNAUTHORIZED'
    );
    await assert.rejects(
      () =>
        suspendShopStaff(
          SHOP_A_ID,
          state.memberOwnerA,
          'Cannot suspend owner',
          state.ownerA.client
        ),
      (err) => err instanceof TechniciansApiError && err.code === 'OWNER_PROTECTED'
    );

    await setTechnicianPaymentPermission(
      SHOP_A_ID,
      state.memberTech1A,
      true,
      'Owner enabled from Settings',
      state.ownerA.client
    );

    // 4. Super Admin Support Access: Consent, 1-hour Expiry, Read-Only Enforcement, Revoke & Audit Logs
    // Before consent: Super Admin audited read denied
    const { data: beforeConsentRead } = await state.superAdmin.client.rpc(
      'rpc_audited_support_read',
      { p_organization_id: SHOP_A_ID, p_entity: 'customers' }
    );
    assert.equal(beforeConsentRead?.allowed, false);

    // Super Admin requests access
    const { data: supSessionId1, error: reqErr1 } =
      await state.superAdmin.client.rpc('rpc_request_support_access', {
        p_organization_id: SHOP_A_ID,
        p_reason: 'Diagnose invoice mismatch',
      });
    assert.ifError(reqErr1);
    assert.ok(supSessionId1);

    // Manager CANNOT view or approve support sessions
    const mgrSessions = await fetchLiveSupportSessions(SHOP_A_ID, {
      client: state.managerA.client,
      memberRole: 'manager',
    });
    assert.deepEqual(mgrSessions, []);
    const { data: mgrDirectSup } = await state.managerA.client
      .from('support_access_sessions')
      .select('id')
      .eq('organization_id', SHOP_A_ID);
    assert.equal(mgrDirectSup?.length ?? 0, 0);

    await assert.rejects(
      () =>
        reviewSupportAccessSession(
          SHOP_A_ID,
          supSessionId1,
          { approve: true, durationMinutes: 60 },
          state.managerA.client
        ),
      (err) => err instanceof SettingsApiError && err.code === 'UNAUTHORIZED'
    );

    // Shop B Owner CANNOT approve Shop A support session
    await assert.rejects(
      () =>
        reviewSupportAccessSession(
          SHOP_A_ID,
          supSessionId1,
          { approve: true, durationMinutes: 60 },
          state.ownerB.client
        ),
      (err) => err instanceof SettingsApiError && err.code === 'UNAUTHORIZED'
    );

    // Raw DB RPC rejects duration > 60 min
    const { error: over60Err } = await state.ownerA.client.rpc(
      'rpc_approve_support_access',
      {
        p_organization_id: SHOP_A_ID,
        p_session_id: supSessionId1,
        p_duration_minutes: 61,
        p_approve: true,
      }
    );
    assert.ok(over60Err);

    // Owner A approves for 60 minutes (read-only)
    const approved = await reviewSupportAccessSession(
      SHOP_A_ID,
      supSessionId1,
      { approve: true, durationMinutes: 60 },
      state.ownerA.client
    );
    assert.equal(approved.status, 'active');

    const ownerSessionsActive = await fetchLiveSupportSessions(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    assert.equal(ownerSessionsActive[0]?.effectiveStatus, 'active');

    // During active session, Super Admin CAN read customers via audited RPC, CANNOT mutate!
    const { data: activeRead } = await state.superAdmin.client.rpc(
      'rpc_audited_support_read',
      { p_organization_id: SHOP_A_ID, p_entity: 'customers' }
    );
    assert.equal(activeRead?.allowed, true);
    assert.equal(activeRead?.data?.length, 1);

    await assert.rejects(
      () =>
        createShopCustomer(
          SHOP_A_ID,
          {
            name: 'Super Admin Mutate Attempt',
            phone: `0175${TS}99`,
            alternativePhone: '',
            address: 'X',
            area: 'Banani',
            notes: '',
          },
          state.superAdmin.client
        )
    );

    // Owner revokes immediately -> Super Admin access immediately blocked
    const revokedStatus = await revokeSupportAccessSession(
      SHOP_A_ID,
      supSessionId1,
      'Completed diagnosis',
      state.ownerA.client
    );
    assert.equal(revokedStatus, 'revoked_by_owner');

    const { data: afterRevokeRead } = await state.superAdmin.client.rpc(
      'rpc_audited_support_read',
      { p_organization_id: SHOP_A_ID, p_entity: 'customers' }
    );
    assert.equal(afterRevokeRead?.allowed, false);

    // Second request: test automatic 1-hour expiry enforcement on server & UI helper
    const { data: supSessionId2, error: reqErr2 } =
      await state.superAdmin.client.rpc('rpc_request_support_access', {
        p_organization_id: SHOP_A_ID,
        p_reason: 'Check expiry enforcement',
      });
    assert.ifError(reqErr2);
    await reviewSupportAccessSession(
      SHOP_A_ID,
      supSessionId2,
      { approve: true, durationMinutes: 60 },
      state.ownerA.client
    );

    // Backdate starts_at and expires_at together (keeps expires_at > starts_at constraint valid) past now()
    psqlExec(`
      UPDATE public.support_access_sessions
      SET starts_at = now() - interval '62 minutes',
          expires_at = now() - interval '2 minutes'
      WHERE id = '${supSessionId2}';
    `);

    const ownerSessionsExpired = await fetchLiveSupportSessions(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    const expSessionView = ownerSessionsExpired.find((s) => s.id === supSessionId2);
    assert.equal(expSessionView?.effectiveStatus, 'expired');
    assert.equal(
      computeEffectiveSupportSessionStatus(
        'active',
        expSessionView?.expiresAt ?? null
      ),
      'expired'
    );

    const { data: afterExpiryRead } = await state.superAdmin.client.rpc(
      'rpc_audited_support_read',
      { p_organization_id: SHOP_A_ID, p_entity: 'customers' }
    );
    assert.equal(afterExpiryRead?.allowed, false);

    // 5. Direct writes blocked & audit_logs recorded
    const { error: directOrgUpdateErr } = await state.ownerA.client
      .from('organizations')
      .update({ name: 'Direct Bypass Name' })
      .eq('id', SHOP_A_ID);
    assert.ok(directOrgUpdateErr);

    const { error: directSupInsertErr } = await state.ownerA.client
      .from('support_access_sessions')
      .insert({
        organization_id: SHOP_A_ID,
        super_admin_user_id: state.superAdmin.userId,
        reason: 'Direct bypass',
      });
    assert.ok(directSupInsertErr);

    const auditActionsRaw = psqlExec(`
      SELECT string_agg(DISTINCT action, ',')
      FROM public.audit_logs
      WHERE organization_id = '${SHOP_A_ID}'
        AND entity_type IN ('organization', 'support_access_session', 'organization_member');
    `);
    const actions = new Set(auditActionsRaw.split(','));
    for (const expectedAction of [
      'shop_profile_updated',
      'technician_payment_permission_updated',
      'support_requested',
      'support_approved',
      'support_revoked',
      'support_expired',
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
