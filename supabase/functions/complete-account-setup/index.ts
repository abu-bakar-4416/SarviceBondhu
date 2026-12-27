import { createAdminClient, getServerConfig } from '../_shared/env.ts';
import {
  buildCorsHeaders,
  getClientIp,
  jsonError,
  jsonResponse,
  parseJsonBody,
} from '../_shared/http.ts';
import { verifyOtpProof } from '../_shared/otpProof.ts';
import { normalizeBdMobile, toE164BdMobile } from '../_shared/phone.ts';
import {
  enforceIpRateLimit,
  findPublicUserByMobile,
  mapRpcError,
  validatePasswordStrength,
  verifyExistingUserOwnership,
} from '../_shared/authHelpers.ts';

interface CompleteAccountSetupBody {
  mode?: unknown;
  mobileNumber?: unknown;
  verificationToken?: unknown;
  fullName?: unknown;
  shopName?: unknown;
  shopPhone?: unknown;
  address?: unknown;
  area?: unknown;
  email?: unknown;
  password?: unknown;
  newPassword?: unknown;
}

Deno.serve(async (req: Request) => {
  let allowedOrigins = ['http://127.0.0.1:5173', 'http://localhost:5173'];

  try {
    const config = await getServerConfig();
    allowedOrigins = config.allowedOrigins;

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(req, allowedOrigins) });
    }

    if (req.method !== 'POST') {
      return jsonError(req, allowedOrigins, 405, 'METHOD_NOT_ALLOWED', 'Only POST requests are supported.');
    }

    const clientIp = getClientIp(req);
    if (!enforceIpRateLimit('complete-account-setup', clientIp, 20, 5 * 60 * 1000)) {
      return jsonError(req, allowedOrigins, 429, 'RATE_LIMITED', 'Too many setup attempts. Please wait and retry.');
    }

    const body = await parseJsonBody<CompleteAccountSetupBody>(req);
    if (!body) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Invalid JSON request payload.');
    }

    const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
    if (mode !== 'owner_registration' && mode !== 'password_reset') {
      return jsonError(
        req,
        allowedOrigins,
        400,
        'VALIDATION_ERROR',
        'Setup mode must be "owner_registration" or "password_reset".'
      );
    }

    const mobileNumber = normalizeBdMobile(body.mobileNumber);
    if (!mobileNumber) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Valid Bangladeshi mobile number (01XXXXXXXXX) is required.');
    }

    const verificationToken = typeof body.verificationToken === 'string' ? body.verificationToken.trim() : '';
    if (!verificationToken) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'OTP verification token is required.');
    }

    const proof = await verifyOtpProof(config.otpProofSecret, verificationToken, {
      mobileNumber,
      purpose: mode,
    });
    if (!proof) {
      return jsonError(req, allowedOrigins, 401, 'OTP_PROOF_INVALID', 'Invalid or expired OTP verification proof.');
    }

    const adminClient = createAdminClient(config);
    const existingUser = await findPublicUserByMobile(adminClient, mobileNumber);

    if (mode === 'password_reset') {
      if (!existingUser) {
        return jsonError(req, allowedOrigins, 404, 'ACCOUNT_NOT_FOUND', 'No account found for this mobile number.');
      }
      if (existingUser.status === 'suspended') {
        return jsonError(req, allowedOrigins, 403, 'ACCOUNT_DISABLED', 'Suspended accounts cannot complete password reset.');
      }

      const candidatePassword = body.newPassword ?? body.password;
      const pwError = validatePasswordStrength(candidatePassword);
      if (pwError) {
        return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', pwError);
      }

      // Consume the OTP first. This is fail-closed: a replayed proof can
      // never change the password twice. If the auth update then fails, the
      // user simply requests a fresh OTP.
      const { error: rpcError } = await adminClient.rpc('rpc_record_password_setup', {
        p_user_id: existingUser.id,
        p_otp_id: proof.otpId,
      });
      if (rpcError) {
        const mapped = mapRpcError(rpcError);
        return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
      }

      const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(existingUser.id, {
        password: String(candidatePassword),
        phone_confirm: true,
      });
      if (authUpdateErr) {
        console.error('[complete-account-setup] password update failed after OTP consumption');
        return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Password could not be updated. Please request a new verification code and try again.');
      }

      return jsonResponse(req, allowedOrigins, 200, {
        success: true,
        mode: 'password_reset',
        userId: existingUser.id,
        passwordReset: true,
      });
    }

    // mode === 'owner_registration'
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
    const shopPhone = body.shopPhone !== undefined && body.shopPhone !== null && String(body.shopPhone).trim() !== ''
      ? normalizeBdMobile(body.shopPhone)
      : mobileNumber;

    if (fullName.length < 2) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Owner full name is required (min 2 characters).');
    }
    if (shopName.length < 2) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Shop name is required (min 2 characters).');
    }
    if (!shopPhone) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Valid Bangladeshi shop phone number (01XXXXXXXXX) is required.');
    }

    const address = typeof body.address === 'string' ? body.address.trim() || null : null;
    const area = typeof body.area === 'string' ? body.area.trim() || null : null;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() || null : null;
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Valid email address is required.');
    }

    if (existingUser) {
      if (existingUser.status !== 'active') {
        return jsonError(
          req,
          allowedOrigins,
          403,
          'ACCOUNT_DISABLED',
          `Existing user account is ${existingUser.status} and cannot register a new shop.`
        );
      }

      const ownership = await verifyExistingUserOwnership(
        req,
        config,
        mobileNumber,
        existingUser.id,
        body.password
      );
      if (!ownership.ok) {
        return jsonError(req, allowedOrigins, ownership.status, ownership.code, ownership.message);
      }

      const { data: regRows, error: rpcError } = await adminClient.rpc('rpc_register_shop_owner', {
        p_user_id: existingUser.id,
        p_otp_id: proof.otpId,
        p_mobile_number: mobileNumber,
        p_full_name: fullName,
        p_shop_name: shopName,
        p_shop_phone: shopPhone,
        p_address: address,
        p_area: area,
        p_email: email,
      });

      if (rpcError) {
        const mapped = mapRpcError(rpcError);
        return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
      }

      const regRow = (Array.isArray(regRows) ? regRows[0] : regRows) as
        | { organization_id: string; member_id: string }
        | undefined;

      return jsonResponse(req, allowedOrigins, 201, {
        success: true,
        mode: 'owner_registration',
        userId: existingUser.id,
        organizationId: regRow?.organization_id ?? null,
        memberId: regRow?.member_id ?? null,
        role: 'owner',
        isNewAccount: false,
      });
    }

    // New user registration
    const pwError = validatePasswordStrength(body.password);
    if (pwError) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', pwError);
    }

    const { data: authData, error: authCreateError } = await adminClient.auth.admin.createUser({
      phone: toE164BdMobile(mobileNumber),
      phone_confirm: true,
      password: body.password as string,
      ...(email ? { email, email_confirm: false } : {}),
      user_metadata: { full_name: fullName },
    });

    if (authCreateError || !authData.user) {
      const msg = authCreateError?.message ?? 'Failed to provision authentication user.';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return jsonError(req, allowedOrigins, status, status === 409 ? 'CONFLICT' : 'VALIDATION_ERROR', msg);
    }

    const newUserId = authData.user.id;
    const { data: regRows, error: rpcError } = await adminClient.rpc('rpc_register_shop_owner', {
      p_user_id: newUserId,
      p_otp_id: proof.otpId,
      p_mobile_number: mobileNumber,
      p_full_name: fullName,
      p_shop_name: shopName,
      p_shop_phone: shopPhone,
      p_address: address,
      p_area: area,
      p_email: email,
    });

    if (rpcError) {
      // Compensating cleanup so failed OTP/shop setup never leaves an orphaned auth.users row
      await adminClient.auth.admin.deleteUser(newUserId);
      const mapped = mapRpcError(rpcError);
      return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
    }

    const regRow = (Array.isArray(regRows) ? regRows[0] : regRows) as
      | { organization_id: string; member_id: string }
      | undefined;

    return jsonResponse(req, allowedOrigins, 201, {
      success: true,
      mode: 'owner_registration',
      userId: newUserId,
      organizationId: regRow?.organization_id ?? null,
      memberId: regRow?.member_id ?? null,
      role: 'owner',
      isNewAccount: true,
    });
  } catch (err) {
    console.error('[complete-account-setup] unexpected error:', err instanceof Error ? err.message : String(err));
    return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to complete account setup.');
  }
});
