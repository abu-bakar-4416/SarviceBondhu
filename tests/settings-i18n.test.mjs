import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

import { bnMessages } from '../src/i18n/locales/bn.ts';
import { enMessages } from '../src/i18n/locales/en.ts';

function decodeEntities(html) {
  return html.replaceAll('&amp;', '&').replaceAll('&#x27;', "'");
}

function collectLeafKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(nextKey);
    } else if (v && typeof v === 'object') {
      keys.push(...collectLeafKeys(v, nextKey));
    }
  }
  return keys.sort();
}

test('Settings module has exact bn/en translation key parity and renders all localized sections & business rules cleanly', async () => {
  assert.deepEqual(
    collectLeafKeys(bnMessages.settings),
    collectLeafKeys(enMessages.settings)
  );
  assert.deepEqual(
    collectLeafKeys(bnMessages.settingsModule),
    collectLeafKeys(enMessages.settingsModule)
  );

  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { SettingsPage } = await vite.ssrLoadModule(
      '/src/features/settings/SettingsPage.tsx'
    );
    const { BusinessProfileSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/BusinessProfileSection.tsx'
    );
    const { UserManagementSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/UserManagementSection.tsx'
    );
    const { UserDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/settings/components/UserDetailsDrawer.tsx'
    );
    const { StaffUserFormModal } = await vite.ssrLoadModule(
      '/src/features/settings/components/StaffUserFormModal.tsx'
    );
    const { RolesAndPermissionsSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/RolesAndPermissionsSection.tsx'
    );
    const { SupportAndPreferencesSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/SupportAndPreferencesSection.tsx'
    );
    const { DashboardPage } = await vite.ssrLoadModule(
      '/src/features/dashboard/DashboardPage.tsx'
    );
    const {
      DOCUMENTED_PERMISSIONS_MATRIX,
      DOCUMENTED_ROLES,
      INITIAL_BUSINESS_PROFILE,
      MOCK_MANAGEMENT_USERS,
      MOCK_SUPPORT_ACCESS_REQUEST,
    } = await vite.ssrLoadModule('/src/features/settings/data/mockSettingsData.ts');
    const { MOCK_TECHNICIANS_DATA } = await vite.ssrLoadModule(
      '/src/features/technicians/data/mockTechniciansData.ts'
    );
    const { MOCK_SERVICE_JOBS_DATA } = await vite.ssrLoadModule(
      '/src/features/service-jobs/data/mockServiceJobsData.ts'
    );
    const { MOCK_CUSTOMERS_DATA } = await vite.ssrLoadModule(
      '/src/features/customers/data/mockCustomersData.ts'
    );
    const { MOCK_APPLIANCES_DATA } = await vite.ssrLoadModule(
      '/src/features/appliances/data/mockAppliancesData.ts'
    );

    const noop = () => {};
    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. SettingsPage defaults to Bengali (bn) and supports English (en)
    const basePageProps = {
      businessProfile: INITIAL_BUSINESS_PROFILE,
      onUpdateBusinessProfile: noop,
      managementUsers: MOCK_MANAGEMENT_USERS,
      onManagementUsersChange: noop,
      technicians: MOCK_TECHNICIANS_DATA,
      onTechniciansChange: noop,
      supportRequest: MOCK_SUPPORT_ACCESS_REQUEST,
      onUpdateSupportStatus: noop,
    };

    const bnPageHtml = renderWithLocale(
      'bn',
      React.createElement(SettingsPage, basePageProps)
    );
    assert.ok(bnPageHtml.includes(bnMessages.settings.title));
    assert.ok(bnPageHtml.includes(bnMessages.settings.ownerViewBadge));
    assert.ok(bnPageHtml.includes(bnMessages.settings.tabs.business.label));
    assert.ok(bnPageHtml.includes(bnMessages.settings.tabs.users.label));
    assert.ok(bnPageHtml.includes(bnMessages.settings.tabs.roles.label));
    assert.ok(
      bnPageHtml.includes(bnMessages.settings.tabs.supportPreferences.label)
    );
    assert.ok(
      bnPageHtml.includes(bnMessages.settingsModule.businessProfile.sectionTitle)
    );
    assert.ok(bnPageHtml.includes(INITIAL_BUSINESS_PROFILE.shopName));

    const enPageHtml = renderWithLocale(
      'en',
      React.createElement(SettingsPage, basePageProps)
    );
    assert.ok(enPageHtml.includes(enMessages.settings.title));
    assert.ok(enPageHtml.includes(enMessages.settings.tabs.users.label));
    assert.ok(
      enPageHtml.includes(enMessages.settingsModule.businessProfile.saveButton)
    );

    // 2. Business Profile propagates to Dashboard header just as wired in App.tsx
    const updatedShopProfile = {
      ...INITIAL_BUSINESS_PROFILE,
      shopName: 'Bhai Bhai Cooling Solutions',
    };
    const bnDashboardWithUpdatedShop = renderWithLocale(
      'bn',
      React.createElement(DashboardPage, {
        businessOverride: updatedShopProfile,
        serviceJobs: MOCK_SERVICE_JOBS_DATA,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        onNewJobClick: noop,
        onNavigate: noop,
      })
    );
    assert.ok(bnDashboardWithUpdatedShop.includes('Bhai Bhai Cooling Solutions'));

    const bnBusinessHtml = renderWithLocale(
      'bn',
      React.createElement(BusinessProfileSection, {
        profile: INITIAL_BUSINESS_PROFILE,
        onSaveProfile: noop,
      })
    );
    assert.ok(
      bnBusinessHtml.includes(
        bnMessages.settingsModule.businessProfile.tenantActiveBadge
      )
    );
    assert.ok(
      bnBusinessHtml.includes(
        bnMessages.settingsModule.businessProfile.subscriptionDefault
      )
    );

    // 3. UserManagementSection: desktop, mobile, empty/no-results, ASCII tel: + localized phone
    const mergedUsers = [
      ...MOCK_MANAGEMENT_USERS,
      ...MOCK_TECHNICIANS_DATA.map((tech) => ({
        id: tech.id,
        userCode: tech.technicianCode,
        name: tech.name,
        phone: tech.phone,
        role: 'Technician',
        status: tech.accountStatus,
        area: tech.currentArea,
        specializations: tech.specializations,
        availability: tech.availability,
        canCollectPayment: tech.canCollectPayment,
        joinedLabel: 'Technician Roster',
        notes: tech.notes,
      })),
    ];

    const bnUsersHtml = renderWithLocale(
      'bn',
      React.createElement(UserManagementSection, {
        allUsers: mergedUsers,
        filteredUsers: mergedUsers,
        searchQuery: '',
        onSearchChange: noop,
        selectedRole: 'All',
        onRoleChange: noop,
        selectedStatus: 'All',
        onStatusChange: noop,
        hasActiveFilters: false,
        onClearFilters: noop,
        onSelectUser: noop,
        onAddUserClick: noop,
      })
    );
    assert.ok(
      bnUsersHtml.includes(
        bnMessages.settingsModule.userManagement.summary.totalStaff
      )
    );
    assert.ok(bnUsersHtml.includes('০১৭১১-০০০১০০'));
    assert.ok(bnUsersHtml.includes('href="tel:+8801711000100"'));
    assert.ok(
      bnUsersHtml.includes(
        bnMessages.settingsModule.userManagement.joinedLabels.shopFounder
      )
    );
    assert.ok(
      bnUsersHtml.includes(
        bnMessages.settingsModule.userManagement.joinedLabels.technicianRoster
      )
    );
    assert.ok(
      bnUsersHtml.includes(
        bnMessages.settingsModule.userManagement.mobile.viewUserDetailsButton
      )
    );

    const bnUsersNoMatchHtml = renderWithLocale(
      'bn',
      React.createElement(UserManagementSection, {
        allUsers: mergedUsers,
        filteredUsers: [],
        searchQuery: 'zz-missing',
        onSearchChange: noop,
        selectedRole: 'All',
        onRoleChange: noop,
        selectedStatus: 'All',
        onStatusChange: noop,
        hasActiveFilters: true,
        onClearFilters: noop,
        onSelectUser: noop,
        onAddUserClick: noop,
      })
    );
    assert.ok(
      bnUsersNoMatchHtml.includes(
        bnMessages.settingsModule.userManagement.empty.noMatchTitle
      )
    );
    assert.ok(
      bnUsersNoMatchHtml.includes(
        bnMessages.settingsModule.userManagement.empty.clearFilters
      )
    );

    const enUsersHtml = renderWithLocale(
      'en',
      React.createElement(UserManagementSection, {
        allUsers: mergedUsers,
        filteredUsers: mergedUsers,
        searchQuery: '',
        onSearchChange: noop,
        selectedRole: 'All',
        onRoleChange: noop,
        selectedStatus: 'All',
        onStatusChange: noop,
        hasActiveFilters: false,
        onClearFilters: noop,
        onSelectUser: noop,
        onAddUserClick: noop,
      })
    );
    assert.ok(
      enUsersHtml.includes(
        enMessages.settingsModule.userManagement.summary.totalStaff
      )
    );
    assert.ok(enUsersHtml.includes('01711-000100'));

    // 4. UserDetailsDrawer: Owner cannot be suspended; Technician has canCollectPayment toggle
    const ownerUser = MOCK_MANAGEMENT_USERS.find((u) => u.role === 'Owner');
    assert.ok(ownerUser);
    const bnOwnerDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(UserDetailsDrawer, {
        user: ownerUser,
        onClose: noop,
        onEditUser: noop,
        onToggleUserStatus: noop,
        onToggleTechPaymentPermission: noop,
      })
    );
    assert.ok(
      bnOwnerDrawerHtml.includes(
        bnMessages.settingsModule.userDrawer.ownerProtectionNotice
      )
    );
    assert.ok(bnOwnerDrawerHtml.includes(`aria-label="${bnMessages.common.close}"`));
    assert.ok(!bnOwnerDrawerHtml.includes('aria-label="Close dialog"'));
    assert.ok(
      !bnOwnerDrawerHtml.includes(
        bnMessages.settingsModule.userDrawer.suspendButton
      )
    );
    assert.ok(bnOwnerDrawerHtml.includes('href="tel:+8801711000100"'));

    const techUser = mergedUsers.find((u) => u.role === 'Technician');
    assert.ok(techUser);
    const bnTechDrawerHtml = renderWithLocale(
      'bn',
      React.createElement(UserDetailsDrawer, {
        user: techUser,
        onClose: noop,
        onEditUser: noop,
        onToggleUserStatus: noop,
        onToggleTechPaymentPermission: noop,
      })
    );
    assert.ok(
      bnTechDrawerHtml.includes(
        bnMessages.settingsModule.userDrawer.techPaymentTitle
      )
    );
    assert.ok(
      bnTechDrawerHtml.includes(
        techUser.canCollectPayment
          ? bnMessages.settingsModule.userDrawer.techPaymentRestrict
          : bnMessages.settingsModule.userDrawer.techPaymentAllow
      )
    );

    // 5. StaffUserFormModal: Role field locked when editing existing staff
    const managerUser = MOCK_MANAGEMENT_USERS.find((u) => u.role === 'Manager');
    assert.ok(managerUser);
    const bnEditStaffModalHtml = renderWithLocale(
      'bn',
      React.createElement(StaffUserFormModal, {
        open: true,
        onClose: noop,
        existingUsers: mergedUsers,
        editingUser: managerUser,
        onSubmitStaff: noop,
      })
    );
    assert.ok(
      bnEditStaffModalHtml.includes(
        bnMessages.settingsModule.staffModal.roleLockedHint
      )
    );
    assert.ok(!bnEditStaffModalHtml.includes('id="staff-role-select"'));

    const enAddStaffModalHtml = renderWithLocale(
      'en',
      React.createElement(StaffUserFormModal, {
        open: true,
        onClose: noop,
        existingUsers: mergedUsers,
        editingUser: null,
        onSubmitStaff: noop,
      })
    );
    assert.ok(
      enAddStaffModalHtml.includes(enMessages.settingsModule.staffModal.addTitle)
    );
    assert.ok(enAddStaffModalHtml.includes('id="staff-role-select"'));

    // 6. RolesAndPermissionsSection: all 5 canonical roles & permissions matrix in bn & en
    assert.deepEqual(
      DOCUMENTED_ROLES.map((r) => r.id),
      [
        'shop_owner',
        'manager',
        'primary_technician',
        'supporting_technician',
        'super_admin',
      ]
    );
    assert.equal(DOCUMENTED_PERMISSIONS_MATRIX.length, 14);

    const bnRolesHtml = renderWithLocale(
      'bn',
      React.createElement(RolesAndPermissionsSection)
    );
    const enRolesHtml = renderWithLocale(
      'en',
      React.createElement(RolesAndPermissionsSection)
    );
    for (const roleId of Object.keys(
      bnMessages.settingsModule.rolesSection.rolesById
    )) {
      assert.ok(
        bnRolesHtml.includes(
          bnMessages.settingsModule.rolesSection.rolesById[roleId].name
        )
      );
      assert.ok(
        enRolesHtml.includes(
          enMessages.settingsModule.rolesSection.rolesById[roleId].name
        )
      );
    }
    assert.ok(
      bnRolesHtml.includes(bnMessages.settingsModule.rolesSection.matrixTitle)
    );
    assert.ok(
      enRolesHtml.includes(enMessages.settingsModule.rolesSection.matrixTitle)
    );

    // 7. SupportAndPreferencesSection: Language selector & 1-hour Super Admin Read-Only Support Access
    const activeSupportReq = {
      ...MOCK_SUPPORT_ACCESS_REQUEST,
      status: 'Active',
      expiresLabel: 'Active for 60 min',
    };
    const bnSupportHtml = renderWithLocale(
      'bn',
      React.createElement(SupportAndPreferencesSection, {
        supportRequest: activeSupportReq,
        onUpdateSupportStatus: noop,
        shopName: INITIAL_BUSINESS_PROFILE.shopName,
        onLanguageChanged: noop,
      })
    );
    assert.ok(
      bnSupportHtml.includes(bnMessages.settings.languageCard.title)
    );
    assert.ok(
      bnSupportHtml.includes(bnMessages.settings.languageCard.options.bn.label)
    );
    assert.ok(
      bnSupportHtml.includes(bnMessages.settings.supportCard.title)
    );
    assert.ok(
      bnSupportHtml.includes(
        bnMessages.settingsModule.supportAccess.statuses.activeBadge
      )
    );
    assert.ok(
      bnSupportHtml.includes(
        bnMessages.settingsModule.supportAccess.activeSessionLogNotice
      )
    );

    const enSupportHtml = renderWithLocale(
      'en',
      React.createElement(SupportAndPreferencesSection, {
        supportRequest: MOCK_SUPPORT_ACCESS_REQUEST,
        onUpdateSupportStatus: noop,
        shopName: INITIAL_BUSINESS_PROFILE.shopName,
        onLanguageChanged: noop,
      })
    );
    assert.ok(
      enSupportHtml.includes(enMessages.settings.supportCard.approveButton)
    );
    assert.ok(
      enSupportHtml.includes(enMessages.settingsModule.supportAccess.readOnlyValue)
    );
  } finally {
    await vite.close();
  }
});
