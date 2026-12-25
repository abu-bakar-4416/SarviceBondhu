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
    then: (onFulfilled, onRejected) =>
      Promise.resolve(response).then(onFulfilled, onRejected),
  };
  return builder;
}

test('Technicians repository handles staff reads, invitations, RPCs, errors, and live/demo rendering', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const {
      buildAcceptInvitePath,
      cancelShopStaffInvitation,
      deactivateShopStaff,
      deriveMemberDisplayCode,
      fetchShopStaffInvitations,
      fetchShopStaffMembers,
      fetchShopTechniciansRoster,
      inviteShopStaff,
      mapSupabaseTechnicianError,
      parseDbSpecializations,
      reactivateShopStaff,
      resolveTechniciansErrorMessage,
      setTechnicianPaymentPermission,
      suspendShopStaff,
      TechniciansApiError,
      updateShopStaffRole,
    } = await vite.ssrLoadModule(
      '/src/features/technicians/services/techniciansApi.ts'
    );
    const { TechniciansPage } = await vite.ssrLoadModule(
      '/src/features/technicians/TechniciansPage.tsx'
    );
    const { TechnicianDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/technicians/components/TechnicianDetailsDrawer.tsx'
    );
    const { TechnicianFormModal } = await vite.ssrLoadModule(
      '/src/features/technicians/components/TechnicianFormModal.tsx'
    );
    const { MOCK_TECHNICIANS_DATA } = await vite.ssrLoadModule(
      '/src/features/technicians/data/mockTechniciansData.ts'
    );

    const noop = () => {};
    const renderWithLocale = (locale, node) =>
      decodeEntities(
        renderToStaticMarkup(
          React.createElement(I18nProvider, { initialLocale: locale }, node)
        )
      );

    // 1. Helpers & Error Mappings
    assert.equal(
      deriveMemberDisplayCode('01940000-0000-7000-8000-000000aa1234', 'owner'),
      'OWN-AA1234'
    );
    assert.equal(
      deriveMemberDisplayCode('01940000-0000-7000-8000-000000bb1234', 'manager'),
      'MGR-BB1234'
    );
    assert.equal(
      deriveMemberDisplayCode('01940000-0000-7000-8000-000000cc1234', 'technician'),
      'TECH-CC1234'
    );
    assert.deepEqual(parseDbSpecializations(['AC', 'RO Purifier']), [
      'AC',
      'Water Purifier',
    ]);
    assert.equal(
      buildAcceptInvitePath('inv-123', '+8801711-223344'),
      '/accept-invite?invitationId=inv-123&mobile=01711223344'
    );

    assert.equal(
      mapSupabaseTechnicianError({
        code: '42501',
        message: 'Only an active Shop Owner can suspend staff.',
      }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseTechnicianError({
        code: '42501',
        message: 'Cannot suspend a Shop Owner membership.',
      }).code,
      'OWNER_PROTECTED'
    );
    assert.equal(
      mapSupabaseTechnicianError({
        code: '42501',
        message: 'Only pending invitations can be cancelled (current: cancelled).',
      }).code,
      'INVITATION_NOT_PENDING'
    );
    assert.equal(
      mapSupabaseTechnicianError({ code: '23505', message: 'Duplicate' }).code,
      'DUPLICATE_MEMBER_OR_INVITE'
    );
    assert.equal(
      mapSupabaseTechnicianError({ code: 'P0002', message: 'Not found' }).code,
      'NOT_FOUND'
    );
    assert.equal(
      mapSupabaseTechnicianError({
        code: '22023',
        message: 'Reason is required when suspending staff.',
      }).code,
      'REASON_REQUIRED'
    );
    assert.equal(
      mapSupabaseTechnicianError({
        code: '22023',
        message: 'Invalid BD mobile number.',
      }).code,
      'INVALID_MOBILE'
    );
    assert.equal(
      mapSupabaseTechnicianError({ message: 'Failed to fetch' }).code,
      'NETWORK_ERROR'
    );

    const resolveEn = (err) =>
      resolveTechniciansErrorMessage(err, (key) => {
        const parts = key.split('.');
        let cur = enMessages;
        for (const p of parts) cur = cur[p];
        return cur;
      });
    assert.equal(
      resolveEn(new TechniciansApiError('OWNER_PROTECTED', 'owner')),
      enMessages.techniciansModule.live.errors.ownerProtected
    );

    // 2. Live Fetch Staff, Technicians, and Invitations
    const mockDbClient = {
      from: (table) => {
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [
              {
                id: 'mem-owner-1',
                organization_id: 'org-1',
                user_id: 'usr-owner',
                role: 'owner',
                can_collect_payment: false,
                status: 'active',
                display_name: 'Karim Owner',
                specialization: null,
                status_reason: null,
                joined_at: '2026-11-01T08:00:00Z',
              },
              {
                id: 'mem-mgr-1',
                organization_id: 'org-1',
                user_id: 'usr-mgr',
                role: 'manager',
                can_collect_payment: false,
                status: 'active',
                display_name: 'Salma Manager',
                specialization: null,
                status_reason: null,
                joined_at: '2026-11-05T08:00:00Z',
              },
              {
                id: 'mem-tech-1',
                organization_id: 'org-1',
                user_id: 'usr-tech-1',
                role: 'technician',
                can_collect_payment: true,
                status: 'active',
                display_name: 'Tariq Tech',
                specialization: ['AC', 'IPS'],
                status_reason: null,
                joined_at: '2026-11-10T08:00:00Z',
              },
              {
                id: 'mem-tech-2',
                organization_id: 'org-1',
                user_id: 'usr-tech-2',
                role: 'technician',
                can_collect_payment: false,
                status: 'suspended',
                display_name: null,
                specialization: ['RO Purifier'],
                status_reason: 'Personal leave',
                joined_at: '2026-11-15T08:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'users') {
          return makeQueryBuilder({
            data: [
              {
                id: 'usr-owner',
                full_name: 'Karim Owner',
                mobile_number: '01711000001',
              },
              {
                id: 'usr-mgr',
                full_name: 'Salma Manager',
                mobile_number: '01711000002',
              },
              {
                id: 'usr-tech-1',
                full_name: 'Tariq Tech',
                mobile_number: '01711000003',
              },
              {
                id: 'usr-tech-2',
                full_name: 'Nabil Tech',
                mobile_number: '01711000004',
              },
            ],
            error: null,
          });
        }
        if (table === 'staff_invitations') {
          return makeQueryBuilder({
            data: [
              {
                id: 'inv-pending-1',
                organization_id: 'org-1',
                invitee_name: 'Farid New Tech',
                mobile_number: '01811223344',
                target_role: 'technician',
                can_collect_payment: true,
                specialization: ['AC'],
                status: 'pending',
                expires_at: '2027-01-01T00:00:00Z',
                created_at: '2026-12-24T10:00:00Z',
                accepted_at: null,
                cancelled_at: null,
              },
              {
                id: 'inv-expired-1',
                organization_id: 'org-1',
                invitee_name: 'Expired Candidate',
                mobile_number: '01811223355',
                target_role: 'manager',
                can_collect_payment: true,
                specialization: null,
                status: 'pending',
                expires_at: '2025-01-01T00:00:00Z',
                created_at: '2024-12-28T10:00:00Z',
                accepted_at: null,
                cancelled_at: null,
              },
            ],
            error: null,
          });
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const staff = await fetchShopStaffMembers('org-1', { client: mockDbClient });
    assert.equal(staff.length, 4);
    assert.equal(staff[0].role, 'owner');
    assert.equal(staff[3].name, 'Nabil Tech');
    assert.equal(staff[3].accountStatus, 'Suspended');

    const techs = await fetchShopTechniciansRoster('org-1', {
      client: mockDbClient,
    });
    assert.equal(techs.length, 2);
    assert.deepEqual(techs[1].specializations, ['Water Purifier']);

    const ownerInvites = await fetchShopStaffInvitations('org-1', {
      client: mockDbClient,
      memberRole: 'owner',
    });
    assert.equal(ownerInvites.length, 2);
    assert.equal(ownerInvites[0].effectiveStatus, 'pending');
    assert.equal(ownerInvites[1].effectiveStatus, 'expired');
    assert.equal(ownerInvites[1].canCollectPayment, false);

    // Manager & Technician skip staff_invitations cleanly
    const mgrInvites = await fetchShopStaffInvitations('org-1', {
      client: mockDbClient,
      memberRole: 'manager',
    });
    assert.deepEqual(mgrInvites, []);

    // 3. RPC Mutation Wrappers
    const rpcCalls = [];
    const mockRpcClient = {
      rpc: async (fnName, args) => {
        rpcCalls.push({ fnName, args });
        if (fnName === 'rpc_invite_staff') {
          return { data: 'inv-created-1', error: null };
        }
        return { data: null, error: null };
      },
    };

    const invRes = await inviteShopStaff(
      'org-1',
      {
        name: 'Hasan Ali',
        mobileNumber: '+8801712-345678',
        targetRole: 'manager',
        canCollectPayment: true, // Forced false by client & DB for manager
        specializations: ['AC'],
      },
      mockRpcClient
    );
    assert.equal(invRes.invitationId, 'inv-created-1');
    assert.equal(rpcCalls[0].args.p_can_collect_payment, false);
    assert.equal(rpcCalls[0].args.p_specialization, null);
    assert.equal(rpcCalls[0].args.p_mobile_number, '01712345678');

    await cancelShopStaffInvitation('org-1', 'inv-1', 'Mistake', mockRpcClient);
    assert.equal(rpcCalls[1].fnName, 'rpc_cancel_staff_invitation');

    await assert.rejects(
      () => suspendShopStaff('org-1', 'mem-tech-1', '   ', mockRpcClient),
      (err) => err instanceof TechniciansApiError && err.code === 'REASON_REQUIRED'
    );

    await suspendShopStaff('org-1', 'mem-tech-1', 'On leave', mockRpcClient);
    assert.equal(rpcCalls[2].fnName, 'rpc_suspend_staff');

    await deactivateShopStaff('org-1', 'mem-tech-1', 'Left shop', mockRpcClient);
    assert.equal(rpcCalls[3].fnName, 'rpc_deactivate_staff');

    await reactivateShopStaff('org-1', 'mem-tech-1', 'Returned', mockRpcClient);
    assert.equal(rpcCalls[4].fnName, 'rpc_reactivate_staff');

    await updateShopStaffRole('org-1', 'mem-tech-1', 'manager', 'Promotion', mockRpcClient);
    assert.equal(rpcCalls[5].fnName, 'rpc_update_staff_role');

    await setTechnicianPaymentPermission(
      'org-1',
      'mem-tech-1',
      false,
      'Restrict temporary',
      mockRpcClient
    );
    assert.equal(rpcCalls[6].fnName, 'rpc_set_technician_payment_permission');

    // 4. Role-Aware UI Rendering in Live Mode (Owner vs Manager vs Technician) & No Mock Fallback
    const ownerRepo = {
      fetchShopStaffMembers: async () => staff,
      fetchShopStaffInvitations: async () => ownerInvites,
      inviteShopStaff: async () => invRes,
      cancelShopStaffInvitation: noop,
      suspendShopStaff: noop,
      reactivateShopStaff: noop,
      setTechnicianPaymentPermission: noop,
    };

    const ownerBnHtml = renderWithLocale(
      'bn',
      React.createElement(TechniciansPage, {
        serviceJobs: [],
        customers: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'মিরপুর সার্ভিস হাব',
          memberRole: 'owner',
          memberId: 'mem-owner-1',
        },
        repository: ownerRepo,
        onNavigateToJob: noop,
      })
    );
    assert.ok(ownerBnHtml.includes(bnMessages.techniciansModule.live.syncedBadge));
    assert.ok(ownerBnHtml.includes(bnMessages.techniciansModule.live.inviteButton));
    assert.ok(!ownerBnHtml.includes(MOCK_TECHNICIANS_DATA[0].name));

    const mgrEnHtml = renderWithLocale(
      'en',
      React.createElement(TechniciansPage, {
        serviceJobs: [],
        customers: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Mirpur Service Hub',
          memberRole: 'manager',
          memberId: 'mem-mgr-1',
        },
        repository: ownerRepo,
        onNavigateToJob: noop,
      })
    );
    assert.ok(!mgrEnHtml.includes(enMessages.techniciansModule.live.inviteButton));
    assert.ok(
      mgrEnHtml.includes(enMessages.techniciansModule.live.managerReadOnlyNotice)
    );

    const techEnHtml = renderWithLocale(
      'en',
      React.createElement(TechniciansPage, {
        serviceJobs: [],
        customers: [],
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Mirpur Service Hub',
          memberRole: 'technician',
          memberId: 'mem-tech-1',
        },
        repository: ownerRepo,
        onNavigateToJob: noop,
      })
    );
    assert.ok(
      techEnHtml.includes(enMessages.techniciansModule.live.technicianSelfNotice)
    );

    // Drawer in Manager live mode hides Suspend & Payment Permission toggle
    const mgrDrawerHtml = renderWithLocale(
      'en',
      React.createElement(TechnicianDetailsDrawer, {
        technician: techs[0],
        serviceJobs: [],
        customerMap: new Map(),
        isLiveMode: true,
        memberRole: 'manager',
        onClose: noop,
        onEditTechnician: noop,
        onToggleAccountStatus: noop,
        onTogglePaymentPermission: noop,
        onNavigateToJob: noop,
      })
    );
    assert.ok(
      mgrDrawerHtml.includes(enMessages.techniciansModule.live.ownerPaymentOnlyHint)
    );
    assert.ok(
      !mgrDrawerHtml.includes(
        enMessages.techniciansModule.drawer.restrictPermissionButton
      )
    );
    assert.ok(
      !mgrDrawerHtml.includes(enMessages.techniciansModule.drawer.suspendButton)
    );

    // Invite Modal in live mode shows OTP onboarding banner and Role selector
    const inviteModalHtml = renderWithLocale(
      'en',
      React.createElement(TechnicianFormModal, {
        open: true,
        onClose: noop,
        existingTechnicians: techs,
        isLiveMode: true,
        onSubmitTechnician: noop,
        onSubmitLiveInvite: async () => {},
      })
    );
    assert.ok(
      inviteModalHtml.includes(enMessages.techniciansModule.live.inviteModalTitle)
    );
    assert.ok(
      inviteModalHtml.includes(enMessages.techniciansModule.live.roleLockedHint)
    );
  } finally {
    await vite.close();
  }
});
