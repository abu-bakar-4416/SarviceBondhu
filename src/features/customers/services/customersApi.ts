import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbApplianceType,
  DbCustomerStatus,
  DbJobStatus,
  DbMemberRole,
} from '../../../types/database.types';
import type { ApplianceCategory } from '../../dashboard';
import type {
  CustomerApplianceRecord,
  CustomerJobStatus,
  CustomerRecord,
  CustomerServiceHistoryRecord,
  NewCustomerFormValues,
} from '../types/customer.types';
import { formatBdPhoneDisplay } from '../utils/phone.ts';

export type CustomerApiErrorCode =
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'INVALID_MOBILE'
  | 'INVALID_INPUT'
  | 'ALREADY_IN_STATUS'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class CustomersApiError extends Error {
  readonly code: CustomerApiErrorCode;
  readonly pgCode?: string;

  constructor(code: CustomerApiErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'CustomersApiError';
    this.code = code;
    this.pgCode = pgCode;
  }
}

export interface CreateCustomerRpcResult {
  customerId: string;
  normalizedMobile: string;
  duplicateWarning: boolean;
  duplicateCount: number;
  existingMatches: { id: string; name: string; status: DbCustomerStatus }[];
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export function mapSupabaseCustomerError(err: unknown): CustomersApiError {
  if (err instanceof CustomersApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected customer operation error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    if (lower.includes('already in status')) {
      return new CustomersApiError('ALREADY_IN_STATUS', msg, code);
    }
    return new CustomersApiError('UNAUTHORIZED', msg, code);
  }

  if (code === 'P0002') {
    return new CustomersApiError('NOT_FOUND', msg, code);
  }

  if (code === '22023' || code === '23514' || code === '23502') {
    if (lower.includes('mobile')) {
      return new CustomersApiError('INVALID_MOBILE', msg, code);
    }
    return new CustomersApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new CustomersApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new CustomersApiError('GENERIC', msg, code || undefined);
}

export function resolveCustomersErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseCustomerError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('customers.live.errors.unauthorized');
    case 'NOT_FOUND':
      return t('customers.live.errors.notFound');
    case 'INVALID_MOBILE':
      return t('customers.live.errors.invalidMobile');
    case 'INVALID_INPUT':
      return t('customers.live.errors.invalidInput');
    case 'ALREADY_IN_STATUS':
      return t('customers.live.errors.alreadyInStatus');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('customers.live.errors.generic');
  }
}

export function deriveCustomerDisplayCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = clean.slice(-6).toUpperCase().padStart(6, '0');
  return `CUST-${suffix}`;
}

function getDhakaYearMonth(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  return year && month ? `${year}-${month}` : '';
}

