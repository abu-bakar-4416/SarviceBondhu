import { isSupabaseConfigured, supabase } from './supabaseClient.ts';
import type {
  DbMemberRole,
  DbMemberStatus,
  DbOrgStatus,
  DbOtpPurpose,
  DbUserStatus,
} from '../types/database.types.ts';
import { normalizeBangladeshiPhone } from '../utils/formatters.ts';

export interface ShopMembershipSummary {
  organization_id: string;
  shop_name: string;
  shop_status: DbOrgStatus;
  member_id: string;
  member_role: DbMemberRole;
  member_status: DbMemberStatus;
  can_collect_payment: boolean;
  is_accessible: boolean;
}

export interface UserProfileSummary {
  id: string;
  mobile_number: string;
  full_name: string;
  is_platform_super_admin: boolean;
  status: DbUserStatus;
}

export interface RequestOtpPayload {
  mobileNumber: string;
  purpose: DbOtpPurpose;
  invitationId?: string;
}

export interface RequestOtpResponse {
  success: true;
  purpose: DbOtpPurpose;
  maskedMobile: string;
  expiresAt: string;
  ttlMinutes: number;
  cooldownSeconds: number;
  correlationId: string;
}

export interface VerifyOtpPayload {
  mobileNumber: string;
  purpose: DbOtpPurpose;
  otpCode: string;
  invitationId?: string;
}

export interface VerifyOtpResponse {
  success: true;
  verified: true;
  otpId: number;
  verificationToken: string;
  purpose: DbOtpPurpose;
  maskedMobile: string;
  accountExists: boolean;
  requiresPasswordSetup: boolean;
}

export interface OwnerRegistrationSetupPayload {
  mode: 'owner_registration';
  mobileNumber: string;
  verificationToken: string;
  fullName: string;
  shopName: string;
  shopPhone?: string;
  area?: string;
  address?: string;
  email?: string;
  password?: string;
}

export interface PasswordResetSetupPayload {
  mode: 'password_reset';
  mobileNumber: string;
  verificationToken: string;
  newPassword: string;
}

export interface CompleteSetupResponse {
  success: true;
  mode: 'owner_registration' | 'password_reset';
  userId: string;
  organizationId?: string | null;
  memberId?: string | null;
  role?: 'owner';
  isNewAccount?: boolean;
  passwordReset?: boolean;
}

export interface AcceptStaffInvitationPayload {
  invitationId: string;
  mobileNumber: string;
  verificationToken: string;
  password?: string;
}

export interface AcceptStaffInvitationResponse {
  success: true;
  userId: string;
  organizationId: string;
  memberId: string | null;
  assignedRole: 'manager' | 'technician';
  isNewAccount: boolean;
}

export class AuthApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly attemptsRemaining?: number;
  readonly correlationId?: string;

  constructor(
    code: string,
    message: string,
    status: number,
    options?: { attemptsRemaining?: number; correlationId?: string }
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.code = code;
    this.status = status;
    this.attemptsRemaining = options?.attemptsRemaining;
    this.correlationId = options?.correlationId;
  }
}

export interface AuthEnvConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function readPublicSupabaseConfig(): AuthEnvConfig | null {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const url = metaEnv?.VITE_SUPABASE_URL?.trim() ?? '';
  const key =
    metaEnv?.VITE_SUPABASE_ANON_KEY?.trim() ||
    metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';

  if (!url || !key) {
    return null;
  }
  return { supabaseUrl: url.replace(/\/+$/, ''), supabaseAnonKey: key };
}

export function toBdE164Phone(input: string): string {
  const local = normalizeBangladeshiPhone(input);
  if (!/^01[3-9]\d{8}$/.test(local)) {
    throw new AuthApiError(
      'VALIDATION_ERROR',
      'Invalid Bangladeshi mobile number format.',
      400
    );
  }
  return `+88${local}`;
}

