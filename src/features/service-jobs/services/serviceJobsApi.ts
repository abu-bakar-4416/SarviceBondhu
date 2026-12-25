import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbJobPriority,
  DbJobStatus,
  DbMemberRole,
} from '../../../types/database.types';
import type { ApplianceCategory } from '../../dashboard';
import type { SelectableTechnician } from '../components/CreateServiceJobModal';
import type {
  CancelReasonCode,
  CreateServiceJobFormValues,
  JobAssignmentHistoryEntry,
  JobStatusHistoryEntry,
  JobWorkNote,
  OnHoldReasonCode,
  ServiceJobPaymentStatus,
  ServiceJobRecord,
  ServiceJobStatus,
  ServiceTypeOption,
} from '../types/serviceJob.types';

export type ServiceJobApiErrorCode =
  | 'UNAUTHORIZED'
  | 'ARCHIVED_CUSTOMER'
  | 'APPLIANCE_MISMATCH'
  | 'INACTIVE_TECHNICIAN'
  | 'SUPPORTING_NEEDS_PRIMARY'
  | 'TERMINAL_STATUS_IMMUTABLE'
  | 'INVALID_TRANSITION'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class ServiceJobsApiError extends Error {
  readonly code: ServiceJobApiErrorCode;
  readonly pgCode?: string;

  constructor(
    code: ServiceJobApiErrorCode,
    message: string,
    pgCode?: string
  ) {
    super(message);
    this.name = 'ServiceJobsApiError';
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

export function mapSupabaseServiceJobError(err: unknown): ServiceJobsApiError {
  if (err instanceof ServiceJobsApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected service job operation error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    if (
      lower.includes('cannot be reopened') ||
      lower.includes('completed and cancelled')
    ) {
      return new ServiceJobsApiError('TERMINAL_STATUS_IMMUTABLE', msg, code);
    }
    return new ServiceJobsApiError('UNAUTHORIZED', msg, code);
  }

  if (code === 'P0002') {
    return new ServiceJobsApiError('NOT_FOUND', msg, code);
  }

  if (code === '23514') {
    if (lower.includes('archived customer')) {
      return new ServiceJobsApiError('ARCHIVED_CUSTOMER', msg, code);
    }
    if (
      lower.includes('does not belong') ||
      lower.includes('selected customer')
    ) {
      return new ServiceJobsApiError('APPLIANCE_MISMATCH', msg, code);
    }
    if (
      lower.includes('inactive') ||
      lower.includes('suspended') ||
      lower.includes('must be an active technician')
    ) {
      return new ServiceJobsApiError('INACTIVE_TECHNICIAN', msg, code);
    }
    if (
      lower.includes('primary technician') &&
      lower.includes('supporting')
    ) {
      return new ServiceJobsApiError('SUPPORTING_NEEDS_PRIMARY', msg, code);
    }
    if (
      lower.includes('completed') ||
      lower.includes('cancelled') ||
      lower.includes('reopen')
    ) {
      return new ServiceJobsApiError('TERMINAL_STATUS_IMMUTABLE', msg, code);
    }
    if (
      lower.includes('transition') ||
      lower.includes('workflow exception') ||
      lower.includes('on hold') ||
      lower.includes('cancel')
    ) {
      return new ServiceJobsApiError('INVALID_TRANSITION', msg, code);
    }
    return new ServiceJobsApiError('INVALID_INPUT', msg, code);
  }

  if (
    code === '22023' ||
    code === '22P02' ||
    code === '23502' ||
    code === '23503'
  ) {
    return new ServiceJobsApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new ServiceJobsApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new ServiceJobsApiError('GENERIC', msg, code || undefined);
}

export function resolveServiceJobsErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseServiceJobError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('serviceJobsModule.live.errors.unauthorized');
    case 'ARCHIVED_CUSTOMER':
      return t('serviceJobsModule.live.errors.archivedCustomer');
    case 'APPLIANCE_MISMATCH':
      return t('serviceJobsModule.live.errors.applianceMismatch');
    case 'INACTIVE_TECHNICIAN':
      return t('serviceJobsModule.live.errors.inactiveTechnician');
    case 'SUPPORTING_NEEDS_PRIMARY':
      return t('serviceJobsModule.live.errors.supportingNeedsPrimary');
    case 'TERMINAL_STATUS_IMMUTABLE':
      return t('serviceJobsModule.live.errors.terminalStatusImmutable');
    case 'INVALID_TRANSITION':
      return t('serviceJobsModule.live.errors.invalidTransition');
    case 'NOT_FOUND':
      return t('serviceJobsModule.live.errors.notFound');
    case 'INVALID_INPUT':
      return t('serviceJobsModule.live.errors.invalidInput');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('serviceJobsModule.live.errors.generic');
  }
}

export function formatDbJobNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#JOB-0000';
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

function getDhakaDateParts(date: Date): { date: string; time: string } {
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const rawTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  const timeStr = rawTime.startsWith('24:')
    ? `00:${rawTime.slice(3)}`
    : rawTime;

  return { date: dateStr, time: timeStr };
}

function extractScheduledDateAndTime(
  scheduledAt: string | null,
  createdAt: string
): { scheduledDate: string; scheduledTime: string } {
  if (scheduledAt) {
    const parsed = new Date(scheduledAt);
    if (!Number.isNaN(parsed.getTime())) {
      const parts = getDhakaDateParts(parsed);
      return {
        scheduledDate: parts.date,
        scheduledTime: parts.time,
      };
    }
  }

  const createdParsed = new Date(createdAt);
  const fallbackDate = Number.isNaN(createdParsed.getTime())
    ? getDhakaDateParts(new Date()).date
    : getDhakaDateParts(createdParsed).date;

  return {
    scheduledDate: fallbackDate,
    scheduledTime: '',
  };
}

export function buildScheduledAtIso(
  scheduledDate: string,
  scheduledTime?: string | null
): string | null {
  const dateTrimmed = scheduledDate.trim();
  if (!dateTrimmed) return null;

  const timeTrimmed = (scheduledTime ?? '').trim();
  const normalizedTime = /^\d{2}:\d{2}$/.test(timeTrimmed)
    ? timeTrimmed
    : '09:00';

  return `${dateTrimmed}T${normalizedTime}:00+06:00`;
}

function mapDbPriority(priority: DbJobPriority | string): 'Normal' | 'Urgent' {
  return priority === 'urgent' ? 'Urgent' : 'Normal';
}

function mapUiPriorityToDb(priority: 'Normal' | 'Urgent'): DbJobPriority {
  return priority === 'Urgent' ? 'urgent' : 'normal';
}

const VALID_SERVICE_TYPES = new Set<ServiceTypeOption>([
  'Installation',
  'Repair',
  'Regular Servicing',
  'Filter Maintenance',
  'Checkup',
  'Other',
]);

function mapDbServiceType(serviceType: string): ServiceTypeOption {
  return VALID_SERVICE_TYPES.has(serviceType as ServiceTypeOption)
    ? (serviceType as ServiceTypeOption)
    : 'Other';
}

function mapDbPaymentStatus(
  status:
    | Database['public']['Views']['v_job_financial_summary']['Row']['job_payment_status']
    | string
    | undefined
): ServiceJobPaymentStatus {
  switch (status) {
    case 'Paid':
      return 'Paid';
    case 'Partial':
    case 'Advance Collected':
      return 'Partial';
    case 'No Charge':
      return 'No Charge';
    case 'Unpaid':
    case 'Unbilled':
    default:
      return 'Unpaid';
  }
}

function mapDbAssignmentAction(
  action: Database['public']['Tables']['job_technician_history']['Row']['action'],
  newRole: 'primary' | 'supporting' | null
): JobAssignmentHistoryEntry['action'] {
  switch (action) {
    case 'promoted_to_primary':
      return 'Promoted to Primary';
    case 'demoted_to_supporting':
      return 'Demoted to Supporting';
    case 'unassigned':
      return 'Unassigned';
    case 'reassigned_on_deactivation':
      if (!newRole) return 'Unassigned';
      return newRole === 'primary' ? 'Promoted to Primary' : 'Assigned';
    case 'assigned':
    default:
      return 'Assigned';
  }
}

function mapMemberRoleLabel(role: DbMemberRole | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Manager';
    case 'technician':
      return 'Technician';
    default:
      return 'Team Member';
  }
}