function toDhakaDateString(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

function mapDbApplianceTypeToCategory(
  applianceType: DbApplianceType | string
): ApplianceCategory {
  switch (applianceType) {
    case 'AC':
      return 'AC';
    case 'Refrigerator':
      return 'Refrigerator';
    case 'Washing Machine':
      return 'Washing Machine';
    case 'RO Purifier':
    case 'Water Filter':
      return 'Water Purifier';
    case 'IPS':
      return 'IPS';
    default:
      return 'AC';
  }
}

function mapDbJobStatus(status: DbJobStatus | string): CustomerJobStatus {
  switch (status) {
    case 'Pending':
    case 'Assigned':
    case 'In Progress':
    case 'On Hold':
    case 'Completed':
    case 'Cancelled':
      return status;
    default:
      return 'Pending';
  }
}

export interface FetchShopCustomersOptions {
  client?: SupabaseClient<Database>;
  memberRole?: DbMemberRole;
  now?: Date;
}

export async function fetchShopCustomers(
  organizationId: string,
  options: FetchShopCustomersOptions = {}
): Promise<CustomerRecord[]> {
  if (!organizationId) {
    throw new CustomersApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const currentDhakaMonth = getDhakaYearMonth(options.now ?? new Date());
  const todayDhaka = toDhakaDateString((options.now ?? new Date()).toISOString());

  const { data: customerRows, error: customersError } = await client
    .from('customers')
    .select(
      'id, organization_id, name, mobile_number, normalized_mobile, alt_phone, address, area, notes, status, created_at, archived_at, reactivated_at'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (customersError) {
    throw mapSupabaseCustomerError(customersError);
  }

  const rows = customerRows ?? [];
  if (rows.length === 0) {
    return [];
  }

  const canReadFinancials =
    options.memberRole !== 'technician';

  const [appliancesRes, jobsRes, financialRes, assignmentsRes, membersRes] =
    await Promise.all([
      client
        .from('appliances')
        .select(
          'id, customer_id, appliance_type, brand, model, serial_number, installation_date, warranty_expiry_date'
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false }),
      client
        .from('service_jobs')
        .select(
          'id, job_number, customer_id, appliance_id, service_type, issue_description, status, scheduled_at, completed_at, created_at'
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false }),
      canReadFinancials
        ? client
            .from('v_job_financial_summary')
            .select('job_id, effective_final_bill, due_amount')
            .eq('organization_id', organizationId)
        : Promise.resolve({ data: [], error: null }),
      client
        .from('job_technicians')
        .select('job_id, member_id, assignment_role')
        .eq('organization_id', organizationId)
        .eq('assignment_role', 'primary'),
      client
        .from('organization_members')
        .select('id, display_name')
        .eq('organization_id', organizationId),
    ]);

  // Related summary enrichment is defensive: RLS may restrict technicians or empty tables cleanly.
  const applianceRows = appliancesRes.error ? [] : appliancesRes.data ?? [];
  const jobRows = jobsRes.error ? [] : jobsRes.data ?? [];
  const financialRows = financialRes.error ? [] : financialRes.data ?? [];
  const assignmentRows = assignmentsRes.error ? [] : assignmentsRes.data ?? [];
  const memberRows = membersRes.error ? [] : membersRes.data ?? [];

  const memberNameById = new Map<string, string>();
  for (const m of memberRows) {
    if (m.display_name) memberNameById.set(m.id, m.display_name);
  }

  const primaryTechByJobId = new Map<string, string>();
  for (const a of assignmentRows) {
    const techName = memberNameById.get(a.member_id);
    if (techName) primaryTechByJobId.set(a.job_id, techName);
  }

  const financialByJobId = new Map<
    string,
    { billAmount: number; dueAmount: number }
  >();
  for (const f of financialRows) {
    financialByJobId.set(f.job_id, {
      billAmount: Number(f.effective_final_bill ?? 0),
      dueAmount: Number(f.due_amount ?? 0),
    });
  }

  const applianceLabelById = new Map<string, string>();
  const appliancesByCustomerId = new Map<string, CustomerApplianceRecord[]>();

  for (const app of applianceRows) {
    const brandModel =
      [app.brand, app.model].filter(Boolean).join(' ').trim() ||
      app.appliance_type;
    applianceLabelById.set(app.id, brandModel);

    const warrantyStatus =
      app.warranty_expiry_date && app.warranty_expiry_date >= todayDhaka
        ? 'In Warranty'
        : 'Expired';

    const list = appliancesByCustomerId.get(app.customer_id) ?? [];
    list.push({
      id: app.id,
      category: mapDbApplianceTypeToCategory(app.appliance_type),
      brandModel,
      serialNumber: app.serial_number ?? '-',
      installedDate: app.installation_date ?? '',
      warrantyStatus,
    });
    appliancesByCustomerId.set(app.customer_id, list);
  }

  const jobsByCustomerId = new Map<string, typeof jobRows>();
  for (const job of jobRows) {
    const list = jobsByCustomerId.get(job.customer_id) ?? [];
    list.push(job);
    jobsByCustomerId.set(job.customer_id, list);
  }

  return rows.map((row) => {
    const customerAppliances = appliancesByCustomerId.get(row.id) ?? [];
    const customerJobs = jobsByCustomerId.get(row.id) ?? [];

    let outstandingDue = 0;
    let latestCompletedDate = '';
    const recentHistory: CustomerServiceHistoryRecord[] = [];

    for (const job of customerJobs) {
      const fin = financialByJobId.get(job.id);
      if (fin) {
        outstandingDue += fin.dueAmount;
      }

      const jobDate = toDhakaDateString(
        job.completed_at ?? job.scheduled_at ?? job.created_at
      );
      if (
        job.status === 'Completed' &&
        jobDate &&
        (!latestCompletedDate || jobDate > latestCompletedDate)
      ) {
        latestCompletedDate = jobDate;
      }

      if (recentHistory.length < 10) {
        recentHistory.push({
          id: job.id,
          jobNumber: job.job_number,
          dateLabel: jobDate || toDhakaDateString(job.created_at),
          applianceLabel: applianceLabelById.get(job.appliance_id) ?? '—',
          workSummary: job.issue_description || job.service_type,
          technicianName: primaryTechByJobId.get(job.id) ?? '—',
          amount: fin ? fin.billAmount : 0,
          status: mapDbJobStatus(job.status),
        });
      }
    }

    const lastServiceDate =
      latestCompletedDate ||
      (customerJobs[0]
        ? toDhakaDateString(
            customerJobs[0].scheduled_at ?? customerJobs[0].created_at
          )
        : '') ||
      'Not serviced yet';

    return {
      id: row.id,
      customerCode: deriveCustomerDisplayCode(row.id),
      name: row.name,
      phone: formatBdPhoneDisplay(row.mobile_number),
      alternativePhone: row.alt_phone
        ? formatBdPhoneDisplay(row.alt_phone)
        : undefined,
      address: row.address ?? '',
      area: row.area ?? '',
      notes: row.notes ?? undefined,
      status: row.status === 'archived' ? 'Archived' : 'Active',
      isNewThisMonth: getDhakaYearMonth(row.created_at) === currentDhakaMonth,
      totalJobs: customerJobs.length,
      outstandingDue,
      lastServiceDate,
      appliances: customerAppliances,
      recentHistory,
    };
  });
}

export async function createShopCustomer(
  organizationId: string,
  values: NewCustomerFormValues,
  client?: SupabaseClient<Database>
): Promise<CreateCustomerRpcResult> {
  if (!organizationId) {
    throw new CustomersApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const supabase = client ?? getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_create_customer', {
    p_organization_id: organizationId,
    p_name: values.name.trim(),
    p_mobile_number: values.phone.trim(),
    p_alt_phone: values.alternativePhone.trim() || null,
    p_address: values.address.trim() || null,
    p_area: values.area.trim() || null,
    p_notes: values.notes.trim() || null,
  });

  if (error) {
    throw mapSupabaseCustomerError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.customer_id) {
    throw new CustomersApiError(
      'GENERIC',
      'Customer creation did not return a customer ID.'
    );
  }

  const matches = Array.isArray(row.existing_matches)
    ? (row.existing_matches as {
        id: string;
        name: string;
        status: DbCustomerStatus;
      }[])
    : [];

  return {
    customerId: row.customer_id,
    normalizedMobile: row.normalized_mobile,
    duplicateWarning: Boolean(row.duplicate_warning),
    duplicateCount: Number(row.duplicate_count ?? 0),
    existingMatches: matches,
  };
}

export async function toggleShopCustomerStatus(
  organizationId: string,
  customerId: string,
  targetStatus: DbCustomerStatus,
  reason?: string,
  client?: SupabaseClient<Database>
): Promise<DbCustomerStatus> {
  if (!organizationId || !customerId) {
    throw new CustomersApiError(
      'INVALID_INPUT',
      'Organization ID and customer ID are required.'
    );
  }

  const supabase = client ?? getSupabaseClient();
  const { data, error } = await supabase.rpc(
    'rpc_archive_or_reactivate_customer',
    {
      p_organization_id: organizationId,
      p_customer_id: customerId,
      p_target_status: targetStatus,
      p_reason: reason?.trim() || null,
    }
  );

  if (error) {
    throw mapSupabaseCustomerError(error);
  }

  return data === 'archived' ? 'archived' : 'active';
}
