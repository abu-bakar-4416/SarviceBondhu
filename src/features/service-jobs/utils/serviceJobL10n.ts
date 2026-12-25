import type { SupportedLocale, TranslationKey, TranslationParams } from '../../../i18n';
import { formatDate, formatTime, toBengaliDigits } from '../../../utils/formatters';
import type { ApplianceType } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import type { JobPriority } from '../../dashboard';
import type {
  CancelReasonCode,
  JobAssignmentHistoryEntry,
  OnHoldReasonCode,
  ServiceJobPaymentStatus,
  ServiceJobStatus,
  ServiceTypeOption,
} from '../types/serviceJob.types';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const JOB_STATUS_KEY_MAP: Record<ServiceJobStatus, TranslationKey> = {
  Pending: 'serviceJobsModule.statuses.pending',
  Assigned: 'serviceJobsModule.statuses.assigned',
  'In Progress': 'serviceJobsModule.statuses.inProgress',
  'On Hold': 'serviceJobsModule.statuses.onHold',
  Completed: 'serviceJobsModule.statuses.completed',
  Cancelled: 'serviceJobsModule.statuses.cancelled',
};

const PAYMENT_STATUS_KEY_MAP: Record<ServiceJobPaymentStatus, TranslationKey> = {
  Paid: 'statuses.paid',
  Partial: 'statuses.partial',
  Unpaid: 'statuses.unpaid',
  'No Charge': 'statuses.noCharge',
};

const JOB_PRIORITY_KEY_MAP: Record<JobPriority, TranslationKey> = {
  Normal: 'serviceJobsModule.priorities.normal',
  Urgent: 'serviceJobsModule.priorities.urgent',
};

const SERVICE_TYPE_KEY_MAP: Record<ServiceTypeOption, TranslationKey> = {
  Installation: 'serviceJobsModule.serviceTypes.installation',
  Repair: 'serviceJobsModule.serviceTypes.repair',
  'Regular Servicing': 'serviceJobsModule.serviceTypes.regularServicing',
  'Filter Maintenance': 'serviceJobsModule.serviceTypes.filterMaintenance',
  Checkup: 'serviceJobsModule.serviceTypes.checkup',
  Other: 'serviceJobsModule.serviceTypes.other',
};

const ON_HOLD_REASON_KEY_MAP: Record<OnHoldReasonCode, TranslationKey> = {
  'Waiting for Parts': 'serviceJobsModule.onHoldReasons.waitingForParts',
  'Waiting for Customer Decision':
    'serviceJobsModule.onHoldReasons.waitingForCustomerDecision',
  'Technician Issue': 'serviceJobsModule.onHoldReasons.technicianIssue',
  'Waiting for Additional Work Approval':
    'serviceJobsModule.onHoldReasons.waitingForAdditionalWorkApproval',
  Other: 'serviceJobsModule.onHoldReasons.other',
};

const CANCEL_REASON_KEY_MAP: Record<CancelReasonCode, TranslationKey> = {
  'Customer Cancelled': 'serviceJobsModule.cancelReasons.customerCancelled',
  'Customer Unreachable': 'serviceJobsModule.cancelReasons.customerUnreachable',
  'Job Created by Mistake':
    'serviceJobsModule.cancelReasons.jobCreatedByMistake',
  'Parts Unavailable': 'serviceJobsModule.cancelReasons.partsUnavailable',
  Other: 'serviceJobsModule.cancelReasons.other',
};

const ASSIGNMENT_ACTION_KEY_MAP: Record<
  JobAssignmentHistoryEntry['action'],
  TranslationKey
> = {
  Assigned: 'serviceJobsModule.assignmentActions.assigned',
  'Promoted to Primary': 'serviceJobsModule.assignmentActions.promotedToPrimary',
  'Demoted to Supporting':
    'serviceJobsModule.assignmentActions.demotedToSupporting',
  Unassigned: 'serviceJobsModule.assignmentActions.unassigned',
};

const ASSIGNMENT_ROLE_KEY_MAP: Record<
  JobAssignmentHistoryEntry['role'],
  TranslationKey
> = {
  Primary: 'serviceJobsModule.assignmentRoles.primary',
  Supporting: 'serviceJobsModule.assignmentRoles.supporting',
};

const APPLIANCE_TYPE_SET = new Set<string>([
  'AC',
  'Refrigerator',
  'Washing Machine',
  'Water Purifier',
  'IPS',
  'Other',
]);

export function getServiceJobStatusLabel(
  status: ServiceJobStatus,
  t: TranslateFn
): string {
  return t(JOB_STATUS_KEY_MAP[status]);
}

export function getServiceJobPaymentStatusLabel(
  status: ServiceJobPaymentStatus,
  t: TranslateFn
): string {
  return t(PAYMENT_STATUS_KEY_MAP[status]);
}

export function getJobPriorityLabel(
  priority: JobPriority,
  t: TranslateFn
): string {
  return t(JOB_PRIORITY_KEY_MAP[priority]);
}

export function getServiceTypeLabel(
  serviceType: ServiceTypeOption,
  t: TranslateFn
): string {
  return t(SERVICE_TYPE_KEY_MAP[serviceType]);
}

export function getReasonCodeLabel(reasonCode: string, t: TranslateFn): string {
  if (reasonCode in ON_HOLD_REASON_KEY_MAP) {
    return t(ON_HOLD_REASON_KEY_MAP[reasonCode as OnHoldReasonCode]);
  }
  if (reasonCode in CANCEL_REASON_KEY_MAP) {
    return t(CANCEL_REASON_KEY_MAP[reasonCode as CancelReasonCode]);
  }
  return reasonCode;
}

