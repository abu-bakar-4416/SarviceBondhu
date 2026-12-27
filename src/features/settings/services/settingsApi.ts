import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbMemberRole,
  DbOrgStatus,
  DbSubscriptionStatus,
  DbSupportSessionStatus,
} from '../../../types/database.types';

export type SettingsApiErrorCode =
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'REASON_REQUIRED'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class SettingsApiError extends Error {
  readonly code: SettingsApiErrorCode;
  readonly pgCode?: string;

  constructor(code: SettingsApiErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'SettingsApiError';
    this.code = code;
    this.pgCode = pgCode;
  }
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
}

export function mapSupabaseSettingsError(err: unknown): SettingsApiError {
  if (err instanceof SettingsApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected settings error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    return new SettingsApiError('UNAUTHORIZED', msg, code);
  }
  if (code === 'P0002') {
    return new SettingsApiError('NOT_FOUND', msg, code);
  }
  if (code === '22023') {
    if (lower.includes('reason')) {
      return new SettingsApiError('REASON_REQUIRED', msg, code);
    }
    return new SettingsApiError('INVALID_INPUT', msg, code);
  }
  if (code === '23514' || code === '23502' || code === '22P02') {
    return new SettingsApiError('INVALID_INPUT', msg, code);
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new SettingsApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new SettingsApiError('GENERIC', msg, code || undefined);
}

export function resolveSettingsErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseSettingsError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('settingsModule.live.errors.unauthorized');
    case 'NOT_FOUND':
      return t('settingsModule.live.errors.notFound');
    case 'REASON_REQUIRED':
      return t('settingsModule.live.errors.reasonRequired');
    case 'INVALID_INPUT':
      return t('settingsModule.live.errors.invalidInput');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('settingsModule.live.errors.generic');
  }
}

export function deriveSupportSessionCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = clean.slice(-6).toUpperCase().padStart(6, '0');
  return `SUP-${suffix}`;
}

export interface LiveOrganizationProfile {
  id: string;
  shopName: string;
  phone: string;
  email: string;
  area: string;
  address: string;
  invoiceFooterNote: string;
  logoUrl: string | null;
  dbStatus: DbOrgStatus;
  shopStatus: 'Active' | 'Deactivated';
  subscriptionPlan: string;
  subscriptionStatus: DbSubscriptionStatus;
  updatedAt: string;
}

export interface UpdateShopProfilePayload {
  shopName: string;
  phone: string;
  email?: string;
  logoUrl?: string | null;
  area: string;
  address: string;
  invoiceFooterNote?: string;
}

