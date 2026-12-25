import type { SupabaseClient } from '@supabase/supabase-js';
import type { TranslationKey, TranslationParams } from '../../../i18n';
import { getSupabaseClient } from '../../../services/supabaseClient.ts';
import type {
  Database,
  DbBillType,
  DbMemberRole,
  DbPaymentMethod,
} from '../../../types/database.types';
import {
  fetchShopStaffMembers,
  type LiveShopStaffMember,
} from '../../technicians/services/techniciansApi.ts';
import type {
  CollectorRole,
  PaymentMethod,
  PaymentRecord,
} from '../types/billing.types';

export type BillingApiErrorCode =
  | 'UNAUTHORIZED'
  | 'OVERPAYMENT'
  | 'FUTURE_DATE'
  | 'DIGITAL_REF_REQUIRED'
  | 'NO_CHARGE_OR_CANCELLED'
  | 'BILL_LOCKED'
  | 'DUPLICATE_IDEMPOTENCY'
  | 'REFUND_BLOCKS_VOID'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'NETWORK_ERROR'
  | 'GENERIC';

export class BillingApiError extends Error {
  readonly code: BillingApiErrorCode;
  readonly pgCode?: string;

  constructor(code: BillingApiErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'BillingApiError';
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

export function mapSupabaseBillingError(err: unknown): BillingApiError {
  if (err instanceof BillingApiError) return err;

  const pgErr = (err ?? {}) as PostgrestErrorLike;
  const code = pgErr.code ?? '';
  const msg = pgErr.message ?? 'Unexpected billing operation error.';
  const lower = msg.toLowerCase();

  if (code === '42501') {
    if (lower.includes('bill is locked after payment')) {
      return new BillingApiError('BILL_LOCKED', msg, code);
    }
    return new BillingApiError('UNAUTHORIZED', msg, code);
  }

  if (code === '23505') {
    if (lower.includes('idempotency')) {
      return new BillingApiError('DUPLICATE_IDEMPOTENCY', msg, code);
    }
    return new BillingApiError('INVALID_INPUT', msg, code);
  }

  if (code === 'P0002') {
    return new BillingApiError('NOT_FOUND', msg, code);
  }

  if (code === '23514') {
    if (lower.includes('exceeds current due') || lower.includes('overpayment')) {
      return new BillingApiError('OVERPAYMENT', msg, code);
    }
    if (lower.includes('future payment') || lower.includes('future refund')) {
      return new BillingApiError('FUTURE_DATE', msg, code);
    }
    if (lower.includes('cancelled')) {
      return new BillingApiError('NO_CHARGE_OR_CANCELLED', msg, code);
    }
    if (lower.includes('refund') && lower.includes('void')) {
      return new BillingApiError('REFUND_BLOCKS_VOID', msg, code);
    }
    return new BillingApiError('INVALID_INPUT', msg, code);
  }

  if (code === '22023') {
    if (lower.includes('transaction id')) {
      return new BillingApiError('DIGITAL_REF_REQUIRED', msg, code);
    }
    return new BillingApiError('INVALID_INPUT', msg, code);
  }

  if (code === '23502' || code === '22P02') {
    return new BillingApiError('INVALID_INPUT', msg, code);
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  ) {
    return new BillingApiError('NETWORK_ERROR', msg, code || undefined);
  }

  return new BillingApiError('GENERIC', msg, code || undefined);
}

export function resolveBillingErrorMessage(
  err: unknown,
  t: (
    key: TranslationKey | (string & {}),
    params?: TranslationParams,
    fallback?: string
  ) => string
): string {
  const mapped = mapSupabaseBillingError(err);
  switch (mapped.code) {
    case 'UNAUTHORIZED':
      return t('billingModule.live.errors.unauthorized');
    case 'OVERPAYMENT':
      return t('billingModule.live.errors.overpayment');
    case 'FUTURE_DATE':
      return t('billingModule.live.errors.futureDate');
    case 'DIGITAL_REF_REQUIRED':
      return t('billingModule.live.errors.digitalRefRequired');
    case 'NO_CHARGE_OR_CANCELLED':
      return t('billingModule.live.errors.noChargeOrCancelled');
    case 'BILL_LOCKED':
      return t('billingModule.live.errors.billLocked');
    case 'DUPLICATE_IDEMPOTENCY':
      return t('billingModule.live.errors.duplicateIdempotency');
    case 'REFUND_BLOCKS_VOID':
      return t('billingModule.live.errors.refundBlocksVoid');
    case 'NOT_FOUND':
      return t('billingModule.live.errors.notFound');
    case 'INVALID_INPUT':
      return t('billingModule.live.errors.invalidInput');
    case 'NETWORK_ERROR':
      return t('errors.networkLost');
    default:
      return t('billingModule.live.errors.generic');
  }
}

export function derivePaymentDisplayCode(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  const suffix = clean.slice(-6).toUpperCase().padStart(6, '0');
  return `PAY-${suffix}`;
}

export function generatePaymentIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export type LiveJobFinancialSummary =
  Database['public']['Views']['v_job_financial_summary']['Row'];

export interface LiveJobBillRecord {
  id: string;
  jobId: string;
  billType: DbBillType;
  totalAmount: number;
  serviceCharge: number;
  partsCost: number;
  fixedDiscount: number;
  finalBill: number;
  updatedAt: string;
}

export interface LiveBillingSnapshot {
  summaries: LiveJobFinancialSummary[];
  bills: LiveJobBillRecord[];
  payments: PaymentRecord[];
  staffMembers: LiveShopStaffMember[];
}

function mapDbRoleToCollectorRole(role: DbMemberRole | undefined): CollectorRole {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Manager';
    default:
      return 'Technician';
  }
}

export async function fetchLiveBillingData(
  organizationId: string,
  options: {
    client?: SupabaseClient<Database>;
    memberRole?: DbMemberRole;
  } = {}
): Promise<LiveBillingSnapshot> {
  if (!organizationId) {
    throw new BillingApiError(
      'INVALID_INPUT',
      'Active shop organization ID is required.'
    );
  }

  const client = options.client ?? getSupabaseClient();
  const canReadLedger = options.memberRole !== 'technician';

  const staffPromise = fetchShopStaffMembers(organizationId, { client });

  if (!canReadLedger) {
    const staffMembers = await staffPromise;
    return {
      summaries: [],
      bills: [],
      payments: [],
      staffMembers,
    };
  }

  const [staffMembers, summariesRes, billsRes, paymentsRes] = await Promise.all([
    staffPromise,
    client
      .from('v_job_financial_summary')
      .select(
        'job_id, organization_id, job_number, job_status, bill_id, bill_exists, bill_type, raw_final_bill, effective_final_bill, total_paid, total_refunded, net_paid, pending_refund_amount, due_amount, refundable_amount, job_payment_status'
      )
      .eq('organization_id', organizationId),
    client
      .from('job_bills')
      .select(
        'id, organization_id, job_id, bill_type, total_amount, service_charge, parts_cost, fixed_discount, final_bill, updated_at'
      )
      .eq('organization_id', organizationId),
    client
      .from('payments')
      .select(
        'id, organization_id, job_id, bill_id, amount, payment_method, transaction_id, reference_note, payment_date, entry_at, collected_by_member_id, recorded_by_member_id, idempotency_key, status, voided_by_member_id, voided_at, void_reason'
      )
      .eq('organization_id', organizationId)
      .order('entry_at', { ascending: false })
      .order('id', { ascending: false }),
  ]);

  if (summariesRes.error) {
    throw mapSupabaseBillingError(summariesRes.error);
  }
  if (billsRes.error) {
    throw mapSupabaseBillingError(billsRes.error);
  }
  if (paymentsRes.error) {
    throw mapSupabaseBillingError(paymentsRes.error);
  }

  const staffMap = new Map(staffMembers.map((m) => [m.id, m]));

  const summaries: LiveJobFinancialSummary[] = (summariesRes.data ?? []).map(
    (row) => ({
      ...row,
      raw_final_bill:
        row.raw_final_bill !== null ? Number(row.raw_final_bill) : null,
      effective_final_bill:
        row.effective_final_bill !== null
          ? Number(row.effective_final_bill)
          : null,
      total_paid: Number(row.total_paid ?? 0),
      total_refunded: Number(row.total_refunded ?? 0),
      net_paid: Number(row.net_paid ?? 0),
      pending_refund_amount: Number(row.pending_refund_amount ?? 0),
      due_amount: Number(row.due_amount ?? 0),
      refundable_amount: Number(row.refundable_amount ?? 0),
    })
  );

  const bills: LiveJobBillRecord[] = (billsRes.data ?? []).map((row) => ({
    id: row.id,
    jobId: row.job_id,
    billType: row.bill_type,
    totalAmount: Number(row.total_amount ?? 0),
    serviceCharge: Number(row.service_charge ?? 0),
    partsCost: Number(row.parts_cost ?? 0),
    fixedDiscount: Number(row.fixed_discount ?? 0),
    finalBill: Number(row.final_bill ?? 0),
    updatedAt: row.updated_at,
  }));

  const payments: PaymentRecord[] = (paymentsRes.data ?? []).map((row) => {
    const collector = staffMap.get(row.collected_by_member_id);
    const recorder = staffMap.get(row.recorded_by_member_id);
    const voider = row.voided_by_member_id
      ? staffMap.get(row.voided_by_member_id)
      : undefined;

    return {
      id: row.id,
      paymentCode: derivePaymentDisplayCode(row.id),
      jobId: row.job_id,
      amount: Number(row.amount),
      paymentMethod: row.payment_method as PaymentMethod,
      paymentDate: row.payment_date,
      entryAt: row.entry_at,
      collectedById: row.collected_by_member_id,
      collectedByName: collector?.name ?? 'Shop Owner',
      collectedByRole: mapDbRoleToCollectorRole(collector?.role),
      recordedByName: recorder?.name ?? 'Shop Owner',
      transactionId: row.transaction_id ?? undefined,
      referenceNote: row.reference_note ?? undefined,
      status: row.status === 'voided' ? 'Voided' : 'Valid',
      isAdvance: row.bill_id === null,
      voidedAt: row.voided_at ?? undefined,
      voidReason: row.void_reason ?? undefined,
      voidedByName: voider?.name,
    };
  });

  return {
    summaries,
    bills,
    payments,
    staffMembers,
  };
}

export interface UpsertJobBillPayload {
  jobId: string;
  billType: DbBillType;
  totalAmount?: number;
  serviceCharge?: number;
  partsCost?: number;
  fixedDiscount?: number;
}

export interface UpsertJobBillResult {
  jobId: string;
  billId: string;
  billType: DbBillType;
  finalBill: number;
  totalPaid: number;
  totalRefunded: number;
  netPaid: number;
  dueAmount: number;
  refundableAmount: number;
  jobPaymentStatus: LiveJobFinancialSummary['job_payment_status'];
}

export async function upsertShopJobBill(
  organizationId: string,
  payload: UpsertJobBillPayload,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<UpsertJobBillResult> {
  if (!organizationId || !payload.jobId) {
    throw new BillingApiError(
      'INVALID_INPUT',
      'Organization ID and Job ID are required.'
    );
  }

  const { data, error } = await client.rpc('rpc_upsert_job_bill', {
    p_organization_id: organizationId,
    p_job_id: payload.jobId,
    p_bill_type: payload.billType,
    p_total_amount: payload.totalAmount ?? 0,
    p_service_charge: payload.serviceCharge ?? 0,
    p_parts_cost: payload.partsCost ?? 0,
    p_fixed_discount: payload.fixedDiscount ?? 0,
  });

  if (error) {
    throw mapSupabaseBillingError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.bill_id) {
    throw new BillingApiError(
      'GENERIC',
      'Bill save completed without returning bill summary.'
    );
  }

  return {
    jobId: row.job_id,
    billId: row.bill_id,
    billType: row.bill_type,
    finalBill: Number(row.final_bill ?? 0),
    totalPaid: Number(row.total_paid ?? 0),
    totalRefunded: Number(row.total_refunded ?? 0),
    netPaid: Number(row.net_paid ?? 0),
    dueAmount: Number(row.due_amount ?? 0),
    refundableAmount: Number(row.refundable_amount ?? 0),
    jobPaymentStatus: row.job_payment_status,
  };
}

export interface RecordPaymentPayload {
  jobId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  collectedByMemberId?: string | null;
  transactionId?: string;
  referenceNote?: string;
  idempotencyKey?: string;
}

export interface RecordPaymentResult {
  paymentId: string;
  paymentCode: string;
  jobId: string;
  billId: string | null;
  amount: number;
  totalPaid: number;
  netPaid: number;
  dueAmount: number;
  jobPaymentStatus: LiveJobFinancialSummary['job_payment_status'];
  isDuplicateRetry: boolean;
}

export async function recordShopPayment(
  organizationId: string,
  payload: RecordPaymentPayload,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<RecordPaymentResult> {
  if (!organizationId || !payload.jobId) {
    throw new BillingApiError(
      'INVALID_INPUT',
      'Organization ID and Job ID are required.'
    );
  }

  const idempotencyKey =
    payload.idempotencyKey?.trim() || generatePaymentIdempotencyKey();

  const { data, error } = await client.rpc('rpc_record_payment', {
    p_organization_id: organizationId,
    p_job_id: payload.jobId,
    p_amount: payload.amount,
    p_payment_method: payload.paymentMethod as DbPaymentMethod,
    p_payment_date: payload.paymentDate,
    p_collected_by_member_id: payload.collectedByMemberId?.trim() || null,
    p_transaction_id: payload.transactionId?.trim() || null,
    p_reference_note: payload.referenceNote?.trim() || null,
    p_idempotency_key: idempotencyKey,
  });

  if (error) {
    throw mapSupabaseBillingError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.payment_id) {
    throw new BillingApiError(
      'GENERIC',
      'Payment recording completed without returning a payment ID.'
    );
  }

  return {
    paymentId: row.payment_id,
    paymentCode: derivePaymentDisplayCode(row.payment_id),
    jobId: row.job_id,
    billId: row.bill_id,
    amount: Number(row.amount),
    totalPaid: Number(row.total_paid ?? 0),
    netPaid: Number(row.net_paid ?? 0),
    dueAmount: Number(row.due_amount ?? 0),
    jobPaymentStatus: row.job_payment_status,
    isDuplicateRetry: Boolean(row.is_duplicate_retry),
  };
}

export interface VoidPaymentResult {
  paymentId: string;
  paymentCode: string;
  totalPaid: number;
  totalRefunded: number;
  netPaid: number;
  dueAmount: number;
  refundableAmount: number;
  jobPaymentStatus: LiveJobFinancialSummary['job_payment_status'];
}

export async function voidShopPayment(
  organizationId: string,
  jobId: string,
  paymentId: string,
  reason: string,
  client: SupabaseClient<Database> = getSupabaseClient()
): Promise<VoidPaymentResult> {
  if (!organizationId || !jobId || !paymentId) {
    throw new BillingApiError(
      'INVALID_INPUT',
      'Organization ID, Job ID, and Payment ID are required.'
    );
  }
  if (!reason.trim()) {
    throw new BillingApiError(
      'INVALID_INPUT',
      'A reason is mandatory to void a payment.'
    );
  }

  const { data, error } = await client.rpc('rpc_void_or_reverse_payment', {
    p_organization_id: organizationId,
    p_job_id: jobId,
    p_payment_id: paymentId,
    p_reason: reason.trim(),
    p_correction_request_id: null,
  });

  if (error) {
    throw mapSupabaseBillingError(error);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    paymentId: row?.payment_id ?? paymentId,
    paymentCode: derivePaymentDisplayCode(row?.payment_id ?? paymentId),
    totalPaid: Number(row?.total_paid ?? 0),
    totalRefunded: Number(row?.total_refunded ?? 0),
    netPaid: Number(row?.net_paid ?? 0),
    dueAmount: Number(row?.due_amount ?? 0),
    refundableAmount: Number(row?.refundable_amount ?? 0),
    jobPaymentStatus: row?.job_payment_status ?? 'Unpaid',
  };
}