async function invokeAuthEdgeFunction<TResponse>(
  functionName:
    | 'request-otp'
    | 'verify-otp'
    | 'complete-account-setup'
    | 'accept-staff-invitation',
  payload: unknown,
  options?: {
    accessToken?: string;
    fetchImpl?: typeof fetch;
    envConfig?: AuthEnvConfig;
  }
): Promise<TResponse> {
  const env = options?.envConfig ?? readPublicSupabaseConfig();
  if (!env) {
    throw new AuthApiError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase client is not configured.',
      503
    );
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: env.supabaseAnonKey,
  };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    response = await fetchFn(`${env.supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    throw new AuthApiError('NETWORK_ERROR', 'Network request failed or timed out.', 0);
  } finally {
    clearTimeout(timeout);
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = (await response.json()) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  if (!response.ok || !parsed || parsed.success === false) {
    const errObj =
      parsed && typeof parsed.error === 'object' && parsed.error !== null
        ? (parsed.error as Record<string, unknown>)
        : {};
    const code =
      typeof errObj.code === 'string' ? errObj.code : 'INTERNAL_ERROR';
    const message =
      typeof errObj.message === 'string'
        ? errObj.message
        : `Request failed with HTTP ${response.status}.`;
    const attemptsRemaining =
      typeof errObj.attemptsRemaining === 'number'
        ? errObj.attemptsRemaining
        : undefined;
    const correlationId =
      typeof errObj.correlationId === 'string' ? errObj.correlationId : undefined;

    throw new AuthApiError(code, message, response.status, {
      attemptsRemaining,
      correlationId,
    });
  }

  return parsed as unknown as TResponse;
}

export function requestOtp(
  payload: RequestOtpPayload,
  options?: { fetchImpl?: typeof fetch; envConfig?: AuthEnvConfig }
): Promise<RequestOtpResponse> {
  return invokeAuthEdgeFunction<RequestOtpResponse>(
    'request-otp',
    {
      mobileNumber: normalizeBangladeshiPhone(payload.mobileNumber),
      purpose: payload.purpose,
      ...(payload.invitationId ? { invitationId: payload.invitationId.trim() } : {}),
    },
    options
  );
}

export function verifyOtp(
  payload: VerifyOtpPayload,
  options?: { fetchImpl?: typeof fetch; envConfig?: AuthEnvConfig }
): Promise<VerifyOtpResponse> {
  return invokeAuthEdgeFunction<VerifyOtpResponse>(
    'verify-otp',
    {
      mobileNumber: normalizeBangladeshiPhone(payload.mobileNumber),
      purpose: payload.purpose,
      otpCode: payload.otpCode.trim(),
      ...(payload.invitationId ? { invitationId: payload.invitationId.trim() } : {}),
    },
    options
  );
}

export function completeAccountSetup(
  payload: OwnerRegistrationSetupPayload | PasswordResetSetupPayload,
  options?: {
    accessToken?: string;
    fetchImpl?: typeof fetch;
    envConfig?: AuthEnvConfig;
  }
): Promise<CompleteSetupResponse> {
  return invokeAuthEdgeFunction<CompleteSetupResponse>(
    'complete-account-setup',
    {
      ...payload,
      mobileNumber: normalizeBangladeshiPhone(payload.mobileNumber),
      ...(payload.mode === 'owner_registration' && payload.shopPhone
        ? { shopPhone: normalizeBangladeshiPhone(payload.shopPhone) }
        : {}),
    },
    options
  );
}

export function acceptStaffInvitation(
  payload: AcceptStaffInvitationPayload,
  options?: {
    accessToken?: string;
    fetchImpl?: typeof fetch;
    envConfig?: AuthEnvConfig;
  }
): Promise<AcceptStaffInvitationResponse> {
  return invokeAuthEdgeFunction<AcceptStaffInvitationResponse>(
    'accept-staff-invitation',
    {
      ...payload,
      invitationId: payload.invitationId.trim(),
      mobileNumber: normalizeBangladeshiPhone(payload.mobileNumber),
    },
    options
  );
}

export async function signInWithMobilePassword(
  mobileNumber: string,
  password: string
) {
  if (!isSupabaseConfigured || !supabase) {
    throw new AuthApiError(
      'SUPABASE_NOT_CONFIGURED',
      'Supabase client is not configured.',
      503
    );
  }

  const phone = toBdE164Phone(mobileNumber);
  const { data, error } = await supabase.auth.signInWithPassword({
    phone,
    password,
  });

  if (error || !data.session || !data.user) {
    const rawMsg = error?.message ?? 'Invalid login credentials';
    const lower = rawMsg.toLowerCase();
    const code = lower.includes('network') || lower.includes('fetch')
      ? 'NETWORK_ERROR'
      : 'INVALID_CREDENTIALS';
    throw new AuthApiError(code, rawMsg, error?.status ?? 401);
  }

  return data;
}

export async function signOutCurrentUser(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchAuthenticatedUserAndShops(userId: string): Promise<{
  profile: UserProfileSummary | null;
  shops: ShopMembershipSummary[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { profile: null, shops: [] };
  }

  const [{ data: profileData, error: profileError }, { data: shopsData, error: shopsError }] =
    await Promise.all([
      supabase
        .from('users')
        .select('id, mobile_number, full_name, is_platform_super_admin, status')
        .eq('id', userId)
        .maybeSingle(),
      supabase.rpc('rpc_get_my_shops'),
    ]);

  if (profileError) {
    throw new AuthApiError('INTERNAL_ERROR', profileError.message, 500);
  }
  if (shopsError) {
    throw new AuthApiError('INTERNAL_ERROR', shopsError.message, 500);
  }

  return {
    profile: (profileData as UserProfileSummary | null) ?? null,
    shops: Array.isArray(shopsData) ? (shopsData as ShopMembershipSummary[]) : [],
  };
}

/**
 * Maps backend AuthApiError codes into localized user-facing Bengali/English copy.
 */
export function resolveAuthErrorMessage(
  error: unknown,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  if (error instanceof AuthApiError) {
    switch (error.code) {
      case 'SUPABASE_NOT_CONFIGURED':
        return t('auth.errors.supabaseNotConfigured');
      case 'NETWORK_ERROR':
        return t('errors.networkLost');
      case 'INVALID_CREDENTIALS':
        return t('auth.errors.invalidCredentials');
      case 'OTP_INVALID':
        return t('auth.errors.otpInvalid', {
          remaining: error.attemptsRemaining ?? 0,
        });
      case 'OTP_EXPIRED':
        return t('auth.errors.otpExpired');
      case 'OTP_LOCKED':
        return t('auth.errors.otpLocked');
      case 'OTP_ALREADY_USED':
        return t('auth.errors.otpAlreadyUsed');
      case 'OTP_NOT_FOUND':
        return t('auth.errors.otpNotFound');
      case 'OTP_PROOF_INVALID':
        return t('auth.errors.otpProofInvalid');
      case 'RATE_LIMITED':
        return t('auth.errors.rateLimited');
      case 'INVITATION_NOT_FOUND':
        return t('auth.errors.invitationNotFound');
      case 'INVITATION_INVALID':
        return t('auth.errors.invitationInvalid');
      case 'INVITATION_EXPIRED':
        return t('auth.errors.invitationExpired');
      case 'SHOP_NOT_ACTIVE':
        return t('auth.errors.shopNotActive');
      case 'ACCOUNT_NOT_FOUND':
        return t('auth.errors.accountNotFound');
      case 'ACCOUNT_DISABLED':
        return t('auth.errors.accountDisabled');
      case 'SMS_DELIVERY_FAILED':
        return t('auth.errors.smsDeliveryFailed');
      case 'UNAUTHORIZED':
        return t('errors.unauthorized');
      case 'VALIDATION_ERROR':
        return error.message || t('errors.generic');
      default:
        return error.message || t('errors.generic');
    }
  }

  if (error instanceof Error && error.message.toLowerCase().includes('fetch')) {
    return t('errors.networkLost');
  }
  return t('errors.generic');
}
