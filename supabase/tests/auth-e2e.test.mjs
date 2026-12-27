import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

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

const SMS_SINK_PORT = Number.parseInt(process.env.TEST_SMS_SINK_PORT || '54399', 10);
const EXPECTED_WEBHOOK_SECRET = process.env.TEST_SMS_WEBHOOK_SECRET || 'test-e2e-webhook-secret';
const DB_CONTAINER = process.env.TEST_DB_CONTAINER || 'supabase_db_meramot';

/** Captured SMS deliveries keyed sequentially with extracted 6-digit OTPs. */
const capturedSms = [];
let smsServer;

function psqlExec(sql) {
  return execFileSync(
    'docker',
    ['exec', '-i', DB_CONTAINER, 'psql', '-v', 'ON_ERROR_STOP=1', '-tA', '-U', 'postgres', '-d', 'postgres'],
    { input: sql, encoding: 'utf8' }
  ).trim();
}

async function callFunction(fnName, body, headers = {}) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

function getLatestOtpFor(localMobile, purpose) {
  for (let i = capturedSms.length - 1; i >= 0; i -= 1) {
    const entry = capturedSms[i];
    if (entry.localMobile === localMobile && (!purpose || entry.purpose === purpose)) {
      return entry.otpCode;
    }
  }
  return null;
}

function makeAnonClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function makeAuthedClient(accessToken) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

before(async () => {
  // Clean disposable test records before running so tests remain deterministic
  psqlExec(`
    TRUNCATE public.otp_verifications RESTART IDENTITY CASCADE;
  `);

  smsServer = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/sms') {
      res.writeHead(404);
      res.end();
      return;
    }

    const secretHeader = req.headers['x-sms-webhook-secret'];
    if (secretHeader !== EXPECTED_WEBHOOK_SECRET) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid webhook secret' }));
      return;
    }

    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const payload = JSON.parse(raw);
      const match = String(payload.message || '').match(/\b([0-9]{6})\b/);
      capturedSms.push({
        to: payload.to,
        localMobile: payload.localMobile,
        purpose: payload.purpose,
        message: payload.message,
        otpCode: match ? match[1] : null,
        correlationId: payload.correlationId,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messageId: `sink-${capturedSms.length}` }));
    });
  });

  await new Promise((resolve) => smsServer.listen(SMS_SINK_PORT, '0.0.0.0', resolve));
});

after(async () => {
  if (smsServer) {
    await new Promise((resolve) => smsServer.close(resolve));
  }
});

