import type {
  SupportedLocale,
  TranslationKey,
  TranslationParams,
} from '../../../i18n';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import { localizeJobTimestampLabel } from '../../service-jobs/utils/serviceJobL10n';
import type {
  DocumentedRoleId,
  PermissionMatrixRow,
  RoleDefinition,
  ShopUserRole,
  ShopUserStatus,
  SupportAccessStatus,
} from '../types/settings.types';

export type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

export function getShopUserRoleLabel(
  role: ShopUserRole,
  t: TranslateFn
): string {
  switch (role) {
    case 'Owner':
      return t('settingsModule.userManagement.roles.owner');
    case 'Manager':
      return t('settingsModule.userManagement.roles.manager');
    case 'Technician':
      return t('settingsModule.userManagement.roles.technician');
  }
}

export function getShopUserStatusLabel(
  status: ShopUserStatus,
  t: TranslateFn
): string {
  return status === 'Active'
    ? t('settingsModule.userManagement.statuses.active')
    : t('settingsModule.userManagement.statuses.suspended');
}

export function getShopStatusLabel(
  status: 'Active' | 'Deactivated',
  t: TranslateFn
): string {
  return status === 'Active'
    ? t('settingsModule.userManagement.statuses.active')
    : t('settingsModule.businessProfile.shopDeactivatedStatus');
}

export function getSettingsAreaLabel(
  area: string,
  t: TranslateFn
): string {
  if (area === 'Dhanmondi & Mirpur Desk') {
    return t('settingsModule.userManagement.areas.dhanmondiMirpurDesk');
  }
  return getLocalizedDhakaArea(area, t);
}

export function localizeJoinedLabel(
  joinedLabel: string,
  t: TranslateFn,
  formatDateFn: (value: string | Date) => string
): string {
  if (joinedLabel === 'Shop Founder') {
    return t('settingsModule.userManagement.joinedLabels.shopFounder');
  }
  if (joinedLabel === 'Technician Roster') {
    return t('settingsModule.userManagement.joinedLabels.technicianRoster');
  }
  const parsed = Date.parse(joinedLabel);
  if (!Number.isNaN(parsed)) {
    return formatDateFn(new Date(parsed));
  }
  return joinedLabel;
}

export function getSubscriptionPlanLabel(
  plan: string,
  t: TranslateFn
): string {
  if (plan === 'Growth Plan (Multi-Tech)' || plan === 'Standard Shop Plan') {
    return t('settingsModule.businessProfile.subscriptionDefault');
  }
  return plan;
}

export function getBusinessCityDisplayLabel(
  cityLabel: string,
  t: TranslateFn
): string {
  if (cityLabel === 'Dhaka, Bangladesh') {
    return t('dashboard.defaultCityLabel');
  }
  return cityLabel;
}

export function getSupportAccessStatusLabel(
  status: SupportAccessStatus,
  t: TranslateFn
): string {
  switch (status) {
    case 'Requested':
      return t('settingsModule.supportAccess.statuses.requested');
    case 'Active':
      return t('settingsModule.supportAccess.statuses.activeBadge');
    case 'Revoked':
      return t('settingsModule.supportAccess.statuses.revoked');
    case 'Rejected':
      return t('settingsModule.supportAccess.statuses.rejected');
  }
}

export function localizeSupportTimestamp(
  value: string,
  locale: SupportedLocale,
  t: TranslateFn
): string {
  return localizeJobTimestampLabel(value, t, locale);
}

export function localizeSupportExpiresLabel(
  expiresLabel: string | undefined,
  locale: SupportedLocale,
  t: TranslateFn
): string {
  if (!expiresLabel || expiresLabel === 'Active for 60 min') {
    return locale === 'bn' ? '৬০ মিনিট সক্রিয়' : 'Active for 60 min';
  }
  return localizeJobTimestampLabel(expiresLabel, t, locale);
}

export function getRoleScopeLabel(
  scope: RoleDefinition['scope'],
  t: TranslateFn
): string {
  switch (scope) {
    case 'Shop Level':
      return t('settingsModule.rolesSection.scopes.shopLevel');
    case 'Job Level':
      return t('settingsModule.rolesSection.scopes.jobLevel');
    case 'Platform Level':
      return t('settingsModule.rolesSection.scopes.platformLevel');
  }
}

