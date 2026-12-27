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

const TEST_PASSWORD = 'StaffLiveTest#2026!';
const TS = Date.now().toString().slice(-5);

const SHOP_A_ID = `aaaaaaaa-9999-4aaa-8aaa-0000000${TS}`;
const SHOP_B_ID = `bbbbbbbb-9999-4bbb-8bbb-0000000${TS}`;

const USERS = {
  ownerA: { phone: `+880151${TS}11`, local: `0151${TS}11`, name: 'Staff Shop A Owner' },
  managerA: { phone: `+880152${TS}22`, local: `0152${TS}22`, name: 'Staff Shop A Manager' },
  tech1A: { phone: `+880153${TS}33`, local: `0153${TS}33`, name: 'Staff Shop A Tech 1' },
  tech2A: { phone: `+880154${TS}44`, local: `0154${TS}44`, name: 'Staff Shop A Tech 2' },
  ownerB: { phone: `+880155${TS}55`, local: `0155${TS}55`, name: 'Staff Shop B Owner' },
};

const INVITED_USER = {
  phone: `+880156${TS}66`,
  local: `0156${TS}66`,
  name: 'Staff Invited Tech',
};

const EXPIRED_INVITE_PHONE = `0157${TS}77`;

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

  const memberOwnerA = `11111111-9999-4aaa-8aaa-0000001${TS}`;
  const memberManagerA = `22222222-9999-4aaa-8aaa-0000002${TS}`;
  const memberTech1A = `33333333-9999-4aaa-8aaa-0000003${TS}`;
  const memberTech2A = `44444444-9999-4aaa-8aaa-0000004${TS}`;
  const memberOwnerB = `55555555-9999-4bbb-8bbb-0000005${TS}`;

  psqlExec(`
    INSERT INTO public.organizations (id, name, phone, area, status, created_via, created_by_user_id)
    VALUES
      ('${SHOP_A_ID}', 'Staff Test Shop A', '${USERS.ownerA.local}', 'Dhanmondi', 'active', 'self_registration', '${ownerA.userId}'),
      ('${SHOP_B_ID}', 'Staff Test Shop B', '${USERS.ownerB.local}', 'Mirpur', 'active', 'self_registration', '${ownerB.userId}');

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
      ALTER TABLE public.job_bills DISABLE TRIGGER trg_job_bills_prevent_hard_delete;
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

      DELETE FROM public.otp_verifications WHERE mobile_number IN ('${INVITED_USER.local}', '${EXPIRED_INVITE_PHONE}');
      DELETE FROM public.job_work_notes WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technician_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_status_history WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_technicians WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.job_bills WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.service_jobs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.appliances WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.customers WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.staff_invitations WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.audit_logs WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_counters WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organization_members WHERE organization_id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.organizations WHERE id IN ('${SHOP_A_ID}', '${SHOP_B_ID}');
      DELETE FROM public.users WHERE full_name IN (
        'Staff Shop A Owner',
        'Staff Shop A Manager',
        'Staff Shop A Tech 1',
        'Staff Shop A Tech 2',
        'Staff Shop B Owner',
        'Staff Invited Tech'
      );

      ALTER TABLE public.job_bills ENABLE TRIGGER trg_job_bills_prevent_hard_delete;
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
  } catch (cleanupErr) {
    console.error('[technicians-live-e2e cleanup warning]', cleanupErr);
  }

  for (const uid of createdUserIds) {
    await admin?.auth.admin.deleteUser(uid).catch(() => {});
  }
});

test('Technicians & Staff live Supabase CRUD, invitations, Owner protection, canCollectPayment, Service Job integrity, and RLS', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const {
      cancelShopStaffInvitation,
      deactivateShopStaff,
      fetchShopStaffInvitations,
      fetchShopStaffMembers,
      fetchShopTechniciansRoster,
      inviteShopStaff,
      reactivateShopStaff,
      setTechnicianPaymentPermission,
      suspendShopStaff,
      TechniciansApiError,
      updateShopStaffRole,
    } = await vite.ssrLoadModule(
      '/src/features/technicians/services/techniciansApi.ts'
    );
    const { createShopCustomer } = await vite.ssrLoadModule(
      '/src/features/customers/services/customersApi.ts'
    );
    const { createShopAppliance } = await vite.ssrLoadModule(
      '/src/features/appliances/services/appliancesApi.ts'
    );
    const {
      assignShopJobTechnicians,
      createShopServiceJob,
      fetchShopServiceJobs,
      ServiceJobsApiError,
    } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );

    // 1. Owner and Manager can read all 4 shop members; Technician sees ONLY self (no shared jobs yet)
    const ownerMembers = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(ownerMembers.length, 4);

    const managerMembers = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.managerA.client,
    });
    assert.equal(managerMembers.length, 4);

    const tech1Members = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.tech1A.client,
    });
    assert.equal(tech1Members.length, 1);
    assert.equal(tech1Members[0].id, state.memberTech1A);

    // Shop B Owner sees 0 Shop A members or invitations
    const crossShopMembers = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.ownerB.client,
    });
    assert.equal(crossShopMembers.length, 0);

    const crossShopInvites = await fetchShopStaffInvitations(SHOP_A_ID, {
      client: state.ownerB.client,
    });
    assert.equal(crossShopInvites.length, 0);

    // 2. Owner-only restrictions: Manager, Technician, and Shop B Owner cannot mutate staff/permissions
    for (const actorClient of [
      state.managerA.client,
      state.tech1A.client,
      state.ownerB.client,
    ]) {
      await assert.rejects(
        () =>
          inviteShopStaff(
            SHOP_A_ID,
            {
              name: 'Unauthorized Invite',
              mobileNumber: `0191${TS}11`,
              targetRole: 'technician',
              canCollectPayment: false,
              specializations: ['AC'],
            },
            actorClient
          ),
        (err) => err instanceof TechniciansApiError && err.code === 'UNAUTHORIZED'
      );

      await assert.rejects(
        () =>
          setTechnicianPaymentPermission(
            SHOP_A_ID,
            state.memberTech2A,
            true,
            'Unauthorized toggle',
            actorClient
          ),
        (err) => err instanceof TechniciansApiError && err.code === 'UNAUTHORIZED'
      );

      await assert.rejects(
        () =>
          suspendShopStaff(
            SHOP_A_ID,
            state.memberTech2A,
            'Unauthorized suspend',
            actorClient
          ),
        (err) => err instanceof TechniciansApiError && err.code === 'UNAUTHORIZED'
      );

      await assert.rejects(
        () =>
          updateShopStaffRole(
            SHOP_A_ID,
            state.memberTech2A,
            'manager',
            'Unauthorized role edit',
            actorClient
          ),
        (err) => err instanceof TechniciansApiError && err.code === 'UNAUTHORIZED'
      );
    }

    // 3. Owner protection: Owner cannot be suspended, deactivated, or have role changed
    await assert.rejects(
      () =>
        suspendShopStaff(
          SHOP_A_ID,
          state.memberOwnerA,
          'Attempt suspend owner',
          state.ownerA.client
        ),
      (err) =>
        err instanceof TechniciansApiError && err.code === 'OWNER_PROTECTED'
    );

    await assert.rejects(
      () =>
        deactivateShopStaff(
          SHOP_A_ID,
          state.memberOwnerA,
          'Attempt deactivate owner',
          state.ownerA.client
        ),
      (err) =>
        err instanceof TechniciansApiError && err.code === 'OWNER_PROTECTED'
    );

    await assert.rejects(
      () =>
        updateShopStaffRole(
          SHOP_A_ID,
          state.memberOwnerA,
          'manager',
          'Attempt downgrade owner',
          state.ownerA.client
        ),
      (err) =>
        err instanceof TechniciansApiError && err.code === 'OWNER_PROTECTED'
    );

    // 4. Staff Invitation flow: invite, duplicate check, expired/cancelled rejection, OTP invite acceptance
    const inv1 = await inviteShopStaff(
      SHOP_A_ID,
      {
        name: INVITED_USER.name,
        mobileNumber: INVITED_USER.local,
        targetRole: 'technician',
        canCollectPayment: true,
        specializations: ['AC', 'Water Purifier'],
        expiresHours: 48,
      },
      state.ownerA.client
    );
    assert.ok(inv1.invitationId);
    assert.ok(inv1.acceptInvitePath.startsWith('/accept-invite?invitationId='));

    // Duplicate pending invitation for same number blocked
    await assert.rejects(
      () =>
        inviteShopStaff(
          SHOP_A_ID,
          {
            name: 'Duplicate Candidate',
            mobileNumber: INVITED_USER.local,
            targetRole: 'technician',
            canCollectPayment: false,
            specializations: ['AC'],
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof TechniciansApiError &&
        err.code === 'DUPLICATE_MEMBER_OR_INVITE'
    );

    // Cannot invite an already-active member
    await assert.rejects(
      () =>
        inviteShopStaff(
          SHOP_A_ID,
          {
            name: USERS.tech1A.name,
            mobileNumber: USERS.tech1A.local,
            targetRole: 'technician',
            canCollectPayment: false,
            specializations: ['AC'],
          },
          state.ownerA.client
        ),
      (err) =>
        err instanceof TechniciansApiError &&
        err.code === 'DUPLICATE_MEMBER_OR_INVITE'
    );

    // Verify Manager gets 0 invitation rows from RLS, while Owner sees the pending invite
    const mgrInvitesDirect = await fetchShopStaffInvitations(SHOP_A_ID, {
      client: state.managerA.client,
    });
    assert.equal(mgrInvitesDirect.length, 0);

    const ownerInvitesBefore = await fetchShopStaffInvitations(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    assert.equal(ownerInvitesBefore.length, 1);
    assert.equal(ownerInvitesBefore[0].effectiveStatus, 'pending');

    // Test expired & cancelled invitation rejection via RPC acceptance
    const expiredInviteId = await inviteShopStaff(
      SHOP_A_ID,
      {
        name: 'Expired Candidate',
        mobileNumber: EXPIRED_INVITE_PHONE,
        targetRole: 'manager',
        canCollectPayment: true, // coerced to false for manager
        specializations: [],
      },
      state.ownerA.client
    );
    psqlExec(`
      UPDATE public.staff_invitations
      SET expires_at = created_at + interval '1 second'
      WHERE id = '${expiredInviteId.invitationId}';
    `);
    await new Promise((r) => setTimeout(r, 1100));

    const { error: expiredAcceptErr } = await admin.rpc(
      'rpc_accept_staff_invite',
      {
        p_invitation_id: expiredInviteId.invitationId,
        p_otp_id: 9999999,
        p_user_id: state.ownerA.userId,
      }
    );
    assert.ok(expiredAcceptErr);
    assert.match(expiredAcceptErr.message, /expired/i);

    await cancelShopStaffInvitation(
      SHOP_A_ID,
      expiredInviteId.invitationId,
      'Candidate did not join',
      state.ownerA.client
    );

    // Accepting cancelled invite fails
    const { error: cancelledAcceptErr } = await admin.rpc(
      'rpc_accept_staff_invite',
      {
        p_invitation_id: expiredInviteId.invitationId,
        p_otp_id: 9999999,
        p_user_id: state.ownerA.userId,
      }
    );
    assert.ok(cancelledAcceptErr);
    assert.match(cancelledAcceptErr.message, /cancelled/i);

    // Complete genuine OTP + Invitation acceptance for INVITED_USER via existing Phase 2 RPCs
    const { data: reqOtpData, error: reqOtpErr } = await admin.rpc(
      'rpc_request_otp',
      {
        p_mobile_number: INVITED_USER.local,
        p_purpose: 'staff_invitation',
        p_otp_code: '654321',
        p_ttl_minutes: 10,
        p_ip_address: '127.0.0.1',
      }
    );
    assert.equal(reqOtpErr, null);
    const reqOtpRow = Array.isArray(reqOtpData) ? reqOtpData[0] : reqOtpData;

    const { data: verifyData, error: verifyErr } = await admin.rpc(
      'rpc_verify_otp',
      {
        p_mobile_number: INVITED_USER.local,
        p_purpose: 'staff_invitation',
        p_otp_code: '654321',
      }
    );
    assert.equal(verifyErr, null);
    const verifyRow = Array.isArray(verifyData) ? verifyData[0] : verifyData;

    const { data: authCreated, error: authCreateErr } =
      await admin.auth.admin.createUser({
        phone: INVITED_USER.phone,
        password: TEST_PASSWORD,
        phone_confirm: true,
        user_metadata: { full_name: INVITED_USER.name },
      });
    assert.equal(authCreateErr, null);
    createdUserIds.push(authCreated.user.id);

    const { data: acceptRows, error: acceptErr } = await admin.rpc(
      'rpc_accept_staff_invite',
      {
        p_invitation_id: inv1.invitationId,
        p_otp_id: verifyRow.otp_id ?? reqOtpRow.otp_id,
        p_user_id: authCreated.user.id,
      }
    );
    assert.equal(acceptErr, null);
    const accepted = Array.isArray(acceptRows) ? acceptRows[0] : acceptRows;
    assert.equal(accepted.assigned_role, 'technician');

    const techsAfterInvite = await fetchShopTechniciansRoster(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(techsAfterInvite.length, 3);
    const newTechMember = techsAfterInvite.find(
      (item) => item.id === accepted.member_id
    );
    assert.ok(newTechMember);
    assert.equal(newTechMember.canCollectPayment, true);
    assert.deepEqual(newTechMember.specializations, ['AC', 'Water Purifier']);

    // 5. canCollectPayment permission management (Owner only, technician only)
    await setTechnicianPaymentPermission(
      SHOP_A_ID,
      state.memberTech2A,
      true,
      'Allowed for urgent field cash',
      state.ownerA.client
    );
    const afterAllow = await fetchShopTechniciansRoster(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    assert.equal(
      afterAllow.find((item) => item.id === state.memberTech2A)?.canCollectPayment,
      true
    );

    // Setting payment permission on a Manager is blocked (22023)
    await assert.rejects(
      () =>
        setTechnicianPaymentPermission(
          SHOP_A_ID,
          state.memberManagerA,
          true,
          'Not allowed for manager',
          state.ownerA.client
        ),
      (err) => err instanceof TechniciansApiError && err.code === 'INVALID_INPUT'
    );

    // 6. Staff role update by Owner (technician <-> manager clears can_collect_payment)
    await updateShopStaffRole(
      SHOP_A_ID,
      accepted.member_id,
      'manager',
      'Promoted to shift manager',
      state.ownerA.client
    );
    const staffAfterPromo = await fetchShopStaffMembers(SHOP_A_ID, {
      client: state.ownerA.client,
    });
    const promoted = staffAfterPromo.find((m) => m.id === accepted.member_id);
    assert.equal(promoted?.role, 'manager');
    assert.equal(promoted?.canCollectPayment, false);

    // 7. Service Job Relationship Integrity across Suspend & Reactivate
    const cust = await createShopCustomer(
      SHOP_A_ID,
      {
        name: 'Tahmidul Islam',
        phone: `0179${TS}01`,
        alternativePhone: '',
        address: 'Road 4, Dhanmondi',
        area: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const app = await createShopAppliance(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceType: 'AC',
        brand: 'Daikin',
        model: 'FTKF50',
        serialNumber: 'DK-101',
        purchaseDate: '2025-07-01',
        installationDate: '2025-07-02',
        warrantyStartDate: '2025-07-02',
        warrantyExpiryDate: '2027-07-02',
        installationAddress: 'Dhanmondi',
        notes: '',
      },
      state.ownerA.client
    );
    const jobRes = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId: app,
        serviceType: 'Repair',
        issueSummary: 'PCB sensor error',
        priority: 'Normal',
        scheduledDate: '2026-12-28',
        scheduledTime: '11:00',
        primaryTechnicianId: state.memberTech1A,
        supportingTechnicianIds: [state.memberTech2A],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );

    // Require reason when suspending
    await assert.rejects(
      () =>
        suspendShopStaff(
          SHOP_A_ID,
          state.memberTech1A,
          '   ',
          state.ownerA.client
        ),
      (err) => err instanceof TechniciansApiError && err.code === 'REASON_REQUIRED'
    );

    await suspendShopStaff(
      SHOP_A_ID,
      state.memberTech1A,
      'Medical leave 7 days',
      state.ownerA.client
    );

    // Historical & active job assignment remains 100% intact after suspension
    const jobsAfterSuspend = await fetchShopServiceJobs(SHOP_A_ID, {
      client: state.ownerA.client,
      memberRole: 'owner',
    });
    const preservedJob = jobsAfterSuspend.find((j) => j.id === jobRes.jobId);
    assert.ok(preservedJob);
    assert.equal(preservedJob.primaryTechnicianId, state.memberTech1A);
    assert.deepEqual(preservedJob.supportingTechnicianIds, [state.memberTech2A]);

    // Suspended tech cannot be newly assigned to another job
    const unassignedJob = await createShopServiceJob(
      SHOP_A_ID,
      {
        customerId: cust.customerId,
        applianceId: app,
        serviceType: 'Checkup',
        issueSummary: 'Second visit check',
        priority: 'Normal',
        scheduledDate: '2026-12-29',
        scheduledTime: '',
        primaryTechnicianId: '',
        supportingTechnicianIds: [],
        estimatedCharge: '',
        notes: '',
      },
      state.ownerA.client
    );
    await assert.rejects(
      () =>
        assignShopJobTechnicians(
          SHOP_A_ID,
          unassignedJob.jobId,
          state.memberTech1A,
          [],
          'Should fail while suspended',
          state.ownerA.client
        ),
      (err) =>
        err instanceof ServiceJobsApiError && err.code === 'INACTIVE_TECHNICIAN'
    );

    // Reactivate restores active status and assignability
    await reactivateShopStaff(
      SHOP_A_ID,
      state.memberTech1A,
      'Back from leave',
      state.ownerA.client
    );
    const assignedAgain = await assignShopJobTechnicians(
      SHOP_A_ID,
      unassignedJob.jobId,
      state.memberTech1A,
      [],
      'Assigned after reactivation',
      state.ownerA.client
    );
    assert.equal(assignedAgain.newJobStatus, 'Assigned');

    // 8. Direct unauthorized writes blocked by RLS/table grants
    const { error: directMemberInsertErr } = await state.ownerA.client
      .from('organization_members')
      .insert({
        organization_id: SHOP_A_ID,
        user_id: state.ownerB.userId,
        role: 'technician',
      });
    assert.ok(directMemberInsertErr);

    const { error: directMemberUpdateErr } = await state.ownerA.client
      .from('organization_members')
      .update({ can_collect_payment: true })
      .eq('id', state.memberTech2A);
    assert.ok(directMemberUpdateErr);

    const { error: directMemberDeleteErr } = await state.ownerA.client
      .from('organization_members')
      .delete()
      .eq('id', state.memberTech2A);
    assert.ok(directMemberDeleteErr);

    const { error: directInviteInsertErr } = await state.ownerA.client
      .from('staff_invitations')
      .insert({
        organization_id: SHOP_A_ID,
        invitee_name: 'Bypass Invite',
        mobile_number: `0188${TS}88`,
        target_role: 'technician',
        expires_at: '2027-01-01T00:00:00Z',
        invited_by_user_id: state.ownerA.userId,
      });
    assert.ok(directInviteInsertErr);

    // 9. Verify audit logs recorded for invitations & staff lifecycle
    const auditActionsRaw = psqlExec(`
      SELECT string_agg(DISTINCT action, ',')
      FROM public.audit_logs
      WHERE organization_id = '${SHOP_A_ID}'
        AND entity_type IN ('staff_invitation', 'organization_member');
    `);
    const actions = new Set(auditActionsRaw.split(','));
    for (const expectedAction of [
      'staff_invited',
      'staff_invite_accepted',
      'staff_invite_cancelled',
      'staff_suspended',
      'staff_reactivated',
      'staff_role_updated',
      'technician_payment_permission_updated',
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