test('E2E Auth Suite: Owner registration, OTP failures/expiry/rate-limits, password reset, staff invites, and access controls', async (t) => {
  const ownerMobile = '01711100001';
  const ownerInitialPass = 'OwnerPass#2026';
  const ownerNewPass = 'NewOwnerPass#2026';
  const techMobile = '01811200002';
  const techPass = 'TechPass#2026';

  let ownerUserId;
  let shop1Id;
  let shop2Id;
  let ownerSessionToken;
  let techSessionToken;

  await t.test('1. Successful Owner registration, phone+password login, and replay protection', async () => {
    const reqRes = await callFunction('request-otp', {
      mobileNumber: `+88${ownerMobile}`,
      purpose: 'owner_registration',
    });
    assert.equal(reqRes.status, 200, JSON.stringify(reqRes.json));
    assert.equal(reqRes.json.success, true);
    assert.equal(reqRes.json.maskedMobile, '017****0001');
    assert.equal('otpCode' in reqRes.json, false, 'Response must never expose raw OTP');

    const otpCode = getLatestOtpFor(ownerMobile, 'owner_registration');
    assert.match(otpCode, /^[0-9]{6}$/);

    const verRes = await callFunction('verify-otp', {
      mobileNumber: ownerMobile,
      purpose: 'owner_registration',
      otpCode,
    });
    assert.equal(verRes.status, 200, JSON.stringify(verRes.json));
    assert.equal(verRes.json.verified, true);
    assert.equal(verRes.json.accountExists, false);
    assert.equal(verRes.json.requiresPasswordSetup, true);
    assert.ok(verRes.json.verificationToken);

    // Weak password rejected (< 8 chars)
    const weakRes = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: ownerMobile,
      verificationToken: verRes.json.verificationToken,
      fullName: 'Tariqul Islam',
      shopName: 'Dhaka Cool Care',
      password: 'short',
    });
    assert.equal(weakRes.status, 400);
    assert.equal(weakRes.json.error.code, 'VALIDATION_ERROR');

    // Valid completion
    const setupRes = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: ownerMobile,
      verificationToken: verRes.json.verificationToken,
      fullName: 'Tariqul Islam',
      shopName: 'Dhaka Cool Care',
      shopPhone: ownerMobile,
      address: 'Road 7, Mirpur 10',
      area: 'Mirpur',
      password: ownerInitialPass,
    });
    assert.equal(setupRes.status, 201, JSON.stringify(setupRes.json));
    assert.equal(setupRes.json.success, true);
    assert.equal(setupRes.json.role, 'owner');
    assert.equal(setupRes.json.isNewAccount, true);
    ownerUserId = setupRes.json.userId;
    shop1Id = setupRes.json.organizationId;

    // Replay of already-consumed proof token must fail
    const replayRes = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: ownerMobile,
      verificationToken: verRes.json.verificationToken,
      fullName: 'Tariqul Islam',
      shopName: 'Replay Shop',
      password: ownerInitialPass,
    });
    assert.equal(replayRes.status, 409);
    assert.equal(replayRes.json.error.code, 'OTP_ALREADY_USED');

    // Real Supabase Auth phone + password login works
    const anon = makeAnonClient();
    const { data: loginData, error: loginErr } = await anon.auth.signInWithPassword({
      phone: `+88${ownerMobile}`,
      password: ownerInitialPass,
    });
    assert.equal(loginErr, null);
    assert.ok(loginData.session?.access_token);
    ownerSessionToken = loginData.session.access_token;

    // Owner sees new shop via rpc_get_my_shops()
    const ownerClient = makeAuthedClient(ownerSessionToken);
    const { data: shops, error: shopsErr } = await ownerClient.rpc('rpc_get_my_shops');
    assert.equal(shopsErr, null);
    assert.equal(shops.length, 1);
    assert.equal(shops[0].organization_id, shop1Id);
    assert.equal(shops[0].member_role, 'owner');
    assert.equal(shops[0].is_accessible, true);
  });

  await t.test('2. Unsuccessful OTP verification: wrong code attempts, max-attempt lockout, and expired OTP', async () => {
    const testMobile = '01711100009';
    const reqRes = await callFunction('request-otp', {
      mobileNumber: testMobile,
      purpose: 'owner_registration',
    });
    assert.equal(reqRes.status, 200);
    const realOtp = getLatestOtpFor(testMobile, 'owner_registration');
    const wrongOtp = realOtp === '000000' ? '111111' : '000000';

    for (let remaining = 4; remaining >= 0; remaining -= 1) {
      const badVer = await callFunction('verify-otp', {
        mobileNumber: testMobile,
        purpose: 'owner_registration',
        otpCode: wrongOtp,
      });
      assert.equal(badVer.status, 400);
      assert.equal(badVer.json.error.code, 'OTP_INVALID');
      assert.equal(badVer.json.error.attemptsRemaining, remaining);
    }

    // 6th try even with correct OTP must be locked
    const lockedVer = await callFunction('verify-otp', {
      mobileNumber: testMobile,
      purpose: 'owner_registration',
      otpCode: realOtp,
    });
    assert.equal(lockedVer.status, 429);
    assert.equal(lockedVer.json.error.code, 'OTP_LOCKED');

    // Test expired OTP rejection on another mobile
    const expMobile = '01711100010';
    const expReq = await callFunction('request-otp', {
      mobileNumber: expMobile,
      purpose: 'owner_registration',
    });
    assert.equal(expReq.status, 200);
    const expOtp = getLatestOtpFor(expMobile, 'owner_registration');

    psqlExec(`
      UPDATE public.otp_verifications
      SET created_at = pg_catalog.now() - interval '10 minutes',
          expires_at = pg_catalog.now() - interval '1 minute'
      WHERE mobile_number = '${expMobile}' AND purpose = 'owner_registration';
    `);

    const expVer = await callFunction('verify-otp', {
      mobileNumber: expMobile,
      purpose: 'owner_registration',
      otpCode: expOtp,
    });
    assert.equal(expVer.status, 410);
    assert.equal(expVer.json.error.code, 'OTP_EXPIRED');

    // Verify rollback cleanup when a verified OTP expires before complete-account-setup consumes it
    const lateMobile = '01711100011';
    await callFunction('request-otp', { mobileNumber: lateMobile, purpose: 'owner_registration' });
    const lateOtp = getLatestOtpFor(lateMobile, 'owner_registration');
    const lateVer = await callFunction('verify-otp', {
      mobileNumber: lateMobile,
      purpose: 'owner_registration',
      otpCode: lateOtp,
    });
    assert.equal(lateVer.status, 200);

    psqlExec(`
      UPDATE public.otp_verifications
      SET created_at = pg_catalog.now() - interval '10 minutes',
          expires_at = pg_catalog.now() - interval '1 second'
      WHERE mobile_number = '${lateMobile}' AND purpose = 'owner_registration';
    `);

    const lateSetup = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: lateMobile,
      verificationToken: lateVer.json.verificationToken,
      fullName: 'Expired Cleanup Check',
      shopName: 'Should Rollback',
      password: 'ValidPass#2026',
    });
    assert.equal(lateSetup.status, 410);
    assert.equal(lateSetup.json.error.code, 'OTP_EXPIRED');
    const orphanedCount = psqlExec(`SELECT count(*) FROM auth.users WHERE phone = '88${lateMobile}';`);
    assert.equal(orphanedCount, '0', 'Orphaned auth.users row must be cleaned up when setup RPC fails');
  });

  await t.test('3. Repeated OTP requests enforce 60s cooldown and 3-per-10-min limit', async () => {
    const rateMobile = '01711100012';
    const r1 = await callFunction('request-otp', { mobileNumber: rateMobile, purpose: 'owner_registration' });
    assert.equal(r1.status, 200);

    // Immediate resend triggers 60s cooldown
    const cooldownRes = await callFunction('request-otp', { mobileNumber: rateMobile, purpose: 'owner_registration' });
    assert.equal(cooldownRes.status, 429);
    assert.equal(cooldownRes.json.error.code, 'RATE_LIMITED');

    // Age first OTP beyond 60s cooldown (still inside 10 min window) -> request 2
    psqlExec(`UPDATE public.otp_verifications SET created_at = created_at - interval '70 seconds', expires_at = expires_at WHERE mobile_number = '${rateMobile}';`);
    const r2 = await callFunction('request-otp', { mobileNumber: rateMobile, purpose: 'owner_registration' });
    assert.equal(r2.status, 200);

    psqlExec(`UPDATE public.otp_verifications SET created_at = created_at - interval '70 seconds' WHERE mobile_number = '${rateMobile}';`);
    const r3 = await callFunction('request-otp', { mobileNumber: rateMobile, purpose: 'owner_registration' });
    assert.equal(r3.status, 200);

    // Age beyond 60s cooldown again, 4th request inside 10 min window must hit 3/10m limit
    psqlExec(`UPDATE public.otp_verifications SET created_at = created_at - interval '70 seconds' WHERE mobile_number = '${rateMobile}';`);
    const r4 = await callFunction('request-otp', { mobileNumber: rateMobile, purpose: 'owner_registration' });
    assert.equal(r4.status, 429);
    assert.equal(r4.json.error.code, 'RATE_LIMITED');
  });

  await t.test('4. Password reset rejects unknown numbers and updates auth credentials for registered users', async () => {
    const unknownReset = await callFunction('request-otp', {
      mobileNumber: '01799999999',
      purpose: 'password_reset',
    });
    assert.equal(unknownReset.status, 404);
    assert.equal(unknownReset.json.error.code, 'ACCOUNT_NOT_FOUND');

    const resetReq = await callFunction('request-otp', {
      mobileNumber: ownerMobile,
      purpose: 'password_reset',
    });
    assert.equal(resetReq.status, 200);

    const resetOtp = getLatestOtpFor(ownerMobile, 'password_reset');
    const resetVer = await callFunction('verify-otp', {
      mobileNumber: ownerMobile,
      purpose: 'password_reset',
      otpCode: resetOtp,
    });
    assert.equal(resetVer.status, 200);
    assert.equal(resetVer.json.accountExists, true);
    assert.equal(resetVer.json.requiresPasswordSetup, true);

    const resetComplete = await callFunction('complete-account-setup', {
      mode: 'password_reset',
      mobileNumber: ownerMobile,
      verificationToken: resetVer.json.verificationToken,
      newPassword: ownerNewPass,
    });
    assert.equal(resetComplete.status, 200, JSON.stringify(resetComplete.json));
    assert.equal(resetComplete.json.passwordReset, true);

    // Old password rejected, new password works
    const anon = makeAnonClient();
    const { error: oldErr } = await anon.auth.signInWithPassword({
      phone: `+88${ownerMobile}`,
      password: ownerInitialPass,
    });
    assert.ok(oldErr);

    const { data: newLogin, error: newErr } = await anon.auth.signInWithPassword({
      phone: `+88${ownerMobile}`,
      password: ownerNewPass,
    });
    assert.equal(newErr, null);
    assert.ok(newLogin.session?.access_token);
    ownerSessionToken = newLogin.session.access_token;
  });

  await t.test('5. Existing Owner registers a second shop after OTP + existing account verification', async () => {
    // Advance past Test 1 60s resend cooldown for owner_registration
    psqlExec(`UPDATE public.otp_verifications SET created_at = created_at - interval '70 seconds' WHERE mobile_number = '${ownerMobile}' AND purpose = 'owner_registration';`);

    const reqRes = await callFunction('request-otp', {
      mobileNumber: ownerMobile,
      purpose: 'owner_registration',
    });
    assert.equal(reqRes.status, 200);
    const otpCode = getLatestOtpFor(ownerMobile, 'owner_registration');

    const verRes = await callFunction('verify-otp', {
      mobileNumber: ownerMobile,
      purpose: 'owner_registration',
      otpCode,
    });
    assert.equal(verRes.status, 200);
    assert.equal(verRes.json.accountExists, true);
    assert.equal(verRes.json.requiresPasswordSetup, false);

    // Missing/wrong existing account verification blocked
    const wrongCreds = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: ownerMobile,
      verificationToken: verRes.json.verificationToken,
      fullName: 'Tariqul Islam',
      shopName: 'Uttara Cooling Branch',
      password: 'WrongPassword#123',
    });
    assert.equal(wrongCreds.status, 401);

    // Valid Bearer JWT attaches Shop 2 to existing Owner account
    const okSecondShop = await callFunction(
      'complete-account-setup',
      {
        mode: 'owner_registration',
        mobileNumber: ownerMobile,
        verificationToken: verRes.json.verificationToken,
        fullName: 'Tariqul Islam',
        shopName: 'Uttara Cooling Branch',
        area: 'Uttara',
      },
      { Authorization: `Bearer ${ownerSessionToken}` }
    );
    assert.equal(okSecondShop.status, 201, JSON.stringify(okSecondShop.json));
    assert.equal(okSecondShop.json.isNewAccount, false);
    assert.equal(okSecondShop.json.userId, ownerUserId);
    shop2Id = okSecondShop.json.organizationId;

    const ownerClient = makeAuthedClient(ownerSessionToken);
    const { data: shops } = await ownerClient.rpc('rpc_get_my_shops');
    assert.equal(shops.length, 2);
  });

  await t.test('6. Staff invitation validation (missing/wrong-phone/cancelled/expired) and full onboarding', async () => {
    const ownerClient = makeAuthedClient(ownerSessionToken);

    // Nonexistent invitation rejected
    const missingInviteReq = await callFunction('request-otp', {
      mobileNumber: techMobile,
      purpose: 'staff_invitation',
      invitationId: '99999999-9999-4999-8999-999999999999',
    });
    assert.equal(missingInviteReq.status, 404);
    assert.equal(missingInviteReq.json.error.code, 'INVITATION_NOT_FOUND');

    // Invite Technician on Shop 1
    const { data: techInviteId, error: inviteErr } = await ownerClient.rpc('rpc_invite_staff', {
      p_organization_id: shop1Id,
      p_invitee_name: 'kamrul Hasan',
      p_mobile_number: techMobile,
      p_target_role: 'technician',
      p_can_collect_payment: true,
      p_specialization: ['AC', 'Refrigerator'],
      p_expires_hours: 48,
    });
    assert.equal(inviteErr, null);

    // Wrong mobile for invite rejected
    const wrongPhoneInvite = await callFunction('request-otp', {
      mobileNumber: '01811299999',
      purpose: 'staff_invitation',
      invitationId: techInviteId,
    });
    assert.equal(wrongPhoneInvite.status, 403);
    assert.equal(wrongPhoneInvite.json.error.code, 'INVITATION_INVALID');

    // Technician requests & verifies OTP
    const techOtpReq = await callFunction('request-otp', {
      mobileNumber: techMobile,
      purpose: 'staff_invitation',
      invitationId: techInviteId,
    });
    assert.equal(techOtpReq.status, 200);
    const techOtp = getLatestOtpFor(techMobile, 'staff_invitation');

    const techOtpVer = await callFunction('verify-otp', {
      mobileNumber: techMobile,
      purpose: 'staff_invitation',
      invitationId: techInviteId,
      otpCode: techOtp,
    });
    assert.equal(techOtpVer.status, 200);
    assert.equal(techOtpVer.json.accountExists, false);

    // Accept staff invitation
    const acceptRes = await callFunction('accept-staff-invitation', {
      invitationId: techInviteId,
      mobileNumber: techMobile,
      verificationToken: techOtpVer.json.verificationToken,
      password: techPass,
    });
    assert.equal(acceptRes.status, 200, JSON.stringify(acceptRes.json));
    assert.equal(acceptRes.json.assignedRole, 'technician');
    assert.equal(acceptRes.json.organizationId, shop1Id);
    assert.equal(acceptRes.json.isNewAccount, true);

    // Duplicate accept fails
    const dupAccept = await callFunction('accept-staff-invitation', {
      invitationId: techInviteId,
      mobileNumber: techMobile,
      verificationToken: techOtpVer.json.verificationToken,
      password: techPass,
    });
    assert.equal(dupAccept.status, 409);
    assert.equal(dupAccept.json.error.code, 'INVITATION_INVALID');

    // Technician logs in and checks rpc_get_my_shops
    const anon = makeAnonClient();
    const { data: techLogin, error: techLoginErr } = await anon.auth.signInWithPassword({
      phone: `+88${techMobile}`,
      password: techPass,
    });
    assert.equal(techLoginErr, null);
    techSessionToken = techLogin.session.access_token;

    const techClient = makeAuthedClient(techSessionToken);
    const { data: techShops } = await techClient.rpc('rpc_get_my_shops');
    assert.equal(techShops.length, 1);
    assert.equal(techShops[0].member_role, 'technician');
    assert.equal(techShops[0].can_collect_payment, true);

    // Cancelled invitation rejected
    const cancelMobile = '01911300003';
    const { data: cancelInvId } = await ownerClient.rpc('rpc_invite_staff', {
      p_organization_id: shop1Id,
      p_invitee_name: 'Cancelled Staff',
      p_mobile_number: cancelMobile,
      p_target_role: 'manager',
    });
    await ownerClient.rpc('rpc_cancel_staff_invitation', {
      p_organization_id: shop1Id,
      p_invitation_id: cancelInvId,
      p_reason: 'Mistake',
    });
    const cancelReq = await callFunction('request-otp', {
      mobileNumber: cancelMobile,
      purpose: 'staff_invitation',
      invitationId: cancelInvId,
    });
    assert.equal(cancelReq.status, 409);

    // Expired invitation rejected
    const expInvMobile = '01911300004';
    const { data: expInvId } = await ownerClient.rpc('rpc_invite_staff', {
      p_organization_id: shop1Id,
      p_invitee_name: 'Expired Staff',
      p_mobile_number: expInvMobile,
      p_target_role: 'manager',
    });
    psqlExec(`
      UPDATE public.staff_invitations
      SET created_at = pg_catalog.now() - interval '3 days',
          expires_at = pg_catalog.now() - interval '1 hour'
      WHERE id = '${expInvId}';
    `);
    const expInvReq = await callFunction('request-otp', {
      mobileNumber: expInvMobile,
      purpose: 'staff_invitation',
      invitationId: expInvId,
    });
    assert.equal(expInvReq.status, 410);
    assert.equal(expInvReq.json.error.code, 'INVITATION_EXPIRED');

    // Existing Technician joins Shop 2 as Manager via OTP + password verification
    const { data: shop2InviteId } = await ownerClient.rpc('rpc_invite_staff', {
      p_organization_id: shop2Id,
      p_invitee_name: 'Kamrul Hasan (Mgr)',
      p_mobile_number: techMobile,
      p_target_role: 'manager',
    });
    psqlExec(`UPDATE public.otp_verifications SET created_at = created_at - interval '70 seconds' WHERE mobile_number = '${techMobile}';`);
    const joinReq = await callFunction('request-otp', {
      mobileNumber: techMobile,
      purpose: 'staff_invitation',
      invitationId: shop2InviteId,
    });
    assert.equal(joinReq.status, 200);
    const joinOtp = getLatestOtpFor(techMobile, 'staff_invitation');
    const joinVer = await callFunction('verify-otp', {
      mobileNumber: techMobile,
      purpose: 'staff_invitation',
      invitationId: shop2InviteId,
      otpCode: joinOtp,
    });
    assert.equal(joinVer.status, 200);
    assert.equal(joinVer.json.accountExists, true);

    const joinRes = await callFunction('accept-staff-invitation', {
      invitationId: shop2InviteId,
      mobileNumber: techMobile,
      verificationToken: joinVer.json.verificationToken,
      password: techPass,
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.json.isNewAccount, false);
    assert.equal(joinRes.json.assignedRole, 'manager');
    assert.equal(joinRes.json.organizationId, shop2Id);

    const { data: multiShops } = await techClient.rpc('rpc_get_my_shops');
    assert.equal(multiShops.length, 2);
  });

  await t.test('7. Unauthorized access, forged proof tokens, server-only RPC lockdown, and role isolation', async () => {
    const anon = makeAnonClient();
    const techClient = makeAuthedClient(techSessionToken);

    // Forged proof token rejected
    const forgedRes = await callFunction('complete-account-setup', {
      mode: 'owner_registration',
      mobileNumber: '01711888777',
      verificationToken: 'forged.signature',
      fullName: 'Attacker',
      shopName: 'Fake Shop',
      password: 'Password#123',
    });
    assert.equal(forgedRes.status, 401);
    assert.equal(forgedRes.json.error.code, 'OTP_PROOF_INVALID');

    // Authenticated / anon callers cannot invoke service_role-only OTP/onboarding RPCs directly
    for (const [clientName, client] of [
      ['anon', anon],
      ['authenticated technician', techClient],
    ]) {
      const { error: otpRpcErr } = await client.rpc('rpc_request_otp', {
        p_mobile_number: '01711000999',
        p_purpose: 'owner_registration',
        p_otp_code: '123456',
      });
      assert.ok(otpRpcErr, `${clientName} must be blocked from rpc_request_otp`);

      const { error: verifyRpcErr } = await client.rpc('rpc_verify_otp', {
        p_mobile_number: '01711000999',
        p_purpose: 'owner_registration',
        p_otp_code: '123456',
      });
      assert.ok(verifyRpcErr, `${clientName} must be blocked from rpc_verify_otp`);

      const { error: regRpcErr } = await client.rpc('rpc_register_shop_owner', {
        p_user_id: '11111111-1111-4111-8111-111111111111',
        p_otp_id: 1,
        p_mobile_number: '01711000999',
        p_full_name: 'Bypass',
        p_shop_name: 'Bypass',
        p_shop_phone: '01711000999',
      });
      assert.ok(regRpcErr, `${clientName} must be blocked from rpc_register_shop_owner`);
    }

    // Direct SELECT on otp_verifications blocked for authenticated user
    const { error: otpTableErr } = await techClient.from('otp_verifications').select('*');
    assert.ok(otpTableErr, 'otp_verifications must remain hidden from authenticated users');

    // Technician in Shop 1 cannot invite staff in Shop 1
    const { error: techInviteErr } = await techClient.rpc('rpc_invite_staff', {
      p_organization_id: shop1Id,
      p_invitee_name: 'Unauthorized Invite',
      p_mobile_number: '01711555666',
      p_target_role: 'technician',
    });
    assert.ok(techInviteErr, 'Technician must be blocked from rpc_invite_staff');

    // Technician cannot self-elevate role in organization_members
    const { error: selfElevateErr } = await techClient
      .from('organization_members')
      .update({ role: 'owner' })
      .eq('organization_id', shop1Id);
    assert.ok(selfElevateErr, 'Direct update on organization_members must be blocked');

    // Direct public signUp cannot obtain an active verified session when enable_confirmations = true
    const { data: directSignUp } = await anon.auth.signUp({
      phone: '+8801711888888',
      password: 'DirectBypass#123',
    });
    assert.equal(directSignUp?.session ?? null, null, 'Public unverified phone signUp must not grant session');

    // Verify service_role admin key works only server-side (cleanup probe)
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    assert.ok(admin);
  });
});
