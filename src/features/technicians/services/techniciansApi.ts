import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbInviteStatus,
  DbMemberRole,
  DbMemberStatus,
} from '../../../types/database.types';
import { normalizeBdPhone } from '../../customers/utils/phone.ts';
import type { ApplianceCategory } from '../../dashboard';
import type { TechnicianRecord } from '../types/technician.types';

export type TechnicianApiErrorCode =
  | 'UNAUTHORIZED'
  | 'OWNER_PROTECTED'
  | 'DUPLICATE_MEMBER_OR_INVITE'
  | 'INVITATION_NOT_PENDING'
  | 'REASON_REQUIRED'
  | 'NOT_FOUND'
  | 'INVALID_MOBILE'
  | 'INVALID_INPUT'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class TechniciansApiError extends Error {
  readonly code: TechnicianApiErrorCode;
  readonly pgCode?: string;

  constructor(
    code: TechnicianApiErrorCode,
    message: string,
    pgCode?: string
  ) {
    super(message);
    this.name = 'TechniciansApiError';
    this.code = code;
    this.pgCode = pgCode;
  }
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export function mapSupabaseTechnicianError(err: unknown): TechniciansApiError {
  if (err instanceof TechniciansApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected staff operation error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    if (
      lower.includes('shop owner membership') ||
      lower.includes('shop owner role') ||
      lower.includes('cannot suspend a shop owner') ||
      lower.includes('cannot deactivate a shop owner')
    ) {
      return new TechniciansApiError('OWNER_PROTECTED', msg, code);
    }
    if (
      lower.includes('only pending invitations') ||
      lower.includes('cannot be accepted')
    ) {
      return new TechniciansApiError('INVITATION_NOT_PENDING', msg, code);
    }
    return new TechniciansApiError('UNAUTHORIZED', msg, code);
  }

  if (code === '23505') {
    return new TechniciansApiError('DUPLICATE_MEMBER_OR_INVITE', msg, code);
  }

  if (code === 'P0002') {
    return new TechniciansApiError('NOT_FOUND', msg, code);
  }

  if (code === '22023') {
    if (lower.includes('mobile')) {
      return new TechniciansApiError('INVALID_MOBILE', msg, code);
    }
    if (lower.includes('reason')) {
      return new TechniciansApiError('REASON_REQUIRED', msg, code);
    }
    return new TechniciansApiError('INVALID_INPUT', msg, code);
  }

  if (code === '23514' || code === '23502' || code === '22P02') {
    return new TechniciansApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new TechniciansApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new TechniciansApiError('GENERIC', msg, code || undefined);
}

export function resolveTechniciansErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseTechnicianError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('techniciansModule.live.errors.unauthorized');
    case 'OWNER_PROTECTED':
      return t('techniciansModule.live.errors.ownerProtected');
    case 'DUPLICATE_MEMBER_OR_INVITE':
      return t('techniciansModule.live.errors.duplicateMemberOrInvite');
    case 'INVITATION_NOT_PENDING':
      return t('techniciansModule.live.errors.invitationNotPending');
    case 'REASON_REQUIRED':
      return t('techniciansModule.live.errors.reasonRequired');
    case 'NOT_FOUND':
      return t('techniciansModule.live.errors.notFound');
    case 'INVALID_MOBILE':
      return t('techniciansModule.live.errors.invalidMobile');
    case 'INVALID_INPUT':
      return t('techniciansModule.live.errors.invalidInput');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('techniciansModule.live.errors.generic');
  }
}

export function deriveMemberDisplayCode(id: string, role: DbMemberRole): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = clean.slice(-6).toUpperCase().padStart(6, '0');
  const prefix =
    role === 'owner' ? 'OWN' : role === 'manager' ? 'MGR' : 'TECH';
  return `${prefix}-${suffix}`;
}

export function parseDbSpecializations(
  specialization: string[] | string | null | undefined
): ApplianceCategory[] {
  if (!specialization) return [];
  const valid = new Set<ApplianceCategory>([
    'AC',
    'Refrigerator',
    'Washing Machine',
    'Water Purifier',
    'IPS',
  ]);
  const tokens = (Array.isArray(specialization)
    ? specialization
    : specialization.split(',')
  )
    .map((s) => s.trim())
    .filter(Boolean);

  const mapped: ApplianceCategory[] = [];
  for (const token of tokens) {
    if (token === 'RO Purifier' || token === 'Water Filter') {
      if (!mapped.includes('Water Purifier')) mapped.push('Water Purifier');
    } else if (valid.has(token as ApplianceCategory)) {
      if (!mapped.includes(token as ApplianceCategory)) {
        mapped.push(token as ApplianceCategory);
      }
    }
  }
  return mapped;
}

