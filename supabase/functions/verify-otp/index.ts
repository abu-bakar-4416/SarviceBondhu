import { createAdminClient, getServerConfig } from '../_shared/env.ts';
import {
  buildCorsHeaders,
  getClientIp,
  isValidUuid,
  jsonError,
  jsonResponse,
  parseJsonBody,
} from '../_shared/http.ts';
import { ALLOWED_OTP_PURPOSES, signOtpProof, type OtpPurpose } from '../_shared/otpProof.ts';
import { maskMobile, normalizeBdMobile } from '../_shared/phone.ts';
import { enforceIpRateLimit, findPublicUserByMobile, mapRpcError } from '../_shared/authHelpers.ts';

interface VerifyOtpBody {
  mobileNumber?: unknown;
  purpose?: unknown;
  otpCode?: unknown;
  invitationId?: unknown;
  consumeImmediately?: unknown;
}

const PROOF_TTL_SECONDS = 15 * 60;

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
    if (!enforceIpRateLimit('verify-otp', clientIp, 40, 5 * 60 * 1000)) {
      return jsonError(
        req,
        allowedOrigins,
        429,
        'RATE_LIMITED',
        'Too many verification attempts from this network. Please wait before retrying.'
      );
    }

    const body = await parseJsonBody<VerifyOtpBody>(req);
    if (!body) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Invalid JSON request payload.');
    }

    const mobileNumber = normalizeBdMobile(body.mobileNumber);
    if (!mobileNumber) {
      return jsonError(
        req,
        allowedOrigins,
        400,
        'VALIDATION_ERROR',
        'Valid Bangladeshi mobile number (01XXXXXXXXX) is required.'
      );
    }

    const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
    if (!ALLOWED_OTP_PURPOSES.includes(purpose as OtpPurpose)) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Unsupported OTP purpose.');
    }
    const typedPurpose = purpose as OtpPurpose;

    const rawCode = typeof body.otpCode === 'string' ? body.otpCode.trim() : '';
    if (!/^[0-9]{4,8}$/.test(rawCode)) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'OTP code must be 4 to 8 digits.');
    }

    const invitationId = typeof body.invitationId === 'string' ? body.invitationId.trim() : undefined;
    if (body.invitationId !== undefined && (!invitationId || !isValidUuid(invitationId))) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Invalid staff invitation ID.');
    }

    const consumeImmediately = body.consumeImmediately === true;
    const adminClient = createAdminClient(config);

    if (typedPurpose === 'staff_invitation' && !invitationId) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Staff invitation ID is required.');
    }

    if (typedPurpose === 'staff_invitation' && invitationId) {
      const { data: invite, error: invError } = await adminClient
        .from('staff_invitations')
        .select('id, mobile_number, status, expires_at, organizations!inner(status)')
        .eq('id', invitationId)
        .maybeSingle();

      if (invError) {
        return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to validate invitation.');
      }
      if (!invite) {
        return jsonError(req, allowedOrigins, 404, 'INVITATION_NOT_FOUND', 'Staff invitation not found.');
      }
      if (invite.mobile_number !== mobileNumber) {
        return jsonError(req, allowedOrigins, 403, 'INVITATION_INVALID', 'Mobile number does not match this invitation.');
      }
      if (invite.status !== 'pending') {
        return jsonError(req, allowedOrigins, 409, 'INVITATION_INVALID', `Invitation cannot be accepted (status: ${invite.status}).`);
      }
      if (new Date(invite.expires_at).getTime() <= Date.now()) {
        return jsonError(req, allowedOrigins, 410, 'INVITATION_EXPIRED', 'Staff invitation has expired.');
      }
      const orgRecord = Array.isArray(invite.organizations) ? invite.organizations[0] : invite.organizations;
      if (!orgRecord || orgRecord.status !== 'active') {
        return jsonError(req, allowedOrigins, 403, 'SHOP_NOT_ACTIVE', 'This shop is not active.');
      }
    }

    const { data: rpcRows, error: rpcError } = await adminClient.rpc('rpc_verify_otp', {
      p_mobile_number: mobileNumber,
      p_purpose: typedPurpose,
      p_otp_code: rawCode,
      p_consume_immediately: consumeImmediately,
    });

    if (rpcError) {
      const mapped = mapRpcError(rpcError);
      return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
    }

    const result = (Array.isArray(rpcRows) ? rpcRows[0] : rpcRows) as
      | {
          is_valid: boolean;
          otp_id: number | null;
          user_id: string | null;
          attempts_remaining: number;
          failure_reason: string | null;
        }
      | undefined;

    if (!result) {
      return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Empty OTP verification response.');
    }

    if (!result.is_valid || result.otp_id === null) {
      const reason = result.failure_reason ?? 'OTP verification failed.';
      if (reason.toLowerCase().includes('expired')) {
        return jsonError(req, allowedOrigins, 410, 'OTP_EXPIRED', reason, { attemptsRemaining: 0 });
      }
      if (reason.toLowerCase().includes('maximum')) {
        return jsonError(req, allowedOrigins, 429, 'OTP_LOCKED', reason, { attemptsRemaining: 0 });
      }
      if (reason.toLowerCase().includes('already been used')) {
        return jsonError(req, allowedOrigins, 409, 'OTP_ALREADY_USED', reason, { attemptsRemaining: 0 });
      }
      if (reason.toLowerCase().includes('not found')) {
        return jsonError(req, allowedOrigins, 404, 'OTP_NOT_FOUND', reason, { attemptsRemaining: 0 });
      }
      return jsonError(req, allowedOrigins, 400, 'OTP_INVALID', reason, {
        attemptsRemaining: result.attempts_remaining,
      });
    }

    const existingUser = await findPublicUserByMobile(adminClient, mobileNumber);
    const accountExists = Boolean(existingUser);
    const requiresPasswordSetup =
      typedPurpose === 'password_reset'
        ? true
        : !existingUser || existingUser.password_set_at === null;

    let verificationToken: string | null = null;
    if (!consumeImmediately) {
      const exp = Math.floor(Date.now() / 1000) + PROOF_TTL_SECONDS;
      verificationToken = await signOtpProof(config.otpProofSecret, {
        otpId: result.otp_id,
        mobileNumber,
        purpose: typedPurpose,
        ...(invitationId ? { invitationId } : {}),
        exp,
      });
    }

    return jsonResponse(req, allowedOrigins, 200, {
      success: true,
      verified: true,
      otpId: result.otp_id,
      verificationToken,
      purpose: typedPurpose,
      maskedMobile: maskMobile(mobileNumber),
      accountExists,
      requiresPasswordSetup,
    });
  } catch (err) {
    console.error('[verify-otp] unexpected error:', err instanceof Error ? err.message : String(err));
    return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to verify OTP.');
  }
});
