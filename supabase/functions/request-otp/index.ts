import { createAdminClient, getServerConfig } from '../_shared/env.ts';
import {
  buildCorsHeaders,
  getClientIp,
  isValidUuid,
  jsonError,
  jsonResponse,
  parseJsonBody,
} from '../_shared/http.ts';
import { ALLOWED_OTP_PURPOSES, generateSecureOtpCode, type OtpPurpose } from '../_shared/otpProof.ts';
import { maskMobile, normalizeBdMobile, toE164BdMobile } from '../_shared/phone.ts';
import { createSmsAdapter, SmsDeliveryError } from '../_shared/smsAdapter.ts';
import { enforceIpRateLimit, findPublicUserByMobile, mapRpcError } from '../_shared/authHelpers.ts';

interface RequestOtpBody {
  mobileNumber?: unknown;
  purpose?: unknown;
  invitationId?: unknown;
}

const OTP_TTL_MINUTES = 5;
const COOLDOWN_SECONDS = 60;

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
    if (!enforceIpRateLimit('request-otp', clientIp, 20, 5 * 60 * 1000)) {
      return jsonError(
        req,
        allowedOrigins,
        429,
        'RATE_LIMITED',
        'Too many OTP requests from this network. Please try again later.'
      );
    }

    const body = await parseJsonBody<RequestOtpBody>(req);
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

    const adminClient = createAdminClient(config);

    // Pre-validate eligibility before generating/consuming OTP rate-limit slots or SMS credits
    if (typedPurpose === 'staff_invitation') {
      const invitationId = typeof body.invitationId === 'string' ? body.invitationId.trim() : undefined;
      if (!invitationId || !isValidUuid(invitationId)) {
        return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Valid staff invitation ID is required.');
      }

      const query = adminClient
        .from('staff_invitations')
        .select('id, mobile_number, status, expires_at, organization_id, organizations!inner(status)')
        .eq('id', invitationId)
        .limit(1);

      const { data: invites, error: invError } = await query;
      if (invError) {
        return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to validate staff invitation.');
      }

      const invite = invites?.[0] as
        | {
            id: string;
            mobile_number?: string;
            status: string;
            expires_at: string;
            organizations: { status: string } | { status: string }[];
          }
        | undefined;

      if (!invite) {
        return jsonError(req, allowedOrigins, 404, 'INVITATION_NOT_FOUND', 'No staff invitation found for this request.');
      }

      if (invite.mobile_number && invite.mobile_number !== mobileNumber) {
        return jsonError(req, allowedOrigins, 403, 'INVITATION_INVALID', 'Invitation does not match this mobile number.');
      }

      if (invite.status !== 'pending') {
        return jsonError(
          req,
          allowedOrigins,
          409,
          'INVITATION_INVALID',
          `Staff invitation cannot be used (status: ${invite.status}).`
        );
      }

      if (new Date(invite.expires_at).getTime() <= Date.now()) {
        return jsonError(req, allowedOrigins, 410, 'INVITATION_EXPIRED', 'Staff invitation has expired. Ask the Shop Owner to send a new invitation.');
      }

      const orgRecord = Array.isArray(invite.organizations) ? invite.organizations[0] : invite.organizations;
      if (!orgRecord || orgRecord.status !== 'active') {
        return jsonError(req, allowedOrigins, 403, 'SHOP_NOT_ACTIVE', 'This shop is not active.');
      }
    } else {
      const existingUser = await findPublicUserByMobile(adminClient, mobileNumber);

      if (typedPurpose === 'password_reset' && (!existingUser || existingUser.status === 'suspended')) {
        // Generic success-shaped response prevents account enumeration. No OTP
        // is created or sent for unknown/suspended numbers.
        return jsonResponse(req, allowedOrigins, 200, {
          success: true,
          purpose: typedPurpose,
          maskedMobile: maskMobile(mobileNumber),
          expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString(),
          ttlMinutes: OTP_TTL_MINUTES,
          cooldownSeconds: COOLDOWN_SECONDS,
          correlationId: crypto.randomUUID(),
        });
      } else if (typedPurpose === 'owner_registration' && existingUser && existingUser.status !== 'active') {
        return jsonError(
          req,
          allowedOrigins,
          403,
          'ACCOUNT_DISABLED',
          `Existing user account is ${existingUser.status} and cannot register a shop.`
        );
      }
    }

    const otpCode = generateSecureOtpCode(6);

    const { data: rpcRows, error: rpcError } = await adminClient.rpc('rpc_request_otp', {
      p_mobile_number: mobileNumber,
      p_purpose: typedPurpose,
      p_otp_code: otpCode,
      p_ttl_minutes: OTP_TTL_MINUTES,
      p_ip_address: clientIp,
    });

    if (rpcError) {
      const mapped = mapRpcError(rpcError);
      return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
    }

    const row = (Array.isArray(rpcRows) ? rpcRows[0] : rpcRows) as
      | { otp_id: number; expires_at: string }
      | undefined;

    if (!row?.expires_at) {
      return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to create OTP challenge.');
    }

    const correlationId = crypto.randomUUID();
    const smsAdapter = createSmsAdapter(config);

    try {
      await smsAdapter.sendOtpSms({
        toLocalMobile: mobileNumber,
        toE164: toE164BdMobile(mobileNumber),
        otpCode,
        purpose: typedPurpose,
        ttlMinutes: OTP_TTL_MINUTES,
        correlationId,
      });
    } catch (smsErr) {
      // The OTP never reached the user, so invalidate it immediately instead
      // of trapping the user behind the resend cooldown.
      await adminClient
        .from('otp_verifications')
        .delete()
        .eq('id', row.otp_id)
        .is('consumed_at', null);
      const errorMessage = smsErr instanceof SmsDeliveryError
        ? 'Failed to deliver OTP SMS. Please try again.'
        : 'SMS delivery service unavailable.';
      return jsonError(req, allowedOrigins, 502, 'SMS_DELIVERY_FAILED', errorMessage, {
        correlationId,
      });
    }

    return jsonResponse(req, allowedOrigins, 200, {
      success: true,
      purpose: typedPurpose,
      maskedMobile: maskMobile(mobileNumber),
      expiresAt: row.expires_at,
      ttlMinutes: OTP_TTL_MINUTES,
      cooldownSeconds: COOLDOWN_SECONDS,
      correlationId,
    });
  } catch (err) {
    console.error('[request-otp] unexpected error:', err instanceof Error ? err.message : String(err));
    return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to process OTP request.');
  }
});