export function buildAcceptInvitePath(
  invitationId: string,
  mobileNumber: string
): string {
  const params = new URLSearchParams({
    invitationId,
    mobile: normalizeBdPhone(mobileNumber) || mobileNumber.trim(),
  });
  return `/accept-invite?${params.toString()}`;
}

export interface LiveShopStaffMember {
  id: string;
  userId: string;
  memberCode: string;
  name: string;
  phone: string;
  role: DbMemberRole;
  dbStatus: DbMemberStatus;
  accountStatus: 'Active' | 'Suspended';
  canCollectPayment: boolean;
  specializations: ApplianceCategory[];
  joinedAt: string;
  statusReason?: string;
}

export interface LiveStaffInvitation {
  id: string;
  organizationId: string;
  inviteeName: string;
  mobileNumber: string;
  targetRole: Exclude<DbMemberRole, 'owner'>;
  canCollectPayment: boolean;
  specializations: ApplianceCategory[];
  rawStatus: DbInviteStatus;
  effectiveStatus: DbInviteStatus;
  expiresAt: string;
  createdAt: string;
  acceptedAt: string | null;
  cancelledAt: string | null;
  acceptInvitePath: string;
}

export function toTechnicianRecord(
  member: LiveShopStaffMember
): TechnicianRecord {
  return {
    id: member.id,
    technicianCode: member.memberCode,
    name: member.name,
    phone: member.phone,
    specializations: member.specializations,
    activeJobsCount: 0,
    completedThisMonth: 0,
    availability: member.dbStatus === 'active' ? 'Available' : 'On Leave',
    currentArea: '',
    accountStatus: member.accountStatus,
    canCollectPayment: member.canCollectPayment,
    joinedAt: member.joinedAt,
    statusReason: member.statusReason,
    dbStatus: member.dbStatus,
  };
}

