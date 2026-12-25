import type { BadgeVariant } from '../../../components/ui';
import type { DbMemberStatus } from '../../../types/database.types';
import type {
  ApplianceCategory,
  TechnicianAvailability,
  TechnicianOverviewItem,
} from '../../dashboard';

export type TechnicianAccountStatus = 'Active' | 'Suspended';

export interface TechnicianRecord extends TechnicianOverviewItem {
  technicianCode: string;
  accountStatus: TechnicianAccountStatus;
  canCollectPayment: boolean;
  notes?: string;
  joinedAt?: string;
  statusReason?: string;
  dbStatus?: DbMemberStatus;
}

export interface TechnicianFormValues {
  name: string;
  phone: string;
  specializations: ApplianceCategory[];
  availability: TechnicianAvailability;
  currentArea: string;
  canCollectPayment: boolean;
  notes: string;
}

export const TECHNICIAN_AVAILABILITY_BADGE: Record<
  TechnicianAvailability,
  BadgeVariant
> = {
  Available: 'success',
  'In Field': 'info',
  'On Leave': 'warning',
};

export const TECHNICIAN_ACCOUNT_BADGE: Record<
  TechnicianAccountStatus,
  BadgeVariant
> = {
  Active: 'success',
  Suspended: 'danger',
};
