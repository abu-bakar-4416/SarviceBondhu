import type { SupportedLocale, TranslationKey, TranslationParams } from '../../../i18n';
import { formatDate } from '../../../utils/formatters';
import type { ApplianceCategory } from '../../dashboard';
import type {
  CustomerJobStatus,
  CustomerStatus,
  CustomerWarrantyStatus,
} from '../types/customer.types';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const CUSTOMER_STATUS_KEY_MAP: Record<CustomerStatus, TranslationKey> = {
  Active: 'common.active',
  Archived: 'common.archived',
};

const CUSTOMER_JOB_STATUS_KEY_MAP: Record<CustomerJobStatus, TranslationKey> = {
  Pending: 'statuses.pending',
  Assigned: 'statuses.assigned',
  'In Progress': 'statuses.inProgress',
  'On Hold': 'statuses.onHold',
  Completed: 'statuses.completed',
  Cancelled: 'statuses.cancelled',
};

const WARRANTY_STATUS_KEY_MAP: Record<CustomerWarrantyStatus, TranslationKey> = {
  'In Warranty': 'customers.warranty.inWarranty',
  Expired: 'customers.warranty.expired',
};

const APPLIANCE_CATEGORY_KEY_MAP: Record<ApplianceCategory, TranslationKey> = {
  AC: 'appliances.ac',
  Refrigerator: 'appliances.refrigerator',
  'Water Purifier': 'appliances.waterFilter',
  'Washing Machine': 'appliances.washingMachine',
  IPS: 'appliances.ips',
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

export function getCustomerStatusLabel(
  status: CustomerStatus,
  t: TranslateFn
): string {
  return t(CUSTOMER_STATUS_KEY_MAP[status]);
}

export function getCustomerJobStatusLabel(
  status: CustomerJobStatus,
  t: TranslateFn
): string {
  return t(CUSTOMER_JOB_STATUS_KEY_MAP[status]);
}

export function getWarrantyStatusLabel(
  status: CustomerWarrantyStatus,
  t: TranslateFn
): string {
  return t(WARRANTY_STATUS_KEY_MAP[status]);
}

export function getCustomerApplianceLabel(
  category: ApplianceCategory,
  t: TranslateFn
): string {
  return t(APPLIANCE_CATEGORY_KEY_MAP[category]);
}

export function getLocalizedDhakaArea(area: string, t: TranslateFn): string {
  const key = DHAKA_AREA_KEY_MAP[area];
  return key ? t(key) : area;
}

export function formatCustomerDateLabel(
  raw: string,
  t: TranslateFn,
  locale: SupportedLocale
): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed === 'Not serviced yet') {
    return t('customers.notServicedYet');
  }
  return formatDate(trimmed, { locale });
}