export interface LiveSupportSession {
  id: string;
  requestCode: string;
  organizationId: string;
  superAdminUserId: string;
  requestedBy: string;
  reason: string;
  rawStatus: DbSupportSessionStatus;
  effectiveStatus: DbSupportSessionStatus;
  startsAt: string | null;
  expiresAt: string | null;
  endedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export async function fetchLiveOrganizationProfile(
  organizationId: string,
  options: { client?: SupabaseClient<Database> } = {}
): Promise<LiveOrganizationProfile> {
  if (!organizationId) {
    throw new SettingsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const { data, error } = await client
    .from('organizations')
    .select(
      'id, name, phone, email, address, area, logo_url, invoice_footer_note, status, subscription_plan, subscription_status, updated_at'
    )
    .eq('id', organizationId)
    .maybeSingle();

  if (error) {
    throw mapSupabaseSettingsError(error);
  }
  if (!data) {
    throw new SettingsApiError('NOT_FOUND', 'Active shop profile not found.');
  }

  return {
    id: data.id,
    shopName: data.name,
    phone: data.phone,
    email: data.email ?? '',
    area: data.area ?? '',
    address: data.address ?? '',
    invoiceFooterNote: data.invoice_footer_note ?? '',
    logoUrl: data.logo_url ?? null,
    dbStatus: data.status,
    shopStatus: data.status === 'active' ? 'Active' : 'Deactivated',
    subscriptionPlan: data.subscription_plan,
    subscriptionStatus: data.subscription_status,
    updatedAt: data.updated_at,
  };
}

export async function updateLiveOrganizationProfile(
  organizationId: string,
  payload: UpdateShopProfilePayload,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId) {
    throw new SettingsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const { error } = await client.rpc('rpc_update_shop_profile', {
    p_organization_id: organizationId,
    p_name: payload.shopName.trim(),
    p_phone: payload.phone.trim(),
    p_address: payload.address.trim() || null,
    p_area: payload.area.trim() || null,
    p_logo_url: payload.logoUrl ?? null,
    p_email: payload.email?.trim() || null,
    p_invoice_footer_note: payload.invoiceFooterNote?.trim() || null,
  });

  if (error) {
    throw mapSupabaseSettingsError(error);
  }
}

export function computeEffectiveSupportSessionStatus(
  rawStatus: DbSupportSessionStatus,
  expiresAt: string | null,
  nowMs = Date.now()
): DbSupportSessionStatus {
  if (rawStatus === 'active' && expiresAt) {
    const expMs = Date.parse(expiresAt);
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      return 'expired';
    }
  }
  return rawStatus;
}

export async function fetchLiveSupportSessions(
  organizationId: string,
  options: {
    client?: SupabaseClient<Database>;
    memberRole?: DbMemberRole;
  } = {}
): Promise<LiveSupportSession[]> {
  if (!organizationId) {
    throw new SettingsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  // Per RLS support_access_sessions_select_policy, only active Shop Owners may view shop sessions
  if (options.memberRole && options.memberRole !== 'owner') {
    return [];
  }

  const client = options.client ?? getSupabaseClient();
  const { data, error } = await client
    .from('support_access_sessions')
    .select(
      'id, organization_id, super_admin_user_id, reason, status, starts_at, expires_at, ended_at, rejection_reason, created_at'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    throw mapSupabaseSettingsError(error);
  }

  const rows = data ?? [];
  const adminIds = Array.from(new Set(rows.map((r) => r.super_admin_user_id)));
  const adminNames = new Map<string, string>();
  if (adminIds.length > 0) {
    const { data: userRows } = await client
      .from('users')
      .select('id, full_name')
      .in('id', adminIds);
    for (const u of userRows ?? []) {
      if (u.full_name?.trim()) {
        adminNames.set(u.id, u.full_name.trim());
      }
    }
  }

  const nowMs = Date.now();
  return rows.map((row) => ({
    id: row.id,
    requestCode: deriveSupportSessionCode(row.id),
    organizationId: row.organization_id,
    superAdminUserId: row.super_admin_user_id,
    requestedBy:
      adminNames.get(row.super_admin_user_id) ||
      'ServiceBondhu Platform Support',
    reason: row.reason,
    rawStatus: row.status,
    effectiveStatus: computeEffectiveSupportSessionStatus(
      row.status,
      row.expires_at,
      nowMs
    ),
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    endedAt: row.ended_at,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
  }));
}

export async function reviewSupportAccessSession(
  organizationId: string,
  sessionId: string,
  decision: {
    approve: boolean;
    durationMinutes?: number;
    rejectionReason?: string;
  },
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<{
  sessionId: string;
  status: DbSupportSessionStatus;
  startsAt: string | null;
  expiresAt: string | null;
}> {
  if (!organizationId || !sessionId) {
    throw new SettingsApiError(
      'INVALID_INPUT',
      'Organization ID and Support Session ID are required.'
    );
  }

  const duration = Math.min(60, Math.max(1, decision.durationMinutes ?? 60));

  const { data, error } = await client.rpc('rpc_approve_support_access', {
    p_organization_id: organizationId,
    p_session_id: sessionId,
    p_duration_minutes: duration,
    p_approve: decision.approve,
    p_rejection_reason: decision.rejectionReason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseSettingsError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    sessionId: row?.session_id ?? sessionId,
    status: row?.status ?? (decision.approve ? 'active' : 'rejected'),
    startsAt: row?.starts_at ?? null,
    expiresAt: row?.expires_at ?? null,
  };
}

export async function revokeSupportAccessSession(
  organizationId: string,
  sessionId: string,
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<DbSupportSessionStatus> {
  if (!organizationId || !sessionId) {
    throw new SettingsApiError(
      'INVALID_INPUT',
      'Organization ID and Support Session ID are required.'
    );
  }

  const { data, error } = await client.rpc('rpc_end_or_revoke_support_access', {
    p_organization_id: organizationId,
    p_session_id: sessionId,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseSettingsError(error);
  }

  return (data as DbSupportSessionStatus) ?? 'revoked_by_owner';
}
