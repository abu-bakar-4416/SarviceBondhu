import type { SupportedLocale, TranslationKey, TranslationParams } from '../../../i18n';
import { formatDate } from '../../../utils/formatters';
import type { CustomerJobStatus, CustomerStatus } from '../../customers';
import type {
  ApplianceAttentionStatus,
  ApplianceRecord,
  ApplianceType,
  ApplianceWarrantyStatus,
} from '../types/appliance.types';
import { getActiveServiceJob, isWarrantyExpiringSoon } from './applianceHelpers';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const APPLIANCE_TYPE_KEY_MAP: Record<ApplianceType, TranslationKey> = {
  AC: 'appliancesModule.types.ac',
  Refrigerator: 'appliancesModule.types.refrigerator',
  'Washing Machine': 'appliancesModule.types.washingMachine',
  'Water Purifier': 'appliancesModule.types.waterPurifier',
  IPS: 'appliancesModule.types.ips',
  Other: 'appliancesModule.types.other',
};

const WARRANTY_STATUS_KEY_MAP: Record<ApplianceWarrantyStatus, TranslationKey> = {
  'Under Warranty': 'appliancesModule.warranty.underWarranty',
  'Out of Warranty': 'appliancesModule.warranty.outOfWarranty',
};

const ATTENTION_STATUS_KEY_MAP: Record<ApplianceAttentionStatus, TranslationKey> = {
  'Needs Attention': 'appliancesModule.condition.needsAttention',
  Normal: 'appliancesModule.condition.normal',
};

const JOB_STATUS_KEY_MAP: Record<CustomerJobStatus, TranslationKey> = {
  Pending: 'statuses.pending',
  Assigned: 'statuses.assigned',
  'In Progress': 'statuses.inProgress',
  'On Hold': 'statuses.onHold',
  Completed: 'statuses.completed',
  Cancelled: 'statuses.cancelled',
};

const CUSTOMER_STATUS_KEY_MAP: Record<CustomerStatus, TranslationKey> = {
  Active: 'common.active',
  Archived: 'common.archived',
};

const DHAKA_AREA_KEY_MAP: Record<string, TranslationKey> = {
  Dhanmondi: 'customers.areas.dhanmondi',
  Mirpur: 'customers.areas.mirpur',
  Uttara: 'customers.areas.uttara',
  Banani: 'customers.areas.banani',
  Gulshan: 'customers.areas.gulshan',
  'Bashundhara R/A': 'customers.areas.bashundhara',
  Mohammadpur: 'customers.areas.mohammadpur',
  Badda: 'customers.areas.badda',
};

const SERVICE_TYPE_KEY_MAP: Record<string, TranslationKey> = {
  Repair: 'appliancesModule.serviceTypes.repair',
  Installation: 'appliancesModule.serviceTypes.installation',
  'Regular Servicing': 'appliancesModule.serviceTypes.regularServicing',
  'Filter Maintenance': 'appliancesModule.serviceTypes.filterMaintenance',
  Checkup: 'appliancesModule.serviceTypes.checkup',
  'Master Service': 'appliancesModule.serviceTypes.masterService',
  'Warranty Inspection': 'appliancesModule.serviceTypes.warrantyInspection',
  Maintenance: 'appliancesModule.serviceTypes.maintenance',
  'Gas Refill': 'appliancesModule.serviceTypes.gasRefill',
  'Filter Replacement': 'appliancesModule.serviceTypes.filterReplacement',
};

export function getApplianceTypeLabel(
  type: ApplianceType,
  t: TranslateFn
): string {
  return t(APPLIANCE_TYPE_KEY_MAP[type]);
}

export function getApplianceWarrantyLabel(
  status: ApplianceWarrantyStatus,
  t: TranslateFn
): string {
  return t(WARRANTY_STATUS_KEY_MAP[status]);
}

export function getApplianceAttentionLabel(
  status: ApplianceAttentionStatus,
  t: TranslateFn
): string {
  return t(ATTENTION_STATUS_KEY_MAP[status]);
}

export function getApplianceJobStatusLabel(
  status: CustomerJobStatus,
  t: TranslateFn
): string {
  return t(JOB_STATUS_KEY_MAP[status]);
}

export function getApplianceCustomerStatusLabel(
  status: CustomerStatus,
  t: TranslateFn
): string {
  return t(CUSTOMER_STATUS_KEY_MAP[status]);
}

export function getApplianceAreaLabel(area: string, t: TranslateFn): string {
  const key = DHAKA_AREA_KEY_MAP[area];
  return key ? t(key) : area;
}

export function getApplianceServiceTypeLabel(
  serviceType: string,
  t: TranslateFn
): string {
  const key = SERVICE_TYPE_KEY_MAP[serviceType.trim()];
  return key ? t(key) : serviceType;
}

export function formatApplianceLocaleDate(
  dateStr: string | undefined,
  t: TranslateFn,
  locale: SupportedLocale
): string {
  if (!dateStr) {
    return t('appliancesModule.drawer.notProvided');
  }
  const trimmed = dateStr.trim();
  if (!trimmed) {
    return t('appliancesModule.drawer.notProvided');
  }
  return formatDate(trimmed, { locale });
}

export function getLocalizedAttentionReason(
  appliance: ApplianceRecord,
  t: TranslateFn,
  locale: SupportedLocale
): string | null {
  const activeJob = getActiveServiceJob(appliance);
  if (activeJob) {
    return t('appliancesModule.attentionReasons.activeJob', {
      jobNumber: activeJob.jobNumber,
      status: getApplianceJobStatusLabel(activeJob.status, t),
    });
  }

  if (isWarrantyExpiringSoon(appliance) && appliance.warrantyExpiryDate) {
    return t('appliancesModule.attentionReasons.warrantyExpires', {
      date: formatDate(appliance.warrantyExpiryDate, { locale }),
    });
  }

  return null;
}
