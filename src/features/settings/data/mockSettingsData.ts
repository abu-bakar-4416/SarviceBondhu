import { MOCK_DASHBOARD_DATA } from '../../dashboard/data/mockDashboardData';
import type {
  BusinessProfileData,
  PermissionMatrixRow,
  RoleDefinition,
  ShopStaffMember,
  SupportAccessRequest,
} from '../types/settings.types';

export const INITIAL_BUSINESS_PROFILE: BusinessProfileData = {
  shopName: MOCK_DASHBOARD_DATA.business.shopName,
  cityLabel: MOCK_DASHBOARD_DATA.business.cityLabel,
  phone: '01711-000100',
  email: 'support@dhakacooling.bd',
  area: 'Dhanmondi',
  address: 'Shop 14, Ground Floor, Satmasjid Road, Dhanmondi, Dhaka-1209',
  summaryNote: MOCK_DASHBOARD_DATA.business.summaryNote,
  subscriptionPlan: 'Growth Plan (Multi-Tech)',
  shopStatus: 'Active',
};

/**
 * Owner and Manager staff records. Technicians (`tech-1` .. `tech-4`) are
 * merged dynamically from shared `technicians` state to avoid duplicate records.
 */
export const MOCK_MANAGEMENT_USERS: ShopStaffMember[] = [
  {
    id: 'user-owner-1',
    userCode: 'USR-001',
    name: 'Mahbubur Rahman',
    phone: '01711-000100',
    role: 'Owner',
    status: 'Active',
    area: 'Dhanmondi',
    joinedLabel: 'Shop Founder',
    notes: 'Primary Shop Owner with full operational, staff, and approval control.',
  },
  {
    id: 'user-mgr-1',
    userCode: 'USR-002',
    name: 'Faisal Mahmud',
    phone: '01812-000200',
    role: 'Manager',
    status: 'Active',
    area: 'Dhanmondi & Mirpur Desk',
    joinedLabel: '14 Feb 2026',
    notes: 'Front-desk coordinator for scheduling, billing, and correction requests.',
  },
];

export const MOCK_SUPPORT_ACCESS_REQUEST: SupportAccessRequest = {
  id: 'sup-req-1',
  requestCode: 'SUP-2026-04',
  requestedBy: 'ServiceBondhu Platform Support',
  reason: 'Verify GST/discount formatting and invoice balance rounding on #JOB-1039.',
  requestedAt: '24 Dec 2026, 02:15 PM',
  maxDurationMinutes: 60,
  status: 'Requested',
};

export const DOCUMENTED_ROLES: RoleDefinition[] = [
  {
    id: 'shop_owner',
    name: 'Shop Owner',
    scope: 'Shop Level',
    badgeVariant: 'primary',
    summary:
      'Full control over the shop workspace, staff lifecycle, per-technician payment permissions, financial approvals, payment void/reverse, and support access approval.',
    restrictions: [
      'Cannot permanently delete Customers, Payments, Refunds, or Audit Logs (Archive / Void only).',
      'Cannot access or modify other tenant shops unless explicitly a member there.',
    ],
  },
  {
    id: 'manager',
    name: 'Manager',
    scope: 'Shop Level',
    badgeVariant: 'info',
    summary:
      'Manages daily operations: Customers (Archive/Reactivate), Appliances, Service Jobs, Technician assignments, Simple/Detailed Bills, Payment recording (5 methods), and Financial Dashboard.',
    restrictions: [
      'Cannot create, suspend, or reactivate Staff accounts.',
      'Cannot toggle Technician Payment Collection Permission.',
      'Cannot directly Void/Reverse payments, approve Bill Corrections, or approve Refunds (must send Request to Owner).',
    ],
  },
  {
    id: 'primary_technician',
    name: 'Primary Technician',
    scope: 'Job Level',
    badgeVariant: 'success',
    summary:
      'Lead technician on an assigned Service Job. Views assigned Customer/Appliance details, updates job status (Assigned → In Progress → Completed or On Hold), adds work notes, and records Cash/bKash/Nagad payments if permitted by Owner.',
    restrictions: [
      'Cannot cancel a Service Job (Owner/Manager only).',
      'Cannot view Financial Dashboard, other technicians’ financial data, or create/edit Bills.',
      'Cannot record Rocket or Bank Transfer payments, or collect without Owner permission.',
    ],
  },
  {
    id: 'supporting_technician',
    name: 'Supporting Technician',
    scope: 'Job Level',
    badgeVariant: 'neutral',
    summary:
      'Assisting technician on a multi-technician job. Views assigned job, Customer, and Appliance details, adds work notes/updates, and records Cash/bKash/Nagad payments only if permitted by Owner.',
    restrictions: [
      'Cannot change Service Job status (read-only status, work notes only).',
      'Cannot replace Primary Technician or view Financial Dashboard / Bills.',
    ],
  },
  {
    id: 'super_admin',
    name: 'Platform Super Admin',
    scope: 'Platform Level',
    badgeVariant: 'warning',
    summary:
      'Manages platform-level Shop onboarding, Active/Deactivated shop status, and Subscriptions. Can inspect internal shop data ONLY during an Owner-approved 1-hour Read-only Support Access session.',
    restrictions: [
      'Zero default access to Customer, Job, Bill, Payment, or Financial data without explicit Owner approval.',
      'Support Access is strictly Read-only and auto-expires after 60 minutes.',
    ],
  },
];

