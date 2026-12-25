import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbApplianceType,
  DbJobStatus,
  DbMemberRole,
} from '../../../types/database.types';
import type { CustomerJobStatus, CustomerRecord } from '../../customers';
import type {
  ApplianceFormValues,
  ApplianceRecord,
  ApplianceServiceHistoryRecord,
  ApplianceType,
} from '../types/appliance.types';

export type ApplianceApiErrorCode =
  | 'UNAUTHORIZED'
  | 'TRANSFER_WITH_JOBS_BLOCKED'
  | 'ARCHIVED_CUSTOMER'
  | 'NOT_FOUND'
  | 'INVALID_WARRANTY_DATES'
  | 'INVALID_INPUT'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class AppliancesApiError extends Error {
  readonly code: ApplianceApiErrorCode;
  readonly pgCode?: string;

  constructor(code: ApplianceApiErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'AppliancesApiError';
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

export function mapSupabaseApplianceError(err: unknown): AppliancesApiError {
  if (err instanceof AppliancesApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected appliance operation error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    if (lower.includes('transfer an appliance')) {
      return new AppliancesApiError('TRANSFER_WITH_JOBS_BLOCKED', msg, code);
    }
    return new AppliancesApiError('UNAUTHORIZED', msg, code);
  }

  if (code === 'P0002') {
    return new AppliancesApiError('NOT_FOUND', msg, code);
  }

  if (code === '23514') {
    if (lower.includes('archived customer')) {
      return new AppliancesApiError('ARCHIVED_CUSTOMER', msg, code);
    }
    return new AppliancesApiError('INVALID_INPUT', msg, code);
  }

  if (code === '22023' || code === '23502') {
    if (lower.includes('warranty expiry')) {
      return new AppliancesApiError('INVALID_WARRANTY_DATES', msg, code);
    }
    return new AppliancesApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new AppliancesApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new AppliancesApiError('GENERIC', msg, code || undefined);
}

export function resolveAppliancesErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseApplianceError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('appliancesModule.live.errors.unauthorized');
    case 'TRANSFER_WITH_JOBS_BLOCKED':
      return t('appliancesModule.live.errors.transferWithJobsBlocked');
    case 'ARCHIVED_CUSTOMER':
      return t('appliancesModule.live.errors.archivedCustomer');
    case 'NOT_FOUND':
      return t('appliancesModule.live.errors.notFound');
    case 'INVALID_WARRANTY_DATES':
      return t('appliancesModule.live.errors.invalidWarrantyDates');
    case 'INVALID_INPUT':
      return t('appliancesModule.live.errors.invalidInput');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('appliancesModule.live.errors.generic');
  }
}

export function deriveApplianceDisplayCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = clean.slice(-6).toUpperCase().padStart(6, '0');
  return `APP-${suffix}`;
}

export function getDhakaTodayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function toDhakaDateString(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return getDhakaTodayIso(parsed);
}

export function mapDbApplianceTypeToUi(
  dbType: DbApplianceType | string
): ApplianceType {
  switch (dbType) {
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
      return 'Other';
  }
}

