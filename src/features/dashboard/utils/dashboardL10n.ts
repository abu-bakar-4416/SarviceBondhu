import type { SupportedLocale, TranslationKey, TranslationParams } from '../../../i18n';
import { formatDate, formatNumber, formatTime, toBengaliDigits } from '../../../utils/formatters';
import { MOCK_DASHBOARD_DATA } from '../data/mockDashboardData';
import type {
  ApplianceCategory,
  DashboardBusinessInfo,
  DashboardPaymentStatus,
  JobStatus,
  TechnicianAvailability,
} from '../types/dashboard.types';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const JOB_STATUS_KEY_MAP: Record<JobStatus, TranslationKey> = {
  Pending: 'statuses.pending',
  Assigned: 'statuses.assigned',
  'In Progress': 'statuses.inProgress',
  'On Hold': 'statuses.onHold',
  Completed: 'statuses.completed',
  Cancelled: 'statuses.cancelled',
};

const PAYMENT_STATUS_KEY_MAP: Record<DashboardPaymentStatus, TranslationKey> = {
  Paid: 'statuses.paid',
  Partial: 'statuses.partial',
  Unpaid: 'statuses.unpaid',
  Unbilled: 'statuses.unbilled',
  'Advance Collected': 'statuses.advanceCollected',
  'No Charge': 'statuses.noCharge',
};

const APPLIANCE_CATEGORY_KEY_MAP: Record<ApplianceCategory, TranslationKey> = {
  AC: 'appliances.ac',
  Refrigerator: 'appliances.refrigerator',
  'Water Purifier': 'appliances.waterFilter',
  'Washing Machine': 'appliances.washingMachine',
  IPS: 'appliances.ips',
};

const AVAILABILITY_KEY_MAP: Record<TechnicianAvailability, TranslationKey> = {
  'In Field': 'dashboard.technicians.availability.inField',
  Available: 'dashboard.technicians.availability.available',
  'On Leave': 'dashboard.technicians.availability.onLeave',
};

export function getJobStatusLabel(status: JobStatus, t: TranslateFn): string {
  return t(JOB_STATUS_KEY_MAP[status]);
}

export function getPaymentStatusLabel(
  status: DashboardPaymentStatus,
  t: TranslateFn
): string {
  return t(PAYMENT_STATUS_KEY_MAP[status]);
}

export function getApplianceCategoryLabel(
  category: ApplianceCategory,
  t: TranslateFn
): string {
  return t(APPLIANCE_CATEGORY_KEY_MAP[category]);
}

export function getTechnicianAvailabilityLabel(
  availability: TechnicianAvailability,
  t: TranslateFn
): string {
  return t(AVAILABILITY_KEY_MAP[availability]);
}

function localizeClockText(clockText: string, locale: SupportedLocale): string {
  if (locale === 'en') {
    return clockText;
  }

  const parsed = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(clockText.trim());
  if (!parsed) {
    return toBengaliDigits(clockText);
  }

  const hour12 = Number(parsed[1]);
  const minute = Number(parsed[2]);
  const isPm = parsed[3].toUpperCase() === 'PM';
  const hour24 = isPm ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 === 12 ? 0 : hour12;

  // Use a fixed Dhaka local clock timestamp so Intl formats time consistently in bn-BD
  const refDate = new Date(Date.UTC(2026, 11, 22, hour24 - 6, minute, 0));
  return formatTime(refDate, { locale });
}

export function localizeScheduleOrDueLabel(
  raw: string,
  t: TranslateFn,
  locale: SupportedLocale
): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // ISO date string (YYYY-MM-DD) or ISO datetime
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return formatDate(trimmed, { locale });
  }

  if (trimmed.startsWith('Today,')) {
    const rest = trimmed.slice('Today,'.length).trim();
    return `${t('dashboard.recentJobs.todayPrefix')}, ${localizeClockText(rest, locale)}`;
  }

  if (trimmed.startsWith('Yesterday,')) {
    const rest = trimmed.slice('Yesterday,'.length).trim();
    return `${t('dashboard.recentJobs.yesterdayPrefix')}, ${localizeClockText(rest, locale)}`;
  }

  const dayMatch = /^(\d+)\s+day\s+ago$/i.exec(trimmed);
  if (dayMatch) {
    return t('dashboard.outstandingPayments.dayAgo', {
      count: formatNumber(Number(dayMatch[1]), { locale }),
    });
  }

  const daysMatch = /^(\d+)\s+days\s+ago$/i.exec(trimmed);
  if (daysMatch) {
    return t('dashboard.outstandingPayments.daysAgo', {
      count: formatNumber(Number(daysMatch[1]), { locale }),
    });
  }

  const weekMatch = /^(\d+)\s+week\s+ago$/i.exec(trimmed);
  if (weekMatch) {
    return t('dashboard.outstandingPayments.weekAgo', {
      count: formatNumber(Number(weekMatch[1]), { locale }),
    });
  }

  if (trimmed === MOCK_DASHBOARD_DATA.business.dateLabel) {
    return formatDate('2026-12-22', { locale, monthFormat: 'long' });
  }

  return trimmed;
}

export function localizeDashboardBusiness(
  business: DashboardBusinessInfo,
  t: TranslateFn,
  locale: SupportedLocale
): DashboardBusinessInfo {
  const isDefaultSummary =
    business.summaryNote === MOCK_DASHBOARD_DATA.business.summaryNote ||
    business.summaryNote.includes('AC, Refrigerator, Water Purifier');
  const isDefaultCity =
    business.cityLabel === MOCK_DASHBOARD_DATA.business.cityLabel;

  return {
    ...business,
    cityLabel: isDefaultCity ? t('dashboard.defaultCityLabel') : business.cityLabel,
    summaryNote: isDefaultSummary
      ? t('dashboard.defaultSummaryNote')
      : business.summaryNote,
    dateLabel: localizeScheduleOrDueLabel(business.dateLabel, t, locale),
  };
}
