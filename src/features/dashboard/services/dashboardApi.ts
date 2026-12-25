import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type { Database } from '../../../types/database.types';
import { formatDbJobNumber } from '../../service-jobs/services/serviceJobsApi.ts';
import { parseDbSpecializations } from '../../technicians/services/techniciansApi.ts';
import type {
  ApplianceCategory,
  DashboardPaymentStatus,
  JobPriority,
  JobStatus,
  JobStatusCount,
  LiveDashboardSummary,
  OutstandingPaymentItem,
  RecentServiceJob,
  TechnicianAvailability,
  TechnicianOverviewItem,
} from '../types/dashboard.types';

export type DashboardApiErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class DashboardApiError extends Error {
  readonly code: DashboardApiErrorCode;
  readonly pgCode?: string;

  constructor(code: DashboardApiErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'DashboardApiError';
    this.code = code;
    this.pgCode = pgCode;
  }
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
}

export function mapSupabaseDashboardError(err: unknown): DashboardApiError {
  if (err instanceof DashboardApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected dashboard query error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    return new DashboardApiError('UNAUTHORIZED', msg, code);
  }

  if (code === '22P02' || code === '22023') {
    return new DashboardApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('fetch failed')
  ) {
    return new DashboardApiError('NETWORK_ERROR', msg, code);
  }

  return new DashboardApiError('GENERIC', msg, code);
}

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

export function resolveDashboardErrorMessage(
  err: unknown,
  t: TranslateFn
): string {
  const mapped = mapSupabaseDashboardError(err);
  if (mapped.code === 'UNAUTHORIZED') {
    return t('dashboard.liveStates.errors.unauthorized');
  }
  if (mapped.code === 'NETWORK_ERROR') {
    return t('dashboard.liveStates.errors.network');
  }
  return t('dashboard.liveStates.errors.generic');
}

const VALID_JOB_STATUSES: JobStatus[] = [
  'Pending',
  'Assigned',
  'In Progress',
  'On Hold',
  'Completed',
  'Cancelled',
];

function normalizeJobStatus(raw: unknown): JobStatus {
  return VALID_JOB_STATUSES.includes(raw as JobStatus)
    ? (raw as JobStatus)
    : 'Pending';
}

function normalizeApplianceCategory(raw: unknown): ApplianceCategory {
  if (
    raw === 'AC' ||
    raw === 'Refrigerator' ||
    raw === 'Water Purifier' ||
    raw === 'Washing Machine' ||
    raw === 'IPS'
  ) {
    return raw;
  }
  return 'AC';
}

function normalizePaymentStatus(raw: unknown): DashboardPaymentStatus | null {
  if (
    raw === 'Paid' ||
    raw === 'Partial' ||
    raw === 'Unpaid' ||
    raw === 'Unbilled' ||
    raw === 'Advance Collected' ||
    raw === 'No Charge'
  ) {
    return raw;
  }
  return null;
}

interface RawRecentJobRow {
  id?: unknown;
  jobNumber?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  area?: unknown;
  applianceCategory?: unknown;
  applianceModel?: unknown;
  issueSummary?: unknown;
  technicianName?: unknown;
  scheduledAt?: unknown;
  createdAt?: unknown;
  priority?: unknown;
  status?: unknown;
  totalAmount?: unknown;
  paymentStatus?: unknown;
}

interface RawOutstandingRow {
  id?: unknown;
  jobNumber?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  serviceLabel?: unknown;
  totalAmount?: unknown;
  paidAmount?: unknown;
  dueAmount?: unknown;
  paymentStatus?: unknown;
  dueSinceIso?: unknown;
}

interface RawTechnicianRow {
  id?: unknown;
  name?: unknown;
  phone?: unknown;
  specializations?: unknown;
  activeJobsCount?: unknown;
  completedThisMonth?: unknown;
  availability?: unknown;
  currentArea?: unknown;
}