export function mapUiApplianceTypeToDb(
  uiType: ApplianceType | ''
): DbApplianceType {
  switch (uiType) {
    case 'AC':
      return 'AC';
    case 'Refrigerator':
      return 'Refrigerator';
    case 'Washing Machine':
      return 'Washing Machine';
    case 'Water Purifier':
      return 'RO Purifier';
    case 'IPS':
      return 'IPS';
    default:
      return 'Other';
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

export interface FetchShopAppliancesOptions {
  client?: SupabaseClient<Database>;
  memberRole?: DbMemberRole;
  customerMap?: Map<string, CustomerRecord>;
}

export async function fetchShopAppliances(
  organizationId: string,
  options: FetchShopAppliancesOptions = {}
): Promise<ApplianceRecord[]> {
  if (!organizationId) {
    throw new AppliancesApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();

  const { data: applianceRows, error: appliancesError } = await client
    .from('appliances')
    .select(
      'id, organization_id, customer_id, appliance_type, brand, model, serial_number, installation_date, warranty_expiry_date, notes, created_at'
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (appliancesError) {
    throw mapSupabaseApplianceError(appliancesError);
  }

  const rows = applianceRows ?? [];
  if (rows.length === 0) {
    return [];
  }

  const canReadFinancials = options.memberRole !== 'technician';

  const [jobsRes, financialRes, assignmentsRes, membersRes] = await Promise.all([
    client
      .from('service_jobs')
      .select(
        'id, job_number, appliance_id, service_type, issue_description, status, scheduled_at, completed_at, created_at'
      )
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    canReadFinancials
      ? client
          .from('v_job_financial_summary')
          .select('job_id, effective_final_bill')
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

  const billByJobId = new Map<string, number>();
  for (const f of financialRows) {
    billByJobId.set(f.job_id, Number(f.effective_final_bill ?? 0));
  }

  const jobsByApplianceId = new Map<string, typeof jobRows>();
  for (const job of jobRows) {
    const list = jobsByApplianceId.get(job.appliance_id) ?? [];
    list.push(job);
    jobsByApplianceId.set(job.appliance_id, list);
  }

  return rows.map((row) => {
    const linkedCustomer = options.customerMap?.get(row.customer_id);
    const derivedAddress = linkedCustomer
      ? [linkedCustomer.address, linkedCustomer.area]
          .filter(Boolean)
          .join(', ')
          .trim()
      : '';

    const appJobs = jobsByApplianceId.get(row.id) ?? [];
    let latestCompletedDate = '';
    const serviceHistory: ApplianceServiceHistoryRecord[] = [];

    for (const job of appJobs) {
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

      if (serviceHistory.length < 10) {
        serviceHistory.push({
          id: job.id,
          jobNumber: job.job_number,
          date: jobDate || toDhakaDateString(job.created_at),
          serviceType: job.service_type,
          workSummary: job.issue_description || job.service_type,
          technicianName: primaryTechByJobId.get(job.id) ?? '—',
          amount: billByJobId.get(job.id) ?? 0,
          status: mapDbJobStatus(job.status),
        });
      }
    }

    const lastServiceDate =
      latestCompletedDate ||
      (appJobs[0]
        ? toDhakaDateString(appJobs[0].scheduled_at ?? appJobs[0].created_at)
        : '') ||
      undefined;

    const installDate =
      row.installation_date ?? toDhakaDateString(row.created_at);

    return {
      id: row.id,
      applianceCode: deriveApplianceDisplayCode(row.id),
      customerId: row.customer_id,
      applianceType: mapDbApplianceTypeToUi(row.appliance_type),
      brand: row.brand ?? '—',
      model: row.model ?? '—',
      serialNumber: row.serial_number ?? undefined,
      purchaseDate: installDate,
      installationDate: installDate,
      warrantyStartDate: row.warranty_expiry_date ? installDate : undefined,
      warrantyExpiryDate: row.warranty_expiry_date ?? undefined,
      installationAddress: derivedAddress || '—',
      lastServiceDate,
      notes: row.notes ?? undefined,
      serviceHistory,
    };
  });
}

export async function createShopAppliance(
  organizationId: string,
  values: ApplianceFormValues,
  client?: SupabaseClient<Database>
): Promise<string> {
  if (!organizationId) {
    throw new AppliancesApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const supabase = client ?? getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_create_appliance', {
    p_organization_id: organizationId,
    p_customer_id: values.customerId,
    p_appliance_type: mapUiApplianceTypeToDb(values.applianceType),
    p_brand: values.brand.trim() || null,
    p_model: values.model.trim() || null,
    p_serial_number: values.serialNumber.trim() || null,
    p_installation_date: values.installationDate || null,
    p_warranty_expiry_date: values.warrantyExpiryDate || null,
    p_notes: values.notes.trim() || null,
  });

  if (error) {
    throw mapSupabaseApplianceError(error);
  }

  if (!data) {
    throw new AppliancesApiError(
      'GENERIC',
      'Appliance creation did not return an ID.'
    );
  }

  return data;
}

export async function updateShopAppliance(
  organizationId: string,
  applianceId: string,
  values: ApplianceFormValues,
  client?: SupabaseClient<Database>
): Promise<string> {
  if (!organizationId || !applianceId) {
    throw new AppliancesApiError(
      'INVALID_INPUT',
      'Organization ID and appliance ID are required.'
    );
  }

  const supabase = client ?? getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_update_appliance', {
    p_organization_id: organizationId,
    p_appliance_id: applianceId,
    p_customer_id: values.customerId,
    p_appliance_type: mapUiApplianceTypeToDb(values.applianceType),
    p_brand: values.brand.trim() || null,
    p_model: values.model.trim() || null,
    p_serial_number: values.serialNumber.trim() || null,
    p_installation_date: values.installationDate || null,
    p_warranty_expiry_date: values.warrantyExpiryDate || null,
    p_notes: values.notes.trim() || null,
  });

  if (error) {
    throw mapSupabaseApplianceError(error);
  }

  if (!data) {
    throw new AppliancesApiError(
      'GENERIC',
      'Appliance update did not return an ID.'
    );
  }

  return data;
}