export const DOCUMENTED_PERMISSIONS_MATRIX: PermissionMatrixRow[] = [
  {
    id: 'perm-staff-manage',
    module: 'Staff & Users',
    capability: 'Create, Suspend/Deactivate & Reactivate Staff',
    actionCategory: 'Create',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Full', level: 'Full' },
      manager: { allowed: false, label: 'No', level: 'None' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-tech-pay-toggle',
    module: 'Technicians',
    capability: 'Toggle Per-Technician Payment Permission',
    actionCategory: 'Update',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Full', level: 'Full' },
      manager: { allowed: false, label: 'No', level: 'None' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-customers-cu',
    module: 'Customers',
    capability: 'View, Create, Edit, Archive & Reactivate Customers',
    actionCategory: 'Update',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Full (No Hard Delete)', level: 'Full' },
      manager: { allowed: true, label: 'Full (No Hard Delete)', level: 'Full' },
      primary_technician: { allowed: true, label: 'Read (Own Jobs)', level: 'Read' },
      supporting_technician: { allowed: true, label: 'Read (Own Jobs)', level: 'Read' },
      super_admin: { allowed: false, label: 'Support Only (Read)', level: 'Limited' },
    },
  },
  {
    id: 'perm-customers-delete',
    module: 'Customers',
    capability: 'Permanently Delete Customer',
    actionCategory: 'Delete / Archive',
    accessByRole: {
      shop_owner: { allowed: false, label: 'Prohibited (Archive Only)', level: 'None' },
      manager: { allowed: false, label: 'Prohibited (Archive Only)', level: 'None' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-appliances',
    module: 'Appliances',
    capability: 'Register, Edit & View Appliances',
    actionCategory: 'Create',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Create / Edit / Read', level: 'Full' },
      manager: { allowed: true, label: 'Create / Edit / Read', level: 'Full' },
      primary_technician: { allowed: true, label: 'Read (Own Jobs)', level: 'Read' },
      supporting_technician: { allowed: true, label: 'Read (Own Jobs)', level: 'Read' },
      super_admin: { allowed: false, label: 'Support Only (Read)', level: 'Limited' },
    },
  },
  {
    id: 'perm-jobs-create',
    module: 'Service Jobs',
    capability: 'Create Jobs & Assign / Replace Primary Technician',
    actionCategory: 'Create',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Full', level: 'Full' },
      manager: { allowed: true, label: 'Full', level: 'Full' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-jobs-status',
    module: 'Service Jobs',
    capability: 'Update Job Status (Cancel reserved for Owner/Manager)',
    actionCategory: 'Update',
    accessByRole: {
      shop_owner: { allowed: true, label: 'All Transitions + Cancel', level: 'Full' },
      manager: { allowed: true, label: 'All Transitions + Cancel', level: 'Full' },
      primary_technician: { allowed: true, label: 'Own Jobs (No Cancel)', level: 'Limited' },
      supporting_technician: { allowed: false, label: 'Notes Only', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-jobs-notes',
    module: 'Service Jobs',
    capability: 'Add Work Notes & Updates',
    actionCategory: 'Create',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Yes', level: 'Create' },
      manager: { allowed: true, label: 'Yes', level: 'Create' },
      primary_technician: { allowed: true, label: 'Own Jobs', level: 'Create' },
      supporting_technician: { allowed: true, label: 'Own Jobs', level: 'Create' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-billing-edit',
    module: 'Billing',
    capability: 'Create & Edit Simple/Detailed Bills (Before Payment)',
    actionCategory: 'Update',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Full', level: 'Full' },
      manager: { allowed: true, label: 'Before Payment Only', level: 'Limited' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-bill-correction',
    module: 'Billing & Approvals',
    capability: 'Approve / Reject Bill Corrections (After Payment)',
    actionCategory: 'Approve',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Approve / Direct Edit', level: 'Approve' },
      manager: { allowed: true, label: 'Request Only', level: 'Request' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-payment-record',
    module: 'Payments',
    capability: 'Record Payments (Role-Filtered Methods)',
    actionCategory: 'Create',
    accessByRole: {
      shop_owner: { allowed: true, label: 'All 5 Methods', level: 'Full' },
      manager: { allowed: true, label: 'All 5 Methods', level: 'Full' },
      primary_technician: { allowed: true, label: 'If Permitted (Cash/bKash/Nagad)', level: 'Limited' },
      supporting_technician: { allowed: true, label: 'If Permitted (Cash/bKash/Nagad)', level: 'Limited' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-payment-void',
    module: 'Payments & Refunds',
    capability: 'Void/Reverse Payment & Approve Refunds (No Hard Delete)',
    actionCategory: 'Approve',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Approve & Void (No Delete)', level: 'Approve' },
      manager: { allowed: true, label: 'Request Only', level: 'Request' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'No', level: 'None' },
    },
  },
  {
    id: 'perm-financial-dashboard',
    module: 'Dashboard & Reports',
    capability: 'View Financial Dashboard & Shop Revenue/Due Metrics',
    actionCategory: 'Read',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Read', level: 'Read' },
      manager: { allowed: true, label: 'Read', level: 'Read' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'Support Only (Read)', level: 'Limited' },
    },
  },
  {
    id: 'perm-support-access',
    module: 'Platform Governance',
    capability: 'Approve 1-Hour Read-Only Support Access',
    actionCategory: 'Approve',
    accessByRole: {
      shop_owner: { allowed: true, label: 'Approve / Revoke', level: 'Approve' },
      manager: { allowed: false, label: 'No', level: 'None' },
      primary_technician: { allowed: false, label: 'No', level: 'None' },
      supporting_technician: { allowed: false, label: 'No', level: 'None' },
      super_admin: { allowed: false, label: 'Request Only', level: 'Request' },
    },
  },
];