function parseSpecializations(
  specialization: string[] | string | null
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

export interface FetchShopTechniciansOptions {
  client?: SupabaseClient<Database>;
}

export async function fetchShopTechniciansForJobs(
  organizationId: string,
  options: FetchShopTechniciansOptions = {}
): Promise<SelectableTechnician[]> {
  if (!organizationId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();

  const { data: memberRows, error: membersError } = await client
    .from('organization_members')
    .select(
      'id, user_id, role, display_name, specialization, status, can_collect_payment'
    )
    .eq('organization_id', organizationId)
    .eq('role', 'technician')
    .order('joined_at', { ascending: true });

  if (membersError) {
    throw mapSupabaseServiceJobError(membersError);
  }

  const members = memberRows ?? [];
  if (members.length === 0) return [];

  const userIds = Array.from(new Set(members.map((m) => m.user_id)));
  const userMap = new Map<
    string,
    { full_name: string | null; mobile_number: string }
  >();

  if (userIds.length > 0) {
    const { data: userRows } = await client
      .from('users')
      .select('id, full_name, mobile_number')
      .in('id', userIds);

    for (const user of userRows ?? []) {
      userMap.set(user.id, {
        full_name: user.full_name,
        mobile_number: user.mobile_number,
      });
    }
  }

  return members.map((member) => {
    const userInfo = userMap.get(member.user_id);
    const name =
      member.display_name?.trim() ||
      userInfo?.full_name?.trim() ||
      `Technician (${member.id.slice(0, 6)})`;

    return {
      id: member.id,
      name,
      phone: userInfo?.mobile_number ?? '',
      specializations: parseSpecializations(member.specialization),
      activeJobsCount: 0,
      completedThisMonth: 0,
      availability: member.status === 'active' ? 'Available' : 'On Leave',
      currentArea: '',
      accountStatus: member.status === 'active' ? 'Active' : 'Suspended',
    };
  });
}

export interface FetchShopServiceJobsOptions {
  client?: SupabaseClient<Database>;
  memberRole?: DbMemberRole;
}

export async function fetchShopServiceJobs(
  organizationId: string,
  options: FetchShopServiceJobsOptions = {}
): Promise<ServiceJobRecord[]> {
  if (!organizationId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const canReadOwnerManagerData = options.memberRole !== 'technician';

  const { data: jobRows, error: jobsError } = await client
    .from('service_jobs')
    .select(
      'id, organization_id, job_number, customer_id, appliance_id, follow_up_of_job_id, service_type, issue_description, priority, status, previous_status, status_reason_code, status_reason_note, scheduled_at, started_at, completed_at, cancelled_at, created_by_member_id, status_changed_by_member_id, created_at, updated_at'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (jobsError) {
    throw mapSupabaseServiceJobError(jobsError);
  }

  const rows = jobRows ?? [];
  if (rows.length === 0) {
    return [];
  }

  const [
    assignmentsRes,
    statusHistoryRes,
    workNotesRes,
    membersRes,
    assignmentHistoryRes,
    financialRes,
  ] = await Promise.all([
    client
      .from('job_technicians')
      .select(
        'id, job_id, member_id, assignment_role, assigned_by_member_id, assigned_at'
      )
      .eq('organization_id', organizationId),
    client
      .from('job_status_history')
      .select(
        'id, job_id, from_status, to_status, reason_code, reason_note, is_workflow_exception, changed_by_member_id, created_at'
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    client
      .from('job_work_notes')
      .select('id, job_id, author_member_id, note, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),
    client
      .from('organization_members')
      .select('id, user_id, role, display_name')
      .eq('organization_id', organizationId),
    canReadOwnerManagerData
      ? client
          .from('job_technician_history')
          .select(
            'id, job_id, member_id, action, previous_role, new_role, reason, actor_member_id, created_at'
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    canReadOwnerManagerData
      ? client
          .from('v_job_financial_summary')
          .select(
            'job_id, effective_final_bill, net_paid, due_amount, job_payment_status'
          )
          .eq('organization_id', organizationId)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (assignmentsRes.error) {
    throw mapSupabaseServiceJobError(assignmentsRes.error);
  }
  if (statusHistoryRes.error) {
    throw mapSupabaseServiceJobError(statusHistoryRes.error);
  }
  if (workNotesRes.error) {
    throw mapSupabaseServiceJobError(workNotesRes.error);
  }

  const memberUserIds = Array.from(
    new Set((membersRes.data ?? []).map((m) => m.user_id))
  );
  const userNameMap = new Map<string, string>();
  if (memberUserIds.length > 0) {
    const { data: usersData } = await client
      .from('users')
      .select('id, full_name')
      .in('id', memberUserIds);

    for (const user of usersData ?? []) {
      if (user.full_name?.trim()) {
        userNameMap.set(user.id, user.full_name.trim());
      }
    }
  }

  const memberInfoMap = new Map<
    string,
    { name: string; role: DbMemberRole }
  >();
  for (const member of membersRes.data ?? []) {
    const resolvedName =
      member.display_name?.trim() ||
      userNameMap.get(member.user_id) ||
      mapMemberRoleLabel(member.role);
    memberInfoMap.set(member.id, {
      name: resolvedName,
      role: member.role,
    });
  }

  const jobNumberById = new Map<string, string>();
  for (const row of rows) {
    jobNumberById.set(row.id, formatDbJobNumber(row.job_number));
  }

  const techAssignmentByJob = new Map<
    string,
    { primaryId: string | null; supportingIds: string[] }
  >();
  for (const row of assignmentsRes.data ?? []) {
    const existing = techAssignmentByJob.get(row.job_id) ?? {
      primaryId: null,
      supportingIds: [],
    };
    if (row.assignment_role === 'primary') {
      existing.primaryId = row.member_id;
    } else if (row.assignment_role === 'supporting') {
      existing.supportingIds.push(row.member_id);
    }
    techAssignmentByJob.set(row.job_id, existing);
  }

  const statusHistoryByJob = new Map<string, JobStatusHistoryEntry[]>();
  for (const entry of statusHistoryRes.data ?? []) {
    const list = statusHistoryByJob.get(entry.job_id) ?? [];
    const changerInfo = memberInfoMap.get(entry.changed_by_member_id);
    list.push({
      id: `jsh-${entry.id}`,
      fromStatus: (entry.from_status as ServiceJobStatus | null) ?? null,
      toStatus: entry.to_status as ServiceJobStatus,
      reasonCode: entry.reason_code ?? undefined,
      note: entry.reason_note ?? undefined,
      isWorkflowException: entry.is_workflow_exception,
      changedBy: changerInfo?.name ?? mapMemberRoleLabel(changerInfo?.role),
      changedAt: entry.created_at,
    });
    statusHistoryByJob.set(entry.job_id, list);
  }

  const assignmentHistoryByJob = new Map<
    string,
    JobAssignmentHistoryEntry[]
  >();
  if (!assignmentHistoryRes.error) {
    for (const entry of assignmentHistoryRes.data ?? []) {
      const list = assignmentHistoryByJob.get(entry.job_id) ?? [];
      const techInfo = memberInfoMap.get(entry.member_id);
      const actorInfo = memberInfoMap.get(entry.actor_member_id);
      const roleForEntry: 'Primary' | 'Supporting' =
        entry.new_role === 'supporting' ||
        (entry.new_role === null && entry.previous_role === 'supporting')
          ? 'Supporting'
          : 'Primary';

      list.push({
        id: `jah-${entry.id}`,
        technicianId: entry.member_id,
        technicianName: techInfo?.name ?? 'Technician',
        role: roleForEntry,
        action: mapDbAssignmentAction(entry.action, entry.new_role),
        changedBy: actorInfo?.name ?? mapMemberRoleLabel(actorInfo?.role),
        changedAt: entry.created_at,
      });
      assignmentHistoryByJob.set(entry.job_id, list);
    }
  }

  const workNotesByJob = new Map<string, JobWorkNote[]>();
  for (const entry of workNotesRes.data ?? []) {
    const list = workNotesByJob.get(entry.job_id) ?? [];
    const authorInfo = memberInfoMap.get(entry.author_member_id);
    const assignment = techAssignmentByJob.get(entry.job_id);
    let authorRoleLabel = mapMemberRoleLabel(authorInfo?.role);
    if (authorInfo?.role === 'technician') {
      if (assignment?.primaryId === entry.author_member_id) {
        authorRoleLabel = 'Primary Technician';
      } else if (assignment?.supportingIds.includes(entry.author_member_id)) {
        authorRoleLabel = 'Supporting Technician';
      }
    } else if (authorInfo?.role === 'owner') {
      authorRoleLabel = 'Shop Owner';
    }

    list.push({
      id: `jwn-${entry.id}`,
      authorName: authorInfo?.name ?? authorRoleLabel,
      authorRole: authorRoleLabel,
      note: entry.note,
      createdAt: entry.created_at,
    });
    workNotesByJob.set(entry.job_id, list);
  }

  const financialByJob = new Map<
    string,
    {
      effective_final_bill: number | null;
      net_paid: number;
      job_payment_status: string;
    }
  >();
  if (!financialRes.error) {
    for (const row of financialRes.data ?? []) {
      financialByJob.set(row.job_id, {
        effective_final_bill: row.effective_final_bill,
        net_paid: Number(row.net_paid ?? 0),
        job_payment_status: row.job_payment_status,
      });
    }
  }

  return rows.map((row) => {
    const { scheduledDate, scheduledTime } = extractScheduledDateAndTime(
      row.scheduled_at,
      row.created_at
    );
    const assignment = techAssignmentByJob.get(row.id);
    const financial = financialByJob.get(row.id);

    const billAmount =
      financial && financial.effective_final_bill !== null
        ? Number(financial.effective_final_bill)
        : 0;
    const paidAmount = financial ? Number(financial.net_paid ?? 0) : 0;

    const previousStatus =
      row.previous_status === 'Pending' ||
      row.previous_status === 'Assigned' ||
      row.previous_status === 'In Progress'
        ? row.previous_status
        : undefined;

    return {
      id: row.id,
      jobNumber: formatDbJobNumber(row.job_number),
      customerId: row.customer_id,
      applianceId: row.appliance_id,
      serviceType: mapDbServiceType(row.service_type),
      issueSummary: row.issue_description,
      priority: mapDbPriority(row.priority),
      scheduledDate,
      scheduledTime,
      status: row.status as ServiceJobStatus,
      previousStatus,
      statusReasonCode:
        (row.status_reason_code as
          | OnHoldReasonCode
          | CancelReasonCode
          | null) ?? undefined,
      statusReasonNote: row.status_reason_note ?? undefined,
      primaryTechnicianId: assignment?.primaryId ?? null,
      supportingTechnicianIds: assignment?.supportingIds ?? [],
      billAmount,
      paidAmount,
      paymentStatus: mapDbPaymentStatus(financial?.job_payment_status),
      followUpOfJobId: row.follow_up_of_job_id ?? undefined,
      followUpOfJobNumber: row.follow_up_of_job_id
        ? jobNumberById.get(row.follow_up_of_job_id)
        : undefined,
      statusHistory: statusHistoryByJob.get(row.id) ?? [],
      assignmentHistory: assignmentHistoryByJob.get(row.id) ?? [],
      workNotes: workNotesByJob.get(row.id) ?? [],
      createdAt: row.created_at,
    };
  });
}

export interface CreateServiceJobResult {
  jobId: string;
  jobNumber: string;
  status: ServiceJobStatus;
}

export async function createShopServiceJob(
  organizationId: string,
  values: CreateServiceJobFormValues,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<CreateServiceJobResult> {
  if (!organizationId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const primaryId = values.primaryTechnicianId?.trim() || null;
  const followUpId = values.followUpOfJobId?.trim() || null;
  const supportingIds = primaryId
    ? values.supportingTechnicianIds.filter((id) => id && id !== primaryId)
    : [];

  const { data, error } = await client.rpc('rpc_create_service_job', {
    p_organization_id: organizationId,
    p_customer_id: values.customerId,
    p_appliance_id: values.applianceId,
    p_service_type: values.serviceType,
    p_issue_description: values.issueSummary.trim(),
    p_priority: mapUiPriorityToDb(values.priority),
    p_scheduled_at: buildScheduledAtIso(
      values.scheduledDate,
      values.scheduledTime
    ),
    p_follow_up_of_job_id: followUpId,
    p_primary_technician_member_id: primaryId,
    p_supporting_technician_ids:
      supportingIds.length > 0 ? supportingIds : null,
  });

  if (error) {
    throw mapSupabaseServiceJobError(error);
  }

  const createdRow = Array.isArray(data) ? data[0] : data;
  if (!createdRow?.job_id) {
    throw new ServiceJobsApiError(
      'GENERIC',
      'Job creation succeeded without returning a job record.'
    );
  }

  const initialNote = values.notes.trim();
  if (initialNote) {
    await addShopJobWorkNote(
      organizationId,
      createdRow.job_id,
      initialNote,
      client
    );
  }

  return {
    jobId: createdRow.job_id,
    jobNumber: formatDbJobNumber(createdRow.job_number),
    status: createdRow.status as ServiceJobStatus,
  };
}

export async function updateShopServiceJob(
  organizationId: string,
  jobId: string,
  payload: {
    serviceType: ServiceTypeOption;
    issueSummary: string;
    priority: 'Normal' | 'Urgent';
    scheduledDate: string;
    scheduledTime?: string;
  },
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<string> {
  if (!organizationId || !jobId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Organization ID and Job ID are required.'
    );
  }

  const { data, error } = await client.rpc('rpc_update_service_job', {
    p_organization_id: organizationId,
    p_job_id: jobId,
    p_service_type: payload.serviceType,
    p_issue_description: payload.issueSummary.trim(),
    p_priority: mapUiPriorityToDb(payload.priority),
    p_scheduled_at: buildScheduledAtIso(
      payload.scheduledDate,
      payload.scheduledTime
    ),
  });

  if (error) {
    throw mapSupabaseServiceJobError(error);
  }

  return data ?? jobId;
}

export async function transitionShopJobStatus(
  organizationId: string,
  jobId: string,
  nextStatus: ServiceJobStatus,
  options?: {
    reasonCode?: OnHoldReasonCode | CancelReasonCode;
    note?: string;
    isWorkflowException?: boolean;
  },
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<{ jobId: string; oldStatus: ServiceJobStatus; newStatus: ServiceJobStatus }> {
  if (!organizationId || !jobId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Organization ID and Job ID are required.'
    );
  }

  const { data, error } = await client.rpc('rpc_transition_job_status', {
    p_organization_id: organizationId,
    p_job_id: jobId,
    p_new_status: nextStatus as DbJobStatus,
    p_reason_code: options?.reasonCode ?? null,
    p_reason_note: options?.note?.trim() || null,
    p_is_workflow_exception: Boolean(options?.isWorkflowException),
  });

  if (error) {
    throw mapSupabaseServiceJobError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    jobId: row?.job_id ?? jobId,
    oldStatus: (row?.old_status as ServiceJobStatus) ?? nextStatus,
    newStatus: (row?.new_status as ServiceJobStatus) ?? nextStatus,
  };
}

export async function assignShopJobTechnicians(
  organizationId: string,
  jobId: string,
  primaryTechnicianId: string | null,
  supportingTechnicianIds: string[],
  reason?: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<{
  jobId: string;
  newJobStatus: ServiceJobStatus;
  primaryMemberId: string | null;
  supportingCount: number;
}> {
  if (!organizationId || !jobId) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Organization ID and Job ID are required.'
    );
  }

  const normalizedPrimary = primaryTechnicianId?.trim() || null;
  const dedupedSupporting = normalizedPrimary
    ? Array.from(
        new Set(
          supportingTechnicianIds.filter((id) => id && id !== normalizedPrimary)
        )
      )
    : [];

  if (!normalizedPrimary && supportingTechnicianIds.length > 0) {
    throw new ServiceJobsApiError(
      'SUPPORTING_NEEDS_PRIMARY',
      'Primary Technician is required when assigning Supporting Technicians.'
    );
  }

  const { data, error } = await client.rpc(
    'rpc_assign_or_replace_technicians',
    {
      p_organization_id: organizationId,
      p_job_id: jobId,
      p_primary_technician_member_id: normalizedPrimary,
      p_supporting_technician_ids: dedupedSupporting,
      p_reason: reason?.trim() || null,
    }
  );

  if (error) {
    throw mapSupabaseServiceJobError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    jobId: row?.job_id ?? jobId,
    newJobStatus: (row?.new_job_status as ServiceJobStatus) ?? 'Pending',
    primaryMemberId: row?.primary_member_id ?? null,
    supportingCount: Number(row?.supporting_count ?? 0),
  };
}

export async function addShopJobWorkNote(
  organizationId: string,
  jobId: string,
  note: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<number> {
  if (!organizationId || !jobId || !note.trim()) {
    throw new ServiceJobsApiError(
      'INVALID_INPUT',
      'Organization ID, Job ID, and work note are required.'
    );
  }

  const { data, error } = await client.rpc('rpc_add_job_work_note', {
    p_organization_id: organizationId,
    p_job_id: jobId,
    p_note: note.trim(),
  });

  if (error) {
    throw mapSupabaseServiceJobError(error);
  }

  return Number(data ?? 0);
}