export function localizeDocumentedRole(
  role: RoleDefinition,
  t: TranslateFn
): {
  id: DocumentedRoleId;
  name: string;
  scope: string;
  summary: string;
  restrictions: string[];
} {
  const scope = getRoleScopeLabel(role.scope, t);
  switch (role.id) {
    case 'shop_owner':
      return {
        id: role.id,
        name: t('settingsModule.rolesSection.rolesById.shop_owner.name'),
        scope,
        summary: t('settingsModule.rolesSection.rolesById.shop_owner.summary'),
        restrictions: [
          t('settingsModule.rolesSection.rolesById.shop_owner.r1'),
          t('settingsModule.rolesSection.rolesById.shop_owner.r2'),
        ],
      };
    case 'manager':
      return {
        id: role.id,
        name: t('settingsModule.rolesSection.rolesById.manager.name'),
        scope,
        summary: t('settingsModule.rolesSection.rolesById.manager.summary'),
        restrictions: [
          t('settingsModule.rolesSection.rolesById.manager.r1'),
          t('settingsModule.rolesSection.rolesById.manager.r2'),
          t('settingsModule.rolesSection.rolesById.manager.r3'),
        ],
      };
    case 'primary_technician':
      return {
        id: role.id,
        name: t('settingsModule.rolesSection.rolesById.primary_technician.name'),
        scope,
        summary: t(
          'settingsModule.rolesSection.rolesById.primary_technician.summary'
        ),
        restrictions: [
          t('settingsModule.rolesSection.rolesById.primary_technician.r1'),
          t('settingsModule.rolesSection.rolesById.primary_technician.r2'),
          t('settingsModule.rolesSection.rolesById.primary_technician.r3'),
        ],
      };
    case 'supporting_technician':
      return {
        id: role.id,
        name: t(
          'settingsModule.rolesSection.rolesById.supporting_technician.name'
        ),
        scope,
        summary: t(
          'settingsModule.rolesSection.rolesById.supporting_technician.summary'
        ),
        restrictions: [
          t('settingsModule.rolesSection.rolesById.supporting_technician.r1'),
          t('settingsModule.rolesSection.rolesById.supporting_technician.r2'),
        ],
      };
    case 'super_admin':
      return {
        id: role.id,
        name: t('settingsModule.rolesSection.rolesById.super_admin.name'),
        scope,
        summary: t('settingsModule.rolesSection.rolesById.super_admin.summary'),
        restrictions: [
          t('settingsModule.rolesSection.rolesById.super_admin.r1'),
          t('settingsModule.rolesSection.rolesById.super_admin.r2'),
        ],
      };
  }
}

export function getPermissionActionCategoryLabel(
  category: 'All' | PermissionMatrixRow['actionCategory'],
  t: TranslateFn
): string {
  switch (category) {
    case 'All':
      return t('settingsModule.rolesSection.actionCategories.all');
    case 'Read':
      return t('settingsModule.rolesSection.actionCategories.read');
    case 'Create':
      return t('settingsModule.rolesSection.actionCategories.create');
    case 'Update':
      return t('settingsModule.rolesSection.actionCategories.update');
    case 'Delete / Archive':
      return t('settingsModule.rolesSection.actionCategories.deleteArchive');
    case 'Approve':
      return t('settingsModule.rolesSection.actionCategories.approve');
  }
}

export function getPermissionModuleLabel(
  moduleName: string,
  t: TranslateFn
): string {
  switch (moduleName) {
    case 'Staff & Users':
      return t('settingsModule.rolesSection.modules.staffUsers');
    case 'Technicians':
      return t('settingsModule.rolesSection.modules.technicians');
    case 'Customers':
      return t('settingsModule.rolesSection.modules.customers');
    case 'Appliances':
      return t('settingsModule.rolesSection.modules.appliances');
    case 'Service Jobs':
      return t('settingsModule.rolesSection.modules.serviceJobs');
    case 'Billing':
      return t('settingsModule.rolesSection.modules.billing');
    case 'Billing & Approvals':
      return t('settingsModule.rolesSection.modules.billingApprovals');
    case 'Payments':
      return t('settingsModule.rolesSection.modules.payments');
    case 'Payments & Refunds':
      return t('settingsModule.rolesSection.modules.paymentsRefunds');
    case 'Dashboard & Reports':
      return t('settingsModule.rolesSection.modules.dashboardReports');
    case 'Platform Governance':
      return t('settingsModule.rolesSection.modules.platformGovernance');
    default:
      return moduleName;
  }
}

