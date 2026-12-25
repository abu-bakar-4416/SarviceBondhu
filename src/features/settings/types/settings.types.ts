import type { BadgeVariant } from '../../../components/ui';
import type { ApplianceCategory, TechnicianAvailability } from '../../dashboard';

export type SettingsTabId =
  | 'business'
  | 'users'
  | 'roles'
  | 'support-preferences';

export type ShopUserRole = 'Owner' | 'Manager' | 'Technician';

export type DocumentedRoleId =
  | 'shop_owner'
  | 'manager'
  | 'primary_technician'
  | 'supporting_technician'
  | 'super_admin';

export type ShopUserStatus = 'Active' | 'Suspended';

export interface BusinessProfileData {
  shopName: string;
  cityLabel: string;
  phone: string;
  email: string;
  area: string;
  address: string;
  summaryNote: string;
  subscriptionPlan: string;
  shopStatus: 'Active' | 'Deactivated';
}

/**
 * Unified view model for Shop Staff (Owner, Manager, Technician).
 * Technician records stay single-source-of-truth in shared `technicians` state.
 */
export interface ShopStaffMember {
  id: string;
  userCode: string;
  name: string;
  phone: string;
  role: ShopUserRole;
  status: ShopUserStatus;
  area: string;
  specializations?: ApplianceCategory[];
  availability?: TechnicianAvailability;
  canCollectPayment?: boolean;
  joinedLabel: string;
  notes?: string;
}

export interface StaffFormValues {
  name: string;
  phone: string;
  role: Exclude<ShopUserRole, 'Owner'>;
  area: string;
  specializations: ApplianceCategory[];
  canCollectPayment: boolean;
  notes: string;
}

export type PermissionAccessLevel =
  | 'Full'
  | 'Read'
  | 'Create'
  | 'Update'
  | 'Request'
  | 'Approve'
  | 'Limited'
  | 'None';

export interface RoleDefinition {
  id: DocumentedRoleId;
  name: string;
  scope: 'Shop Level' | 'Job Level' | 'Platform Level';
  badgeVariant: BadgeVariant;
  summary: string;
  restrictions: string[];
}

export interface PermissionMatrixRow {
  id: string;
  module: string;
  capability: string;
  actionCategory: 'Read' | 'Create' | 'Update' | 'Delete / Archive' | 'Approve';
  accessByRole: Record<
    DocumentedRoleId,
    {
      allowed: boolean;
      label: string;
      level: PermissionAccessLevel;
    }
  >;
}

export type SupportAccessStatus =
  | 'Requested'
  | 'Active'
  | 'Revoked'
  | 'Rejected';

export interface SupportAccessRequest {
  id: string;
  requestCode: string;
  requestedBy: string;
  reason: string;
  requestedAt: string;
  maxDurationMinutes: number;
  status: SupportAccessStatus;
  approvedAt?: string;
  expiresLabel?: string;
}

export const USER_ROLE_BADGE_VARIANT: Record<ShopUserRole, BadgeVariant> = {
  Owner: 'primary',
  Manager: 'info',
  Technician: 'neutral',
};

export const USER_STATUS_BADGE_VARIANT: Record<ShopUserStatus, BadgeVariant> = {
  Active: 'success',
  Suspended: 'danger',
};
