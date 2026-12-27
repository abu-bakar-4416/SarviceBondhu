import { createAdminClient, getServerConfig } from '../_shared/env.ts';
import {
  buildCorsHeaders,
  getClientIp,
  isValidUuid,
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

interface AcceptInvitationBody {
  invitationId?: unknown;
  mobileNumber?: unknown;
  verificationToken?: unknown;
  password?: unknown;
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
    if (!enforceIpRateLimit('accept-staff-invitation', clientIp, 20, 5 * 60 * 1000)) {
      return jsonError(req, allowedOrigins, 429, 'RATE_LIMITED', 'Too many invitation acceptance attempts. Please wait and retry.');
    }

    const body = await parseJsonBody<AcceptInvitationBody>(req);
    if (!body) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Invalid JSON request payload.');
    }

    if (!isValidUuid(body.invitationId)) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', 'Valid staff invitationId UUID is required.');
    }
    const invitationId = body.invitationId.trim();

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
      purpose: 'staff_invitation',
      invitationId,
    });
    if (!proof) {
      return jsonError(req, allowedOrigins, 401, 'OTP_PROOF_INVALID', 'Invalid or expired OTP verification proof.');
    }

    const adminClient = createAdminClient(config);

    // Pre-check invitation state before touching auth.users
    const { data: invite, error: invError } = await adminClient
      .from('staff_invitations')
      .select('id, organization_id, invitee_name, mobile_number, target_role, status, expires_at, organizations!inner(status)')
      .eq('id', invitationId)
      .maybeSingle();

    if (invError) {
      return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to inspect staff invitation.');
    }
    if (!invite) {
      return jsonError(req, allowedOrigins, 404, 'INVITATION_NOT_FOUND', 'Staff invitation not found.');
    }
    if (invite.mobile_number !== mobileNumber) {
      return jsonError(req, allowedOrigins, 403, 'INVITATION_INVALID', 'Mobile number does not match this staff invitation.');
    }
    if (invite.status !== 'pending') {
      return jsonError(req, allowedOrigins, 409, 'INVITATION_INVALID', `Staff invitation cannot be accepted (status: ${invite.status}).`);
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      return jsonError(req, allowedOrigins, 410, 'INVITATION_EXPIRED', 'Staff invitation has expired. Ask the Shop Owner to send a new one.');
    }
    const orgRecord = Array.isArray(invite.organizations) ? invite.organizations[0] : invite.organizations;
    if (!orgRecord || orgRecord.status !== 'active') {
      return jsonError(req, allowedOrigins, 403, 'SHOP_NOT_ACTIVE', 'This shop is not active.');
    }

    const existingUser = await findPublicUserByMobile(adminClient, mobileNumber);

    if (existingUser) {
      if (existingUser.status !== 'active') {
        return jsonError(
          req,
          allowedOrigins,
          403,
          'ACCOUNT_DISABLED',
          `User account is ${existingUser.status} and cannot accept invitations.`
        );
      }

      const needsPasswordSetup = existingUser.password_set_at === null;
      if (needsPasswordSetup) {
        const pwError = validatePasswordStrength(body.password);
        if (pwError) {
          return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', pwError);
        }
      } else {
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
      }

      const { data: acceptRows, error: rpcError } = await adminClient.rpc('rpc_accept_staff_invite', {
        p_invitation_id: invitationId,
        p_otp_id: proof.otpId,
        p_user_id: existingUser.id,
      });

      if (rpcError) {
        const mapped = mapRpcError(rpcError);
        return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
      }

      if (needsPasswordSetup) {
        // Invitation + OTP are already consumed above, so this proof cannot
        // be replayed to change the password again.
        const { error: updateErr } = await adminClient.auth.admin.updateUserById(existingUser.id, {
          password: String(body.password),
          phone_confirm: true,
        });
        if (updateErr) {
          console.error('[accept-staff-invitation] password update failed after invitation acceptance');
          return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Invitation accepted, but the password could not be set. Please use password reset to finish setup.');
        }
        await adminClient.rpc('rpc_record_password_setup', {
          p_user_id: existingUser.id,
          p_otp_id: null,
        });
      }

      const accepted = (Array.isArray(acceptRows) ? acceptRows[0] : acceptRows) as
        | { organization_id: string; member_id: string; assigned_role: string }
        | undefined;

      return jsonResponse(req, allowedOrigins, 200, {
        success: true,
        userId: existingUser.id,
        organizationId: accepted?.organization_id ?? invite.organization_id,
        memberId: accepted?.member_id ?? null,
        assignedRole: accepted?.assigned_role ?? invite.target_role,
        isNewAccount: false,
      });
    }

    // Brand-new staff user onboarding
    const pwError = validatePasswordStrength(body.password);
    if (pwError) {
      return jsonError(req, allowedOrigins, 400, 'VALIDATION_ERROR', pwError);
    }

    const { data: authData, error: authCreateError } = await adminClient.auth.admin.createUser({
      phone: toE164BdMobile(mobileNumber),
      phone_confirm: true,
      password: body.password as string,
      user_metadata: { full_name: invite.invitee_name },
    });

    if (authCreateError || !authData.user) {
      const msg = authCreateError?.message ?? 'Failed to provision staff auth account.';
      const status = msg.toLowerCase().includes('already') ? 409 : 400;
      return jsonError(req, allowedOrigins, status, status === 409 ? 'CONFLICT' : 'VALIDATION_ERROR', msg);
    }

    const newUserId = authData.user.id;
    const { data: acceptRows, error: rpcError } = await adminClient.rpc('rpc_accept_staff_invite', {
      p_invitation_id: invitationId,
      p_otp_id: proof.otpId,
      p_user_id: newUserId,
    });

    if (rpcError) {
      await adminClient.auth.admin.deleteUser(newUserId);
      const mapped = mapRpcError(rpcError);
      return jsonError(req, allowedOrigins, mapped.status, mapped.code, mapped.message);
    }

    const accepted = (Array.isArray(acceptRows) ? acceptRows[0] : acceptRows) as
      | { organization_id: string; member_id: string; assigned_role: string }
      | undefined;

    return jsonResponse(req, allowedOrigins, 200, {
      success: true,
      userId: newUserId,
      organizationId: accepted?.organization_id ?? invite.organization_id,
      memberId: accepted?.member_id ?? null,
      assignedRole: accepted?.assigned_role ?? invite.target_role,
      isNewAccount: true,
    });
  } catch (err) {
    console.error('[accept-staff-invitation] unexpected error:', err instanceof Error ? err.message : String(err));
    return jsonError(req, allowedOrigins, 500, 'INTERNAL_ERROR', 'Failed to accept staff invitation.');
  }
});