export async function fetchShopStaffMembers(
  organizationId: string,
  options: { client?: SupabaseClient<Database> } = {}
): Promise<LiveShopStaffMember[]> {
  if (!organizationId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const { data: memberRows, error: membersError } = await client
    .from('organization_members')
    .select(
      'id, organization_id, user_id, role, can_collect_payment, status, display_name, specialization, status_reason, joined_at'
    )
    .eq('organization_id', organizationId)
    .order('joined_at', { ascending: true });

  if (membersError) {
    throw mapSupabaseTechnicianError(membersError);
  }

  const rows = memberRows ?? [];
  if (rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const userMap = new Map<
    string,
    { full_name: string | null; mobile_number: string }
  >();

  if (userIds.length > 0) {
    const { data: userRows, error: usersError } = await client
      .from('users')
      .select('id, full_name, mobile_number')
      .in('id', userIds);

    if (usersError) {
      throw mapSupabaseTechnicianError(usersError);
    }

    for (const u of userRows ?? []) {
      userMap.set(u.id, {
        full_name: u.full_name,
        mobile_number: u.mobile_number,
      });
    }
  }

  return rows.map((row) => {
    const userInfo = userMap.get(row.user_id);
    const resolvedName =
      row.display_name?.trim() ||
      userInfo?.full_name?.trim() ||
      deriveMemberDisplayCode(row.id, row.role);

    return {
      id: row.id,
      userId: row.user_id,
      memberCode: deriveMemberDisplayCode(row.id, row.role),
      name: resolvedName,
      phone: userInfo?.mobile_number ?? '',
      role: row.role,
      dbStatus: row.status,
      accountStatus: row.status === 'active' ? 'Active' : 'Suspended',
      canCollectPayment:
        row.role === 'technician' ? Boolean(row.can_collect_payment) : false,
      specializations:
        row.role === 'technician'
          ? parseDbSpecializations(row.specialization)
          : [],
      joinedAt: row.joined_at,
      statusReason: row.status_reason ?? undefined,
    };
  });
}

export async function fetchShopTechniciansRoster(
  organizationId: string,
  options: { client?: SupabaseClient<Database> } = {}
): Promise<TechnicianRecord[]> {
  const members = await fetchShopStaffMembers(organizationId, options);
  return members
    .filter((member) => member.role === 'technician')
    .map(toTechnicianRecord);
}

export async function fetchShopStaffInvitations(
  organizationId: string,
  options: {
    client?: SupabaseClient<Database>;
    memberRole?: DbMemberRole;
  } = {}
): Promise<LiveStaffInvitation[]> {
  if (!organizationId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  if (options.memberRole && options.memberRole !== 'owner') {
    return [];
  }

  const client = options.client ?? getSupabaseClient();
  const { data: rows, error } = await client
    .from('staff_invitations')
    .select(
      'id, organization_id, invitee_name, mobile_number, target_role, can_collect_payment, specialization, status, expires_at, created_at, accepted_at, cancelled_at'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }

  const nowMs = Date.now();
  return (rows ?? []).map((row) => {
    const expiresMs = new Date(row.expires_at).getTime();
    const isExpired =
      row.status === 'pending' && Number.isFinite(expiresMs) && expiresMs <= nowMs;

    return {
      id: row.id,
      organizationId: row.organization_id,
      inviteeName: row.invitee_name,
      mobileNumber: row.mobile_number,
      targetRole: row.target_role,
      canCollectPayment:
        row.target_role === 'technician'
          ? Boolean(row.can_collect_payment)
          : false,
      specializations: parseDbSpecializations(row.specialization),
      rawStatus: row.status,
      effectiveStatus: isExpired ? 'expired' : row.status,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      acceptedAt: row.accepted_at,
      cancelledAt: row.cancelled_at,
      acceptInvitePath: buildAcceptInvitePath(row.id, row.mobile_number),
    };
  });
}

export interface InviteStaffPayload {
  name: string;
  mobileNumber: string;
  targetRole: Exclude<DbMemberRole, 'owner'>;
  canCollectPayment: boolean;
  specializations: ApplianceCategory[];
  expiresHours?: number;
}

export interface InviteStaffResult {
  invitationId: string;
  acceptInvitePath: string;
  normalizedMobile: string;
}

export async function inviteShopStaff(
  organizationId: string,
  payload: InviteStaffPayload,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<InviteStaffResult> {
  if (!organizationId || !payload.name.trim()) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Shop organization ID and staff name are required.'
    );
  }

  const normalizedMobile = normalizeBdPhone(payload.mobileNumber);
  if (!/^01[3-9]\d{8}$/.test(normalizedMobile)) {
    throw new TechniciansApiError(
      'INVALID_MOBILE',
      'Valid 11-digit Bangladeshi mobile number is required.'
    );
  }

  const { data, error } = await client.rpc('rpc_invite_staff', {
    p_organization_id: organizationId,
    p_invitee_name: payload.name.trim(),
    p_mobile_number: normalizedMobile,
    p_target_role: payload.targetRole,
    p_can_collect_payment:
      payload.targetRole === 'technician' ? payload.canCollectPayment : false,
    p_specialization:
      payload.targetRole === 'technician' && payload.specializations.length > 0
        ? payload.specializations
        : null,
    p_expires_hours: payload.expiresHours ?? 48,
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }

  if (!data) {
    throw new TechniciansApiError(
      'GENERIC',
      'Staff invitation succeeded without returning an invitation ID.'
    );
  }

  return {
    invitationId: data,
    normalizedMobile,
    acceptInvitePath: buildAcceptInvitePath(data, normalizedMobile),
  };
}

export async function cancelShopStaffInvitation(
  organizationId: string,
  invitationId: string,
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !invitationId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and invitation ID are required.'
    );
  }

  const { error } = await client.rpc('rpc_cancel_staff_invitation', {
    p_organization_id: organizationId,
    p_invitation_id: invitationId,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}

export async function suspendShopStaff(
  organizationId: string,
  memberId: string,
  reason: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !memberId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and member ID are required.'
    );
  }
  if (!reason.trim()) {
    throw new TechniciansApiError(
      'REASON_REQUIRED',
      'Reason is required when suspending staff.'
    );
  }

  const { error } = await client.rpc('rpc_suspend_staff', {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_reason: reason.trim(),
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}

export async function deactivateShopStaff(
  organizationId: string,
  memberId: string,
  reason: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !memberId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and member ID are required.'
    );
  }
  if (!reason.trim()) {
    throw new TechniciansApiError(
      'REASON_REQUIRED',
      'Reason is required when deactivating staff.'
    );
  }

  const { error } = await client.rpc('rpc_deactivate_staff', {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_reason: reason.trim(),
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}

export async function reactivateShopStaff(
  organizationId: string,
  memberId: string,
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !memberId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and member ID are required.'
    );
  }

  const { error } = await client.rpc('rpc_reactivate_staff', {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}

export async function updateShopStaffRole(
  organizationId: string,
  memberId: string,
  newRole: Exclude<DbMemberRole, 'owner'>,
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !memberId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and member ID are required.'
    );
  }

  const { error } = await client.rpc('rpc_update_staff_role', {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_new_role: newRole,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}

export async function setTechnicianPaymentPermission(
  organizationId: string,
  memberId: string,
  canCollectPayment: boolean,
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<void> {
  if (!organizationId || !memberId) {
    throw new TechniciansApiError(
      'INVALID_INPUT',
      'Organization ID and member ID are required.'
    );
  }

  const { error } = await client.rpc('rpc_set_technician_payment_permission', {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_can_collect_payment: canCollectPayment,
    p_reason: reason?.trim() || null,
  });

  if (error) {
    throw mapSupabaseTechnicianError(error);
  }
}
