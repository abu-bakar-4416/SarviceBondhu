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

function makeQueryBuilder(response) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    in: () => builder,
    order: () => builder,
    maybeSingle: () => Promise.resolve(response),
    then: (onFulfilled, onRejected) =>
      Promise.resolve(response).then(onFulfilled, onRejected),
  };
  return builder;
}

test('Settings repository & UI support live Business Profile, staff reuse, support access, role restrictions, and Demo isolation', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const { resolveTranslation } = await vite.ssrLoadModule('/src/i18n/translator.ts');
    const {
      SettingsApiError,
      computeEffectiveSupportSessionStatus,
      deriveSupportSessionCode,
      fetchLiveOrganizationProfile,
      fetchLiveSupportSessions,
      mapSupabaseSettingsError,
      resolveSettingsErrorMessage,
      reviewSupportAccessSession,
      revokeSupportAccessSession,
      updateLiveOrganizationProfile,
    } = await vite.ssrLoadModule(
      '/src/features/settings/services/settingsApi.ts'
    );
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
    const { RolesAndPermissionsSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/RolesAndPermissionsSection.tsx'
    );
    const { SupportAndPreferencesSection } = await vite.ssrLoadModule(
      '/src/features/settings/components/SupportAndPreferencesSection.tsx'
    );
    const {
      INITIAL_BUSINESS_PROFILE,
      MOCK_MANAGEMENT_USERS,
      MOCK_SUPPORT_ACCESS_REQUEST,
    } = await vite.ssrLoadModule(
      '/src/features/settings/data/mockSettingsData.ts'
    );

    const noop = () => {};
    const noopAsync = async () => {};
    const tBn = (key, params, fallback) =>
      resolveTranslation('bn', key, params, fallback);
    const tEn = (key, params, fallback) =>
      resolveTranslation('en', key, params, fallback);

    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. Helpers, Expiry Calculation & Error Mapping
    assert.equal(
      deriveSupportSessionCode('01940000-0000-7000-8000-000000sup123'),
      'SUP-SUP123'
    );
    assert.equal(
      computeEffectiveSupportSessionStatus(
        'active',
        '2026-12-24T00:00:00Z',
        Date.parse('2026-12-24T01:00:00Z')
      ),
      'expired'
    );
    assert.equal(
      computeEffectiveSupportSessionStatus(
        'active',
        '2026-12-24T02:00:00Z',
        Date.parse('2026-12-24T01:00:00Z')
      ),
      'active'
    );

    assert.equal(
      mapSupabaseSettingsError({ code: '42501', message: 'Forbidden' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseSettingsError({ code: 'P0002', message: 'Missing' }).code,
      'NOT_FOUND'
    );
    assert.equal(
      mapSupabaseSettingsError({ code: '22023', message: 'Reason needed' }).code,
      'REASON_REQUIRED'
    );
    assert.equal(
      mapSupabaseSettingsError({ code: '23514', message: 'Invalid phone' }).code,
      'INVALID_INPUT'
    );
    assert.equal(
      mapSupabaseSettingsError(new TypeError('Failed to fetch')).code,
      'NETWORK_ERROR'
    );

    for (const code of [
      'UNAUTHORIZED',
      'NOT_FOUND',
      'REASON_REQUIRED',
      'INVALID_INPUT',
      'GENERIC',
    ]) {
      const err = new SettingsApiError(code, 'err');
      const bnStr = resolveSettingsErrorMessage(err, tBn);
      const enStr = resolveSettingsErrorMessage(err, tEn);
      assert.ok(bnStr.length > 0 && !bnStr.includes('settingsModule.'));
      assert.ok(enStr.length > 0 && !enStr.includes('settingsModule.'));
      assert.notEqual(bnStr, enStr);
    }

    // 2. Repository reads & RPCs + Role query skipping
    const orgClient = {
      from: (table) => {
        if (table === 'organizations') {
          return makeQueryBuilder({
            data: {
              id: 'org-1',
              name: 'Uttara Cooling Pro',
              phone: '01722334455',
              address: 'Sector 7, Uttara',
              area: 'Uttara',
              logo_url: null,
              invoice_footer_note: '1-month service warranty',
              status: 'active',
              subscription_plan: 'growth',
              subscription_status: 'active',
              updated_at: '2026-12-24T10:00:00Z',
            },
            error: null,
          });
        }
        if (table === 'support_access_sessions') {
          return makeQueryBuilder({
            data: [
              {
                id: '01940000-0000-7000-8000-000000ab1111',
                organization_id: 'org-1',
                super_admin_user_id: 'admin-1',
                reason: 'Inspect invoice calculation',
                status: 'requested',
                starts_at: null,
                expires_at: null,
                ended_at: null,
                rejection_reason: null,
                created_at: '2026-12-24T09:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'users') {
          return makeQueryBuilder({
            data: [{ id: 'admin-1', full_name: 'Platform Admin Ali' }],
            error: null,
          });
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const profile = await fetchLiveOrganizationProfile('org-1', {
      client: orgClient,
    });
    assert.equal(profile.shopName, 'Uttara Cooling Pro');
    assert.equal(profile.invoiceFooterNote, '1-month service warranty');
    assert.equal(profile.shopStatus, 'Active');

    const ownerSessions = await fetchLiveSupportSessions('org-1', {
      client: orgClient,
      memberRole: 'owner',
    });
    assert.equal(ownerSessions.length, 1);
    assert.equal(ownerSessions[0].requestedBy, 'Platform Admin Ali');
    assert.equal(ownerSessions[0].requestCode, 'SUP-AB1111');

    // Non-owner never queries support_access_sessions
    let nonOwnerQueried = false;
    const managerSessions = await fetchLiveSupportSessions('org-1', {
      client: {
        from: () => {
          nonOwnerQueried = true;
          return makeQueryBuilder({ data: [], error: null });
        },
      },
      memberRole: 'manager',
    });
    assert.equal(nonOwnerQueried, false);
    assert.deepEqual(managerSessions, []);

    // RPC calls verify exact args
    const rpcCalls = [];
    const mockRpcClient = {
      rpc: async (fn, params) => {
        rpcCalls.push({ fn, params });
        if (fn === 'rpc_update_shop_profile') return { error: null };
        if (fn === 'rpc_approve_support_access') {
          return {
            data: [
              {
                session_id: 's-1',
                status: params.p_approve ? 'active' : 'rejected',
                starts_at: '2026-12-24T10:00:00Z',
                expires_at: '2026-12-24T11:00:00Z',
              },
            ],
            error: null,
          };
        }
        if (fn === 'rpc_end_or_revoke_support_access') {
          return { data: 'revoked_by_owner', error: null };
        }
        throw new Error(`Unexpected RPC: ${fn}`);
      },
    };

    await updateLiveOrganizationProfile(
      'org-1',
      {
        shopName: 'Uttara Cooling Pro',
        phone: '01722334455',
        area: 'Uttara',
        address: 'Sector 7, Uttara',
        invoiceFooterNote: 'All parts 90 days',
      },
      mockRpcClient
    );
    assert.equal(rpcCalls[0].fn, 'rpc_update_shop_profile');
    assert.equal(rpcCalls[0].params.p_invoice_footer_note, 'All parts 90 days');

    const revRes = await reviewSupportAccessSession(
      'org-1',
      's-1',
      { approve: true, durationMinutes: 120 }, // clamped to 60 max
      mockRpcClient
    );
    assert.equal(rpcCalls[1].params.p_duration_minutes, 60);
    assert.equal(revRes.status, 'active');

    const revokeRes = await revokeSupportAccessSession(
      'org-1',
      's-1',
      'Done',
      mockRpcClient
    );
    assert.equal(revokeRes, 'revoked_by_owner');

    // 3. SSR Live Isolation & Role UI Gates
    const liveSettingsEn = renderWithLocale(
      'en',
      React.createElement(SettingsPage, {
        businessProfile: INITIAL_BUSINESS_PROFILE,
        onUpdateBusinessProfile: noop,
        managementUsers: MOCK_MANAGEMENT_USERS,
        onManagementUsersChange: noop,
        technicians: [],
        onTechniciansChange: noop,
        supportRequest: MOCK_SUPPORT_ACCESS_REQUEST,
        onUpdateSupportStatus: noop,
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Live Only Shop Name',
          memberRole: 'manager',
        },
        onBusinessProfileUpdatedLive: noopAsync,
      })
    );
    assert.ok(liveSettingsEn.includes(enMessages.settingsModule.live.syncedBadge));
    assert.ok(liveSettingsEn.includes('Live Only Shop Name'));
    assert.ok(!liveSettingsEn.includes(INITIAL_BUSINESS_PROFILE.shopName));
    assert.ok(!liveSettingsEn.includes(enMessages.app.demoDataBadge));

    // BusinessProfileSection in Live mode omits unsupported email & cityLabel, hides Save for non-owner
    const liveBusinessOwnerBn = renderWithLocale(
      'bn',
      React.createElement(BusinessProfileSection, {
        profile: {
          shopName: 'Mirpur Service Hub',
          cityLabel: 'Mirpur',
          phone: '01733445566',
          email: '',
          area: 'Mirpur',
          address: 'Road 2, Block B, Mirpur',
          summaryNote: 'Test footer note',
          subscriptionPlan: 'growth',
          shopStatus: 'Active',
        },
        onSaveProfile: noopAsync,
        isLiveMode: true,
        canEdit: true,
        subscriptionStatus: 'active',
      })
    );
    assert.ok(
      liveBusinessOwnerBn.includes(
        bnMessages.settingsModule.live.invoiceFooterLabel
      )
    );
    assert.ok(
      !liveBusinessOwnerBn.includes(
        bnMessages.settingsModule.businessProfile.emailLabel
      )
    );
    assert.ok(
      !liveBusinessOwnerBn.includes(
        bnMessages.settingsModule.businessProfile.cityLabel
      )
    );
    assert.ok(
      liveBusinessOwnerBn.includes(
        bnMessages.settingsModule.businessProfile.saveButton
      )
    );

    const liveBusinessTechEn = renderWithLocale(
      'en',
      React.createElement(BusinessProfileSection, {
        profile: {
          shopName: 'Mirpur Service Hub',
          cityLabel: 'Mirpur',
          phone: '01733445566',
          email: '',
          area: 'Mirpur',
          address: 'Road 2, Block B, Mirpur',
          summaryNote: '',
          subscriptionPlan: 'growth',
          shopStatus: 'Active',
        },
        onSaveProfile: noopAsync,
        isLiveMode: true,
        canEdit: false,
      })
    );
    assert.ok(
      liveBusinessTechEn.includes(
        enMessages.settingsModule.live.businessReadOnlyBanner
      )
    );
    assert.ok(
      !liveBusinessTechEn.includes(
        enMessages.settingsModule.businessProfile.saveButton
      )
    );

    // UserManagementSection & UserDetailsDrawer hide Owner actions for Managers/Technicians
    const liveUsersManagerEn = renderWithLocale(
      'en',
      React.createElement(UserManagementSection, {
        allUsers: MOCK_MANAGEMENT_USERS,
        filteredUsers: MOCK_MANAGEMENT_USERS,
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
        isLiveMode: true,
        canManageStaff: false,
        isTechnicianView: false,
      })
    );
    assert.ok(
      liveUsersManagerEn.includes(
        enMessages.settingsModule.live.staffOwnerOnlyNotice
      )
    );
    assert.ok(
      !liveUsersManagerEn.includes(enMessages.settingsModule.live.inviteButtonLabel)
    );

    const techMember = {
      id: 'mem-tech-1',
      userCode: 'TECH-123456',
      name: 'Sajjad Live Tech',
      phone: '01744556677',
      role: 'Technician',
      status: 'Active',
      area: '',
      specializations: ['AC'],
      canCollectPayment: false,
      joinedLabel: '2026-12-01',
    };
    const drawerManagerOnTechEn = renderWithLocale(
      'en',
      React.createElement(UserDetailsDrawer, {
        user: techMember,
        onClose: noop,
        onEditUser: noop,
        onToggleUserStatus: noop,
        onToggleTechPaymentPermission: noop,
        isLiveMode: true,
        canManageStaff: false,
        canManageTechPayment: false,
      })
    );
    assert.ok(
      !drawerManagerOnTechEn.includes(enMessages.settingsModule.userDrawer.editButton)
    );
    assert.ok(
      !drawerManagerOnTechEn.includes(
        enMessages.settingsModule.userDrawer.suspendButton
      )
    );
    assert.ok(
      !drawerManagerOnTechEn.includes(
        enMessages.settingsModule.userDrawer.techPaymentAllow
      )
    );

    // Roles section live banner & Support section Owner-only gating
    const rolesTechBn = renderWithLocale(
      'bn',
      React.createElement(RolesAndPermissionsSection, {
        isLiveMode: true,
        memberRole: 'technician',
      })
    );
    assert.ok(rolesTechBn.includes(bnMessages.roles.technician));
    assert.ok(
      !rolesTechBn.includes(bnMessages.settingsModule.rolesSection.demoNoticeTitle)
    );

    const supportManagerEn = renderWithLocale(
      'en',
      React.createElement(SupportAndPreferencesSection, {
        supportRequest: MOCK_SUPPORT_ACCESS_REQUEST,
        onUpdateSupportStatus: noop,
        shopName: 'Mirpur Service Hub',
        isLiveMode: true,
        memberRole: 'manager',
        liveSessions: [],
      })
    );
    assert.ok(
      supportManagerEn.includes(
        enMessages.settingsModule.live.supportOwnerOnlyNotice
      )
    );
    assert.ok(
      !supportManagerEn.includes(enMessages.settings.supportCard.approveButton)
    );

    const supportOwnerExpiredEn = renderWithLocale(
      'en',
      React.createElement(SupportAndPreferencesSection, {
        supportRequest: MOCK_SUPPORT_ACCESS_REQUEST,
        onUpdateSupportStatus: noop,
        shopName: 'Mirpur Service Hub',
        isLiveMode: true,
        memberRole: 'owner',
        liveSessions: [
          {
            id: 'sup-1',
            requestCode: 'SUP-000001',
            organizationId: 'org-1',
            superAdminUserId: 'admin-1',
            requestedBy: 'ServiceBondhu Platform Support',
            reason: 'Verify billing ledger',
            rawStatus: 'active',
            effectiveStatus: 'expired',
            startsAt: '2026-12-24T08:00:00Z',
            expiresAt: '2026-12-24T09:00:00Z',
            endedAt: null,
            rejectionReason: null,
            createdAt: '2026-12-24T07:55:00Z',
          },
        ],
      })
    );
    assert.ok(
      supportOwnerExpiredEn.includes(
        enMessages.settingsModule.live.supportExpiredBadge
      )
    );
    assert.ok(
      !supportOwnerExpiredEn.includes(enMessages.settings.supportCard.revokeButton)
    );
  } finally {
    await vite.close();
  }
});
