import type { CustomerRecord } from '../../customers';
import type {
  ApplianceAttentionStatus,
  ApplianceRecord,
  ApplianceType,
  ApplianceWarrantyStatus,
} from '../types/appliance.types';

/**
 * Deterministic demo reference date aligned with the project's December 2026 mock dataset.
 */
export const DEMO_REFERENCE_DATE = '2026-12-24';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const APPLIANCE_TYPE_OPTIONS: { value: ApplianceType; label: string }[] = [
  { value: 'AC', label: 'Air Conditioner (AC)' },
  { value: 'Refrigerator', label: 'Refrigerator' },
  { value: 'Water Purifier', label: 'Water Purifier (RO)' },
  { value: 'Washing Machine', label: 'Washing Machine' },
  { value: 'IPS', label: 'IPS / Inverter' },
  { value: 'Other', label: 'Other Home Appliance' },
];

export function formatApplianceDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;

  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = match[3];
  const monthLabel = MONTHS_SHORT[monthIndex];

  if (!monthLabel) return isoDate;
  return `${day} ${monthLabel} ${year}`;
}

export function getApplianceWarrantyStatus(
  appliance: Pick<ApplianceRecord, 'warrantyExpiryDate'>
): ApplianceWarrantyStatus {
  if (!appliance.warrantyExpiryDate) {
    return 'Out of Warranty';
  }
  return appliance.warrantyExpiryDate >= DEMO_REFERENCE_DATE
    ? 'Under Warranty'
    : 'Out of Warranty';
}

export function isWarrantyExpiringSoon(
  appliance: Pick<ApplianceRecord, 'warrantyExpiryDate'>,
  withinDays = 45
): boolean {
  if (!appliance.warrantyExpiryDate) return false;
  if (appliance.warrantyExpiryDate < DEMO_REFERENCE_DATE) return false;

  const refMs = Date.parse(`${DEMO_REFERENCE_DATE}T00:00:00Z`);
  const expMs = Date.parse(`${appliance.warrantyExpiryDate}T00:00:00Z`);
  if (Number.isNaN(refMs) || Number.isNaN(expMs)) return false;

  const diffDays = (expMs - refMs) / (1000 * 60 * 60 * 24);
  return diffDays <= withinDays;
}

export function getActiveServiceJob(appliance: ApplianceRecord) {
  return (
    appliance.serviceHistory.find(
      (job) => job.status !== 'Completed' && job.status !== 'Cancelled'
    ) ?? null
  );
}

export function getApplianceAttentionReason(
  appliance: ApplianceRecord
): string | null {
  const activeJob = getActiveServiceJob(appliance);
  if (activeJob) {
    return `Active job ${activeJob.jobNumber} (${activeJob.status})`;
  }
  if (isWarrantyExpiringSoon(appliance)) {
    return `Warranty expires ${formatApplianceDate(appliance.warrantyExpiryDate)}`;
  }
  return null;
}

export function getApplianceAttentionStatus(
  appliance: ApplianceRecord
): ApplianceAttentionStatus {
  return getApplianceAttentionReason(appliance) ? 'Needs Attention' : 'Normal';
}

export function resolveCustomerForAppliance(
  appliance: ApplianceRecord,
  customerMap: Map<string, CustomerRecord>
): CustomerRecord | null {
  return customerMap.get(appliance.customerId) ?? null;
}
