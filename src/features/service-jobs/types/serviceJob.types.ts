import type { BadgeVariant } from '../../../components/ui';
import type { JobPriority, PaymentStatus } from '../../dashboard';

export type ServiceJobStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';

export type ServiceJobPaymentStatus = PaymentStatus | 'No Charge';

export type ServiceTypeOption =
  | 'Installation'
  | 'Repair'
  | 'Regular Servicing'
  | 'Filter Maintenance'
  | 'Checkup'
  | 'Other';

export type OnHoldReasonCode =
  | 'Waiting for Parts'
  | 'Waiting for Customer Decision'
  | 'Technician Issue'
  | 'Waiting for Additional Work Approval'
  | 'Other';

export type CancelReasonCode =
  | 'Customer Cancelled'
  | 'Customer Unreachable'
  | 'Job Created by Mistake'
  | 'Parts Unavailable'
  | 'Other';

export interface JobStatusHistoryEntry {
  id: string;
  fromStatus: ServiceJobStatus | null;
  toStatus: ServiceJobStatus;
  changedBy: string;
  changedAt: string;
  reasonCode?: string;
  note?: string;
  isWorkflowException?: boolean;
}

export interface JobAssignmentHistoryEntry {
  id: string;
  technicianId: string;
  technicianName: string;
  role: 'Primary' | 'Supporting';
  action: 'Assigned' | 'Promoted to Primary' | 'Demoted to Supporting' | 'Unassigned';
  changedBy: string;
  changedAt: string;
}

export interface JobWorkNote {
  id: string;
  authorName: string;
  authorRole: string;
  note: string;
  createdAt: string;
}

export interface ServiceJobRecord {
  id: string;
  jobNumber: string;
  customerId: string;
  applianceId: string;
  serviceType: ServiceTypeOption;
  issueSummary: string;
  priority: JobPriority;
  scheduledDate: string;
  scheduledTime: string;
  status: ServiceJobStatus;
  previousStatus?: Exclude<ServiceJobStatus, 'On Hold' | 'Completed' | 'Cancelled'>;
  statusReasonCode?: OnHoldReasonCode | CancelReasonCode;
  statusReasonNote?: string;
  primaryTechnicianId: string | null;
  supportingTechnicianIds: string[];
  billAmount: number;
  paidAmount: number;
  paymentStatus: ServiceJobPaymentStatus;
  notes?: string;
  followUpOfJobId?: string;
  followUpOfJobNumber?: string;
  statusHistory: JobStatusHistoryEntry[];
  assignmentHistory: JobAssignmentHistoryEntry[];
  workNotes: JobWorkNote[];
  createdAt: string;
}

export interface CreateServiceJobFormValues {
  customerId: string;
  applianceId: string;
  serviceType: ServiceTypeOption;
  issueSummary: string;
  priority: JobPriority;
  scheduledDate: string;
  scheduledTime: string;
  primaryTechnicianId: string;
  supportingTechnicianIds: string[];
  estimatedCharge: string;
  notes: string;
  followUpOfJobId?: string;
  followUpOfJobNumber?: string;
}

export const JOB_STATUS_BADGE_VARIANT: Record<ServiceJobStatus, BadgeVariant> = {
  Pending: 'warning',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'warning',
  Completed: 'success',
  Cancelled: 'danger',
};

export const PAYMENT_STATUS_BADGE_VARIANT: Record<
  ServiceJobPaymentStatus,
  BadgeVariant
> = {
  Paid: 'success',
  Partial: 'warning',
  Unpaid: 'danger',
  'No Charge': 'neutral',
};