export function getPermissionCapabilityLabel(
  row: PermissionMatrixRow,
  t: TranslateFn
): string {
  switch (row.id) {
    case 'perm-staff-manage':
      return t('settingsModule.rolesSection.capabilitiesById.perm-staff-manage');
    case 'perm-tech-pay-toggle':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-tech-pay-toggle'
      );
    case 'perm-customers-cu':
      return t('settingsModule.rolesSection.capabilitiesById.perm-customers-cu');
    case 'perm-customers-delete':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-customers-delete'
      );
    case 'perm-appliances':
      return t('settingsModule.rolesSection.capabilitiesById.perm-appliances');
    case 'perm-jobs-create':
      return t('settingsModule.rolesSection.capabilitiesById.perm-jobs-create');
    case 'perm-jobs-status':
      return t('settingsModule.rolesSection.capabilitiesById.perm-jobs-status');
    case 'perm-jobs-notes':
      return t('settingsModule.rolesSection.capabilitiesById.perm-jobs-notes');
    case 'perm-billing-edit':
      return t('settingsModule.rolesSection.capabilitiesById.perm-billing-edit');
    case 'perm-bill-correction':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-bill-correction'
      );
    case 'perm-payment-record':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-payment-record'
      );
    case 'perm-payment-void':
      return t('settingsModule.rolesSection.capabilitiesById.perm-payment-void');
    case 'perm-financial-dashboard':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-financial-dashboard'
      );
    case 'perm-support-access':
      return t(
        'settingsModule.rolesSection.capabilitiesById.perm-support-access'
      );
    default:
      return row.capability;
  }
}

export function getPermissionAccessLabel(
  label: string,
  t: TranslateFn
): string {
  switch (label) {
    case 'Full':
      return t('settingsModule.rolesSection.accessLabels.full');
    case 'No':
      return t('settingsModule.rolesSection.accessLabels.no');
    case 'Full (No Hard Delete)':
      return t('settingsModule.rolesSection.accessLabels.fullNoHardDelete');
    case 'Read (Own Jobs)':
      return t('settingsModule.rolesSection.accessLabels.readOwnJobs');
    case 'Support Only (Read)':
      return t('settingsModule.rolesSection.accessLabels.supportOnlyRead');
    case 'Prohibited (Archive Only)':
      return t('settingsModule.rolesSection.accessLabels.prohibitedArchiveOnly');
    case 'Create / Edit / Read':
      return t('settingsModule.rolesSection.accessLabels.createEditRead');
    case 'All Transitions + Cancel':
      return t('settingsModule.rolesSection.accessLabels.allTransitionsCancel');
    case 'Own Jobs (No Cancel)':
      return t('settingsModule.rolesSection.accessLabels.ownJobsNoCancel');
    case 'Notes Only':
      return t('settingsModule.rolesSection.accessLabels.notesOnly');
    case 'Yes':
      return t('settingsModule.rolesSection.accessLabels.yes');
    case 'Own Jobs':
      return t('settingsModule.rolesSection.accessLabels.ownJobs');
    case 'Before Payment Only':
      return t('settingsModule.rolesSection.accessLabels.beforePaymentOnly');
    case 'Approve / Direct Edit':
      return t('settingsModule.rolesSection.accessLabels.approveDirectEdit');
    case 'Request Only':
      return t('settingsModule.rolesSection.accessLabels.requestOnly');
    case 'All 5 Methods':
      return t('settingsModule.rolesSection.accessLabels.all5Methods');
    case 'If Permitted (Cash/bKash/Nagad)':
      return t(
        'settingsModule.rolesSection.accessLabels.ifPermittedTechMethods'
      );
    case 'Approve & Void (No Delete)':
      return t('settingsModule.rolesSection.accessLabels.approveVoidNoDelete');
    case 'Read':
      return t('settingsModule.rolesSection.accessLabels.read');
    case 'Approve / Revoke':
      return t('settingsModule.rolesSection.accessLabels.approveRevoke');
    default:
      return label;
  }
}
