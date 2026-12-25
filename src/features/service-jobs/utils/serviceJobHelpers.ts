import { formatApplianceDate } from '../../appliances/utils/applianceHelpers';
import type { ApplianceRecord } from '../../appliances/types/appliance.types';
import type { CustomerRecord } from '../../customers';
import type { TechnicianOverviewItem } from '../../dashboard';
import type {
  CancelReasonCode,
  OnHoldReasonCode,
  ServiceJobPaymentStatus,
  ServiceJobRecord,
  ServiceJobStatus,
  ServiceTypeOption,
} from '../types/serviceJob.types';

export const SERVICE_JOB_STATUSES: ServiceJobStatus[] = [
  'Pending',
  'Assigned',
  'In Progress',
  'On Hold',
  'Completed',
  'Cancelled',
];

export const SERVICE_TYPE_OPTIONS: ServiceTypeOption[] = [
  'Repair',
  'Regular Servicing',
  'Installation',
  'Filter Maintenance',
  'Checkup',
  'Other',
];

export const ON_HOLD_REASONS: OnHoldReasonCode[] = [
  'Waiting for Parts',
  'Waiting for Customer Decision',
  'Technician Issue',
  'Waiting for Additional Work Approval',
  'Other',
];

export const CANCEL_REASONS: CancelReasonCode[] = [
  'Customer Cancelled',
  'Customer Unreachable',
  'Job Created by Mistake',
  'Parts Unavailable',
  'Other',
];

export function formatScheduledTime12h(time24OrLabel: string): string {
  const trimmed = time24OrLabel.trim();
  if (!trimmed) return 'Flexible';
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;

  const hours24 = Number(match[1]);
  const minutes = match[2];
  if (Number.isNaN(hours24)) return trimmed;

  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

export function formatJobDateLabel(isoDate: string): string {
  return formatApplianceDate(isoDate);
}

export function computeDueAmount(
  job: Pick<ServiceJobRecord, 'billAmount' | 'paidAmount'>
): number {
  return Math.max(0, job.billAmount - job.paidAmount);
}

export function derivePaymentStatus(
  billAmount: number,
  paidAmount: number
): ServiceJobPaymentStatus {
  if (billAmount <= 0) return 'No Charge';
  if (paidAmount <= 0) return 'Unpaid';
  if (paidAmount < billAmount) return 'Partial';
  return 'Paid';
}

export function isTerminalJobStatus(status: ServiceJobStatus): boolean {
  return status === 'Completed' || status === 'Cancelled';
}

/**
 * Returns the normal next workflow statuses per MVP_BUSINESS_RULES.md Section 12.
 * Terminal states (Completed, Cancelled) cannot transition.
 */
export function getNormalNextStatuses(
  job: Pick<ServiceJobRecord, 'status' | 'previousStatus' | 'primaryTechnicianId'>
): ServiceJobStatus[] {
  switch (job.status) {
    case 'Pending':
      return job.primaryTechnicianId
        ? ['Assigned', 'Cancelled']
        : ['Cancelled'];
    case 'Assigned':
      return ['In Progress', 'On Hold', 'Cancelled'];
    case 'In Progress':
      return ['Completed', 'On Hold', 'Cancelled'];
    case 'On Hold': {
      const resumeTarget: ServiceJobStatus =
        job.previousStatus ??
        (job.primaryTechnicianId ? 'Assigned' : 'Pending');
      return [resumeTarget, 'Cancelled'];
    }
    case 'Completed':
    case 'Cancelled':
      return [];
  }
}

export function resolveJobEntities(
  job: ServiceJobRecord,
  customerMap: Map<string, CustomerRecord>,
  applianceMap: Map<string, ApplianceRecord>,
  technicianMap: Map<string, TechnicianOverviewItem>
) {
  const customer = customerMap.get(job.customerId) ?? null;
  const appliance = applianceMap.get(job.applianceId) ?? null;
  const primaryTechnician = job.primaryTechnicianId
    ? (technicianMap.get(job.primaryTechnicianId) ?? null)
    : null;
  const supportingTechnicians = job.supportingTechnicianIds
    .map((id) => technicianMap.get(id))
    .filter((item): item is TechnicianOverviewItem => Boolean(item));

  return {
    customer,
    appliance,
    primaryTechnician,
    supportingTechnicians,
  };
}
