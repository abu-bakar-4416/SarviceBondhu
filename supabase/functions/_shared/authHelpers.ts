import type { SupabaseClient } from '@supabase/supabase-js';
import type { ServerAuthConfig } from './env.ts';
import { createStatelessAnonClient } from './env.ts';
import { extractBearerToken, type ErrorCode } from './http.ts';
import { toE164BdMobile } from './phone.ts';

export interface PublicUserRecord {
  id: string;
  mobile_number: string;
  full_name: string;
  status: 'active' | 'locked' | 'suspended';
  password_set_at: string | null;
}

const ipWindowTracker = new Map<string, number[]>();

/**
 * Defense-in-depth in-isolate IP rate limiter (complements PostgreSQL per-mobile OTP rate limits).
 */
export function enforceIpRateLimit(
  scope: string,
  ip: string | null,
  maxRequests = 25,
  windowMs = 5 * 60 * 1000
): boolean {
  if (!ip) {
    return true;
  }

  const key = `${scope}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (ipWindowTracker.get(key) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    ipWindowTracker.set(key, recent);
    return false;
  }

  recent.push(now);
  ipWindowTracker.set(key, recent);
  return true;
}

export function validatePasswordStrength(password: unknown): string | null {
  if (typeof password !== 'string') {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must not exceed 128 characters.';
  }
  return null;
}

export async function findPublicUserByMobile(
  adminClient: SupabaseClient,
  localMobile: string
): Promise<PublicUserRecord | null> {
  const { data, error } = await adminClient
    .from('users')
    .select('id, mobile_number, full_name, status, password_set_at')
    .eq('mobile_number', localMobile)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to look up user profile: ${error.message}`);
  }

  return (data as PublicUserRecord | null) ?? null;
}

/**
 * Verifies ownership of an existing active ServiceBondhu account when linking
 * an additional shop or accepting a staff invitation across shops.
 */
export async function verifyExistingUserOwnership(
  req: Request,
  config: ServerAuthConfig,
  localMobile: string,
  expectedUserId: string,
  password?: unknown
): Promise<{ ok: true } | { ok: false; status: number; code: ErrorCode; message: string }> {
  const anonClient = createStatelessAnonClient(config);

  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    const { data, error } = await anonClient.auth.getUser(bearerToken);
    if (!error && data.user && data.user.id === expectedUserId) {
      return { ok: true };
    }
  }

  if (typeof password === 'string' && password.length > 0) {
    const { data, error } = await anonClient.auth.signInWithPassword({
      phone: toE164BdMobile(localMobile),
      password,
    });

    if (!error && data.user && data.user.id === expectedUserId) {
      return { ok: true };
    }

    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Existing account password verification failed.',
    };
  }

  return {
    ok: false,
    status: 401,
    code: 'UNAUTHORIZED',
    message:
      'Existing account verification is required. Provide your current password or sign in first.',
  };
}

export function mapRpcError(error: { code?: string; message?: string }): {
  status: number;
  code: ErrorCode;
  message: string;
} {
  const sqlState = error.code ?? '';
  const msg = error.message ?? '';
  const generic = 'Authentication request could not be completed. Please try again.';

  if (sqlState === '42901') {
    return { status: 429, code: 'RATE_LIMITED', message: generic };
  }
  if (sqlState === '22023') {
    return { status: 400, code: 'VALIDATION_ERROR', message: generic };
  }
  if (sqlState === 'P0002') {
    return { status: 404, code: 'ACCOUNT_NOT_FOUND', message: generic };
  }
  if (sqlState === '23505') {
    return { status: 409, code: 'CONFLICT', message: generic };
  }
  if (sqlState === '42501') {
    const lowerMsg = msg.toLowerCase();
    if (lowerMsg.includes('already been consumed')) {
      return { status: 409, code: 'OTP_ALREADY_USED', message: 'This verification code has already been used. Request a new code.' };
    }
    if (lowerMsg.includes('otp has expired')) {
      return { status: 410, code: 'OTP_EXPIRED', message: 'This verification code has expired. Request a new code.' };
    }
    return { status: 403, code: 'UNAUTHORIZED', message: generic };
  }

  return { status: 500, code: 'INTERNAL_ERROR', message: 'Authentication request failed.' };
}