export function getAssignmentActionLabel(
  action: JobAssignmentHistoryEntry['action'],
  t: TranslateFn
): string {
  return t(ASSIGNMENT_ACTION_KEY_MAP[action]);
}

export function getAssignmentRoleLabel(
  role: JobAssignmentHistoryEntry['role'],
  t: TranslateFn
): string {
  return t(ASSIGNMENT_ROLE_KEY_MAP[role]);
}

export function getJobActorLabel(nameOrRole: string, t: TranslateFn): string {
  switch (nameOrRole) {
    case 'Shop Owner':
      return t('topbar.roleOwnerLabel');
    case 'Owner':
      return t('roles.owner');
    case 'Primary Technician':
      return t('roles.primaryTechnician');
    case 'Supporting Technician':
      return t('roles.supportingTechnician');
    default:
      return nameOrRole;
  }
}

export function formatLocalizedSpecialty(
  specialty: string,
  t: TranslateFn
): string {
  if (APPLIANCE_TYPE_SET.has(specialty)) {
    return getApplianceTypeLabel(specialty as ApplianceType, t);
  }
  return specialty;
}

function formatDhakaClock(
  hours24: number,
  minutes: number,
  locale: SupportedLocale
): string {
  const refDate = new Date(Date.UTC(2026, 11, 22, hours24 - 6, minutes, 0));
  return formatTime(refDate, { locale });
}

export function formatScheduledTimeLocalized(
  time24OrLabel: string,
  t: TranslateFn,
  locale: SupportedLocale
): string {
  const trimmed = time24OrLabel.trim();
  if (!trimmed) {
    return t('serviceJobsModule.list.flexibleTime');
  }

  const match24 = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const hours24 = Number(match24[1]);
    const minutes = Number(match24[2]);
    if (!Number.isNaN(hours24) && !Number.isNaN(minutes)) {
      return formatDhakaClock(hours24, minutes, locale);
    }
  }

  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    const hour12 = Number(match12[1]);
    const minutes = Number(match12[2]);
    const isPm = match12[3].toUpperCase() === 'PM';
    const hours24 = isPm
      ? hour12 === 12
        ? 12
        : hour12 + 12
      : hour12 === 12
        ? 0
        : hour12;
    return formatDhakaClock(hours24, minutes, locale);
  }

  return locale === 'bn' ? toBengaliDigits(trimmed) : trimmed;
}

const MONTH_INDEX_MAP: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

export function localizeJobTimestampLabel(
  raw: string,
  t: TranslateFn,
  locale: SupportedLocale
): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // ISO-8601 timestamp from Supabase (e.g. 2026-12-24T04:15:00+00:00)
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${formatDate(parsed, { locale })}, ${formatTime(parsed, { locale })}`;
    }
  }

  // Format: YYYY-MM-DD HH:MM AM/PM
  const isoTimeMatch =
    /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2}\s*(?:AM|PM))$/i.exec(trimmed);
  if (isoTimeMatch) {
    return `${formatDate(isoTimeMatch[1], { locale })}, ${formatScheduledTimeLocalized(
      isoTimeMatch[2],
      t,
      locale
    )}`;
  }

  // Format: DD Mon YYYY, HH:MM AM/PM or DD Mon YYYY, Just now
  const humanMatch =
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4}),\s*(.+)$/.exec(trimmed);
  if (humanMatch) {
    const day = Number(humanMatch[1]);
    const monthIndex = MONTH_INDEX_MAP[humanMatch[2]];
    const year = Number(humanMatch[3]);
    const tail = humanMatch[4].trim();

    if (monthIndex !== undefined) {
      const dateStr = formatDate(new Date(Date.UTC(year, monthIndex, day, 6, 0, 0)), {
        locale,
      });
      const tailLabel =
        tail.toLowerCase() === 'just now'
          ? t('serviceJobsModule.justNow')
          : formatScheduledTimeLocalized(tail, t, locale);
      return `${dateStr}, ${tailLabel}`;
    }
  }

  return locale === 'bn' ? toBengaliDigits(trimmed) : trimmed;
}

export function localizeJobDemoNotice(
  notice: string | null,
  t: TranslateFn
): string | null {
  if (!notice) return null;

  const createdMatch =
    /^Demo service job (#[A-Z]+-\d+) \(([^)]+)\) created in local in-memory state\.$/i.exec(
      notice.trim()
    );
  if (createdMatch) {
    const rawStatus = createdMatch[2] as ServiceJobStatus;
    const statusLabel =
      rawStatus in JOB_STATUS_KEY_MAP
        ? getServiceJobStatusLabel(rawStatus, t)
        : rawStatus;
    return t('serviceJobsModule.notices.created', {
      jobNumber: createdMatch[1],
      status: statusLabel,
    });
  }

  const statusMatch =
    /^(#[A-Z]+-\d+) status updated to "([^"]+)" in local demo state\.$/i.exec(
      notice.trim()
    );
  if (statusMatch) {
    const rawStatus = statusMatch[2] as ServiceJobStatus;
    const statusLabel =
      rawStatus in JOB_STATUS_KEY_MAP
        ? getServiceJobStatusLabel(rawStatus, t)
        : rawStatus;
    return t('serviceJobsModule.notices.statusUpdated', {
      jobNumber: statusMatch[1],
      status: statusLabel,
    });
  }

  const assignMatch =
    /^Technician assignment updated for (#[A-Z]+-\d+) in local demo state\.$/i.exec(
      notice.trim()
    );
  if (assignMatch) {
    return t('serviceJobsModule.notices.assignmentUpdated', {
      jobNumber: assignMatch[1],
    });
  }

  return notice;
}