export function mapRpcDashboardSummaryRow(row: {
  organization_id: string;
  member_role: 'owner' | 'manager' | 'technician';
  can_view_financials: boolean;
  bdt_today: string;
  total_customers: number;
  total_appliances: number;
  total_service_jobs: number;
  todays_jobs_count: number;
  todays_completed_count: number;
  monthly_collected_amount: number | null;
  today_collected_amount: number | null;
  total_outstanding_due: number | null;
  outstanding_jobs_count: number | null;
  status_breakdown: unknown;
  recent_jobs: unknown;
  outstanding_payments: unknown;
  technicians: unknown;
}): LiveDashboardSummary {
  const canViewFinancials = Boolean(row.can_view_financials);

  const rawBreakdown = Array.isArray(row.status_breakdown)
    ? (row.status_breakdown as Array<{ status?: unknown; count?: unknown }>)
    : [];
  const breakdownMap = new Map<JobStatus, number>();
  for (const item of rawBreakdown) {
    const status = normalizeJobStatus(item.status);
    breakdownMap.set(status, Number(item.count ?? 0));
  }
  const statusBreakdown: JobStatusCount[] = VALID_JOB_STATUSES.map((status) => ({
    status,
    count: breakdownMap.get(status) ?? 0,
  }));

  const rawRecent = Array.isArray(row.recent_jobs)
    ? (row.recent_jobs as RawRecentJobRow[])
    : [];
  const recentJobs: RecentServiceJob[] = rawRecent.map((item) => {
    const rawSchedule =
      typeof item.scheduledAt === 'string' && item.scheduledAt
        ? item.scheduledAt
        : typeof item.createdAt === 'string'
          ? item.createdAt
          : '';
    return {
      id: String(item.id ?? ''),
      jobNumber: formatDbJobNumber(String(item.jobNumber ?? '')),
      customerName: String(item.customerName ?? ''),
      customerPhone: String(item.customerPhone ?? ''),
      area: String(item.area ?? ''),
      applianceCategory: normalizeApplianceCategory(item.applianceCategory),
      applianceModel: String(item.applianceModel ?? ''),
      issueSummary: String(item.issueSummary ?? ''),
      technicianName:
        typeof item.technicianName === 'string' && item.technicianName.trim()
          ? item.technicianName.trim()
          : null,
      scheduledLabel: rawSchedule,
      priority: (item.priority === 'Urgent' ? 'Urgent' : 'Normal') as JobPriority,
      status: normalizeJobStatus(item.status),
      totalAmount:
        canViewFinancials && item.totalAmount !== null && item.totalAmount !== undefined
          ? Number(item.totalAmount)
          : null,
      paymentStatus: canViewFinancials
        ? normalizePaymentStatus(item.paymentStatus)
        : null,
    };
  });

  const rawOutstanding =
    canViewFinancials && Array.isArray(row.outstanding_payments)
      ? (row.outstanding_payments as RawOutstandingRow[])
      : [];
  const outstandingPayments: OutstandingPaymentItem[] = rawOutstanding.map(
    (item) => ({
      id: String(item.id ?? ''),
      jobNumber: formatDbJobNumber(String(item.jobNumber ?? '')),
      customerName: String(item.customerName ?? ''),
      customerPhone: String(item.customerPhone ?? ''),
      serviceLabel: String(item.serviceLabel ?? ''),
      totalAmount: Number(item.totalAmount ?? 0),
      paidAmount: Number(item.paidAmount ?? 0),
      dueAmount: Number(item.dueAmount ?? 0),
      paymentStatus: item.paymentStatus === 'Partial' ? 'Partial' : 'Unpaid',
      dueSinceLabel:
        typeof item.dueSinceIso === 'string' ? item.dueSinceIso : '',
    })
  );

  const rawTechs = Array.isArray(row.technicians)
    ? (row.technicians as RawTechnicianRow[])
    : [];
  const technicians: TechnicianOverviewItem[] = rawTechs.map((item) => {
    const specsRaw = Array.isArray(item.specializations)
      ? item.specializations.map(String)
      : [];
    const availability: TechnicianAvailability =
      item.availability === 'In Field'
        ? 'In Field'
        : item.availability === 'On Leave'
          ? 'On Leave'
          : 'Available';

    return {
      id: String(item.id ?? ''),
      name: String(item.name ?? ''),
      phone: String(item.phone ?? ''),
      specializations: parseDbSpecializations(specsRaw),
      activeJobsCount: Number(item.activeJobsCount ?? 0),
      completedThisMonth: Number(item.completedThisMonth ?? 0),
      availability,
      currentArea: typeof item.currentArea === 'string' ? item.currentArea : '',
    };
  });

  return {
    organizationId: row.organization_id,
    memberRole: row.member_role,
    canViewFinancials,
    bdtToday: row.bdt_today,
    totalCustomers: Number(row.total_customers ?? 0),
    totalAppliances: Number(row.total_appliances ?? 0),
    totalServiceJobs: Number(row.total_service_jobs ?? 0),
    todaysJobsCount: Number(row.todays_jobs_count ?? 0),
    todaysCompletedCount: Number(row.todays_completed_count ?? 0),
    monthlyCollectedAmount:
      canViewFinancials && row.monthly_collected_amount !== null
        ? Number(row.monthly_collected_amount)
        : null,
    todayCollectedAmount:
      canViewFinancials && row.today_collected_amount !== null
        ? Number(row.today_collected_amount)
        : null,
    totalOutstandingDue:
      canViewFinancials && row.total_outstanding_due !== null
        ? Number(row.total_outstanding_due)
        : null,
    outstandingJobsCount:
      canViewFinancials && row.outstanding_jobs_count !== null
        ? Number(row.outstanding_jobs_count)
        : null,
    statusBreakdown,
    recentJobs,
    outstandingPayments,
    technicians,
  };
}

export async function fetchLiveDashboardSummary(
  organizationId: string,
  options: { client?: SupabaseClient<Database> } = {}
): Promise<LiveDashboardSummary> {
  if (!organizationId) {
    throw new DashboardApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const { data, error } = await client.rpc('rpc_get_dashboard_summary', {
    p_organization_id: organizationId,
  });

  if (error) {
    throw mapSupabaseDashboardError(error);
  }

  const firstRow = Array.isArray(data) ? data[0] : data;
  if (!firstRow) {
    throw new DashboardApiError(
      'GENERIC',
      'Dashboard summary returned an empty response.'
    );
  }

  return mapRpcDashboardSummaryRow(firstRow);
}
