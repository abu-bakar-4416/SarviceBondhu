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

test('Service Jobs repository maps DB records, invokes RPCs accurately, handles errors, and renders live & role-aware UI', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const { I18nProvider } = await vite.ssrLoadModule('/src/i18n/I18nContext.tsx');
    const {
      addShopJobWorkNote,
      assignShopJobTechnicians,
      buildScheduledAtIso,
      createShopServiceJob,
      fetchShopServiceJobs,
      fetchShopTechniciansForJobs,
      formatDbJobNumber,
      mapSupabaseServiceJobError,
      resolveServiceJobsErrorMessage,
      ServiceJobsApiError,
      transitionShopJobStatus,
      updateShopServiceJob,
    } = await vite.ssrLoadModule(
      '/src/features/service-jobs/services/serviceJobsApi.ts'
    );
    const { localizeJobTimestampLabel } = await vite.ssrLoadModule(
      '/src/features/service-jobs/utils/serviceJobL10n.ts'
    );
    const { ServiceJobsPage } = await vite.ssrLoadModule(
      '/src/features/service-jobs/ServiceJobsPage.tsx'
    );
    const { JobDetailsDrawer } = await vite.ssrLoadModule(
      '/src/features/service-jobs/components/JobDetailsDrawer.tsx'
    );
    const { CreateServiceJobModal } = await vite.ssrLoadModule(
      '/src/features/service-jobs/components/CreateServiceJobModal.tsx'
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

    // 1. Formatting & error mappings
    assert.equal(formatDbJobNumber('JOB-0012'), '#JOB-0012');
    assert.equal(formatDbJobNumber('#JOB-0012'), '#JOB-0012');
    assert.equal(
      buildScheduledAtIso('2026-12-25', '14:30'),
      '2026-12-25T14:30:00+06:00'
    );
    assert.equal(
      buildScheduledAtIso('2026-12-25', ''),
      '2026-12-25T09:00:00+06:00'
    );

    const isoLocalizedEn = localizeJobTimestampLabel(
      '2026-12-24T04:15:00Z',
      (k) => k,
      'en'
    );
    assert.ok(isoLocalizedEn.includes('2026'));

    assert.equal(
      mapSupabaseServiceJobError({ code: '42501', message: 'Forbidden' }).code,
      'UNAUTHORIZED'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Cannot create job for an archived customer',
      }).code,
      'ARCHIVED_CUSTOMER'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Appliance does not belong to selected customer',
      }).code,
      'APPLIANCE_MISMATCH'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Assigned technician is inactive or suspended',
      }).code,
      'INACTIVE_TECHNICIAN'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Supporting technicians require a Primary Technician',
      }).code,
      'SUPPORTING_NEEDS_PRIMARY'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Completed job cannot be reopened',
      }).code,
      'TERMINAL_STATUS_IMMUTABLE'
    );
    assert.equal(
      mapSupabaseServiceJobError({
        code: '23514',
        message: 'Invalid transition requires workflow exception',
      }).code,
      'INVALID_TRANSITION'
    );
    assert.equal(
      mapSupabaseServiceJobError({ code: 'P0002', message: 'Not found' }).code,
      'NOT_FOUND'
    );
    assert.equal(
      mapSupabaseServiceJobError({ message: 'Failed to fetch' }).code,
      'NETWORK_ERROR'
    );

    assert.equal(
      resolveServiceJobsErrorMessage(
        new ServiceJobsApiError('ARCHIVED_CUSTOMER', 'archived'),
        (key) => {
          const parts = key.split('.');
          let cur = enMessages;
          for (const p of parts) cur = cur[p];
          return cur;
        }
      ),
      enMessages.serviceJobsModule.live.errors.archivedCustomer
    );

    // 2. fetchShopTechniciansForJobs maps active/suspended & RO Purifier -> Water Purifier
    const mockTechClient = {
      from: (table) => {
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [
              {
                id: 'mem-tech-1',
                user_id: 'user-tech-1',
                role: 'technician',
                display_name: 'Kamrul Hasan',
                specialization: ['AC', 'RO Purifier'],
                status: 'active',
                can_collect_payment: true,
              },
              {
                id: 'mem-tech-2',
                user_id: 'user-tech-2',
                role: 'technician',
                display_name: null,
                specialization: ['Refrigerator'],
                status: 'suspended',
                can_collect_payment: false,
              },
            ],
            error: null,
          });
        }
        if (table === 'users') {
          return makeQueryBuilder({
            data: [
              {
                id: 'user-tech-1',
                full_name: 'Kamrul Hasan',
                mobile_number: '01711112233',
              },
              {
                id: 'user-tech-2',
                full_name: 'Jamal Uddin',
                mobile_number: '01811112233',
              },
            ],
            error: null,
          });
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const fetchedTechs = await fetchShopTechniciansForJobs('org-1', {
      client: mockTechClient,
    });
    assert.equal(fetchedTechs.length, 2);
    assert.deepEqual(fetchedTechs[0].specializations, ['AC', 'Water Purifier']);
    assert.equal(fetchedTechs[0].accountStatus, 'Active');
    assert.equal(fetchedTechs[1].name, 'Jamal Uddin');
    assert.equal(fetchedTechs[1].accountStatus, 'Suspended');

    // 3. fetchShopServiceJobs full relational hydration + Technician exclusion
    const makeJobFetchClient = () => ({
      from: (table) => {
        if (table === 'service_jobs') {
          return makeQueryBuilder({
            data: [
              {
                id: 'job-2',
                organization_id: 'org-1',
                job_number: 'JOB-0002',
                customer_id: 'cust-1',
                appliance_id: 'app-1',
                follow_up_of_job_id: 'job-1',
                service_type: 'Repair',
                issue_description: 'Cooling weak after gas top-up',
                priority: 'urgent',
                status: 'In Progress',
                previous_status: null,
                status_reason_code: null,
                status_reason_note: null,
                scheduled_at: '2026-12-26T04:30:00Z',
                started_at: '2026-12-26T04:45:00Z',
                completed_at: null,
                cancelled_at: null,
                created_by_member_id: 'mem-owner',
                status_changed_by_member_id: 'mem-tech-1',
                created_at: '2026-12-25T06:00:00Z',
                updated_at: '2026-12-26T04:45:00Z',
              },
              {
                id: 'job-1',
                organization_id: 'org-1',
                job_number: 'JOB-0001',
                customer_id: 'cust-1',
                appliance_id: 'app-1',
                follow_up_of_job_id: null,
                service_type: 'Regular Servicing',
                issue_description: 'Annual AC servicing',
                priority: 'normal',
                status: 'Completed',
                previous_status: null,
                status_reason_code: null,
                status_reason_note: null,
                scheduled_at: '2026-12-20T05:00:00Z',
                started_at: '2026-12-20T05:10:00Z',
                completed_at: '2026-12-20T07:00:00Z',
                cancelled_at: null,
                created_by_member_id: 'mem-owner',
                status_changed_by_member_id: 'mem-owner',
                created_at: '2026-12-19T05:00:00Z',
                updated_at: '2026-12-20T07:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'job_technicians') {
          return makeQueryBuilder({
            data: [
              {
                id: 'jt-1',
                job_id: 'job-2',
                member_id: 'mem-tech-1',
                assignment_role: 'primary',
                assigned_by_member_id: 'mem-owner',
                assigned_at: '2026-12-25T06:05:00Z',
              },
              {
                id: 'jt-2',
                job_id: 'job-2',
                member_id: 'mem-tech-2',
                assignment_role: 'supporting',
                assigned_by_member_id: 'mem-owner',
                assigned_at: '2026-12-25T06:05:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'job_status_history') {
          return makeQueryBuilder({
            data: [
              {
                id: 1,
                job_id: 'job-2',
                from_status: null,
                to_status: 'Assigned',
                reason_code: null,
                reason_note: null,
                is_workflow_exception: false,
                changed_by_member_id: 'mem-owner',
                created_at: '2026-12-25T06:00:00Z',
              },
              {
                id: 2,
                job_id: 'job-2',
                from_status: 'Assigned',
                to_status: 'In Progress',
                reason_code: null,
                reason_note: null,
                is_workflow_exception: false,
                changed_by_member_id: 'mem-tech-1',
                created_at: '2026-12-26T04:45:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'job_work_notes') {
          return makeQueryBuilder({
            data: [
              {
                id: 10,
                job_id: 'job-2',
                author_member_id: 'mem-tech-1',
                note: 'Checked indoor evaporator pressure.',
                created_at: '2026-12-26T05:00:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'organization_members') {
          return makeQueryBuilder({
            data: [
              {
                id: 'mem-owner',
                user_id: 'user-owner',
                role: 'owner',
                display_name: 'Rafiq Owner',
              },
              {
                id: 'mem-tech-1',
                user_id: 'user-tech-1',
                role: 'technician',
                display_name: 'Kamrul Hasan',
              },
              {
                id: 'mem-tech-2',
                user_id: 'user-tech-2',
                role: 'technician',
                display_name: 'Jamal Uddin',
              },
            ],
            error: null,
          });
        }
        if (table === 'users') {
          return makeQueryBuilder({ data: [], error: null });
        }
        if (table === 'job_technician_history') {
          return makeQueryBuilder({
            data: [
              {
                id: 5,
                job_id: 'job-2',
                member_id: 'mem-tech-1',
                action: 'assigned',
                previous_role: null,
                new_role: 'primary',
                reason: null,
                actor_member_id: 'mem-owner',
                created_at: '2026-12-25T06:05:00Z',
              },
            ],
            error: null,
          });
        }
        if (table === 'v_job_financial_summary') {
          return makeQueryBuilder({
            data: [
              {
                job_id: 'job-2',
                effective_final_bill: null,
                net_paid: 0,
                due_amount: 0,
                job_payment_status: 'Unbilled',
              },
              {
                job_id: 'job-1',
                effective_final_bill: 2500,
                net_paid: 1500,
                due_amount: 1000,
                job_payment_status: 'Partial',
              },
            ],
            error: null,
          });
        }
        throw new Error(`Unexpected table ${table}`);
      },
    });

    const ownerJobs = await fetchShopServiceJobs('org-1', {
      client: makeJobFetchClient(),
      memberRole: 'owner',
    });
    assert.equal(ownerJobs.length, 2);
    assert.equal(ownerJobs[0].jobNumber, '#JOB-0002');
    assert.equal(ownerJobs[0].followUpOfJobNumber, '#JOB-0001');
    assert.equal(ownerJobs[0].priority, 'Urgent');
    assert.equal(ownerJobs[0].scheduledDate, '2026-12-26');
    assert.equal(ownerJobs[0].scheduledTime, '10:30');
    assert.equal(ownerJobs[0].primaryTechnicianId, 'mem-tech-1');
    assert.deepEqual(ownerJobs[0].supportingTechnicianIds, ['mem-tech-2']);
    assert.equal(ownerJobs[0].workNotes[0].authorRole, 'Primary Technician');
    assert.equal(ownerJobs[0].assignmentHistory.length, 1);
    assert.equal(ownerJobs[1].billAmount, 2500);
    assert.equal(ownerJobs[1].paidAmount, 1500);
    assert.equal(ownerJobs[1].paymentStatus, 'Partial');

    const techJobs = await fetchShopServiceJobs('org-1', {
      client: makeJobFetchClient(),
      memberRole: 'technician',
    });
    assert.equal(techJobs[1].billAmount, 0);
    assert.equal(techJobs[1].paidAmount, 0);
    assert.equal(techJobs[0].assignmentHistory.length, 0);

    // 4. RPC call contracts
    const rpcCalls = [];
    const mockRpcClient = {
      rpc: async (fnName, args) => {
        rpcCalls.push({ fnName, args });
        if (fnName === 'rpc_create_service_job') {
          return {
            data: [
              {
                job_id: 'job-new-1',
                job_number: 'JOB-0010',
                status: 'Assigned',
              },
            ],
            error: null,
          };
        }
        if (fnName === 'rpc_add_job_work_note') {
          return { data: 99, error: null };
        }
        if (fnName === 'rpc_update_service_job') {
          return { data: 'job-new-1', error: null };
        }
        if (fnName === 'rpc_transition_job_status') {
          return {
            data: [
              {
                job_id: 'job-new-1',
                old_status: 'Assigned',
                new_status: 'In Progress',
              },
            ],
            error: null,
          };
        }
        if (fnName === 'rpc_assign_or_replace_technicians') {
          return {
            data: [
              {
                job_id: 'job-new-1',
                new_job_status: 'Assigned',
                primary_member_id: 'mem-tech-1',
                supporting_count: 1,
              },
            ],
            error: null,
          };
        }
        return { data: null, error: null };
      },
    };

    const createdJob = await createShopServiceJob(
      'org-1',
      {
        customerId: 'cust-1',
        applianceId: 'app-1',
        serviceType: 'Repair',
        issueSummary: 'Leak in outdoor valve',
        priority: 'Urgent',
        scheduledDate: '2026-12-27',
        scheduledTime: '11:00',
        primaryTechnicianId: 'mem-tech-1',
        supportingTechnicianIds: ['mem-tech-2'],
        estimatedCharge: '',
        notes: 'Bring flare nut',
        followUpOfJobId: 'job-1',
      },
      mockRpcClient
    );
    assert.equal(createdJob.jobNumber, '#JOB-0010');
    assert.equal(rpcCalls[0].fnName, 'rpc_create_service_job');
    assert.equal(rpcCalls[0].args.p_primary_technician_member_id, 'mem-tech-1');
    assert.deepEqual(rpcCalls[0].args.p_supporting_technician_ids, ['mem-tech-2']);
    assert.equal(rpcCalls[1].fnName, 'rpc_add_job_work_note');
    assert.equal(rpcCalls[1].args.p_note, 'Bring flare nut');

    await updateShopServiceJob(
      'org-1',
      'job-new-1',
      {
        serviceType: 'Checkup',
        issueSummary: 'Updated description',
        priority: 'Normal',
        scheduledDate: '2026-12-28',
        scheduledTime: '15:00',
      },
      mockRpcClient
    );
    assert.equal(rpcCalls[2].fnName, 'rpc_update_service_job');

    const statusRes = await transitionShopJobStatus(
      'org-1',
      'job-new-1',
      'In Progress',
      { isWorkflowException: false },
      mockRpcClient
    );
    assert.equal(statusRes.newStatus, 'In Progress');
    assert.equal(rpcCalls[3].args.p_new_status, 'In Progress');

    await assignShopJobTechnicians(
      'org-1',
      'job-new-1',
      'mem-tech-1',
      ['mem-tech-2', 'mem-tech-1'],
      'Shift coverage',
      mockRpcClient
    );
    assert.deepEqual(rpcCalls[4].args.p_supporting_technician_ids, ['mem-tech-2']);

    await assert.rejects(
      () =>
        assignShopJobTechnicians(
          'org-1',
          'job-new-1',
          null,
          ['mem-tech-2'],
          undefined,
          mockRpcClient
        ),
      (err) =>
        err instanceof ServiceJobsApiError &&
        err.code === 'SUPPORTING_NEEDS_PRIMARY'
    );

    const noteId = await addShopJobWorkNote(
      'org-1',
      'job-new-1',
      'Valve tightened',
      mockRpcClient
    );
    assert.equal(noteId, 99);

    // 5. Render ServiceJobsPage in live mode (Owner vs Technician) and empty states
    const ownerLiveHtmlBn = renderWithLocale(
      'bn',
      React.createElement(ServiceJobsPage, {
        jobs: [ownerJobs[0]],
        customers: [
          { ...MOCK_CUSTOMERS_DATA[0], id: 'cust-1' },
        ],
        appliances: [
          { ...MOCK_APPLIANCES_DATA[0], id: 'app-1', customerId: 'cust-1' },
        ],
        technicians: fetchedTechs,
        liveContext: {
          organizationId: 'org-1',
          shopName: 'ঢাকা কুলিং কেয়ার',
          memberRole: 'owner',
          memberId: 'mem-owner',
        },
        externalLiveState: {
          isLoading: false,
          error: null,
          onRefresh: noop,
        },
        liveNotice: {
          kind: 'created',
          jobNumber: '#JOB-0002',
          status: 'In Progress',
        },
        onNewJobClick: noop,
        onCreateFollowUpJob: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(ownerLiveHtmlBn.includes(bnMessages.serviceJobsModule.live.syncedBadge));
    assert.ok(ownerLiveHtmlBn.includes('ঢাকা কুলিং কেয়ার'));
    assert.ok(ownerLiveHtmlBn.includes('#JOB-0002'));
    assert.ok(ownerLiveHtmlBn.includes(bnMessages.serviceJobsModule.header.newJobButton));
    assert.ok(!ownerLiveHtmlBn.includes(bnMessages.serviceJobsModule.header.demoBadge));

    // Technician view hides + New Job and financial columns
    const techLiveHtmlEn = renderWithLocale(
      'en',
      React.createElement(ServiceJobsPage, {
        jobs: [techJobs[0]],
        customers: [
          { ...MOCK_CUSTOMERS_DATA[0], id: 'cust-1' },
        ],
        appliances: [
          { ...MOCK_APPLIANCES_DATA[0], id: 'app-1', customerId: 'cust-1' },
        ],
        technicians: fetchedTechs,
        liveContext: {
          organizationId: 'org-1',
          shopName: 'Dhaka Cooling Care',
          memberRole: 'technician',
          memberId: 'mem-tech-2',
        },
        externalLiveState: {
          isLoading: false,
          error: null,
          onRefresh: noop,
        },
        onNewJobClick: noop,
        onCreateFollowUpJob: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
      })
    );
    assert.ok(!techLiveHtmlEn.includes(enMessages.serviceJobsModule.header.newJobButton));
    assert.ok(
      techLiveHtmlEn.includes(
        enMessages.serviceJobsModule.live.technicianCreateRestricted
      )
    );
    assert.ok(!techLiveHtmlEn.includes(enMessages.serviceJobsModule.filters.paymentStatusLabel));

    // Supporting technician drawer restricts status change & financials but allows work note
    const supportingDrawerHtml = renderWithLocale(
      'en',
      React.createElement(JobDetailsDrawer, {
        job: techJobs[0],
        customer: { ...MOCK_CUSTOMERS_DATA[0], id: 'cust-1' },
        appliance: { ...MOCK_APPLIANCES_DATA[0], id: 'app-1', customerId: 'cust-1' },
        technicians: fetchedTechs,
        isLiveMode: true,
        memberRole: 'technician',
        currentMemberId: 'mem-tech-2',
        onClose: noop,
        onNavigateToCustomer: noop,
        onNavigateToAppliance: noop,
        onUpdateStatus: noop,
        onUpdateAssignment: noop,
        onAddWorkNote: noop,
        onCreateFollowUpJob: noop,
      })
    );
    assert.ok(
      supportingDrawerHtml.includes(
        enMessages.serviceJobsModule.live.supportingStatusRestricted
      )
    );
    assert.ok(
      supportingDrawerHtml.includes(
        enMessages.serviceJobsModule.live.technicianBillingRestricted
      )
    );
    assert.ok(
      supportingDrawerHtml.includes(
        enMessages.serviceJobsModule.drawer.addNoteButton
      )
    );

    // CreateServiceJobModal in live mode hides estimatedCharge & shows billHandledLaterHint
    const createLiveModalHtml = renderWithLocale(
      'bn',
      React.createElement(CreateServiceJobModal, {
        open: true,
        onClose: noop,
        customers: MOCK_CUSTOMERS_DATA,
        appliances: MOCK_APPLIANCES_DATA,
        technicians: fetchedTechs,
        isLiveMode: true,
        liveShopName: 'ঢাকা কুলিং কেয়ার',
        onQuickAddCustomer: () => MOCK_CUSTOMERS_DATA[0],
        onQuickAddAppliance: () => MOCK_APPLIANCES_DATA[0],
        onCreateJob: noop,
      })
    );
    assert.ok(
      createLiveModalHtml.includes(
        bnMessages.serviceJobsModule.live.billHandledLaterHint
      )
    );
    assert.ok(
      !createLiveModalHtml.includes(
        bnMessages.serviceJobsModule.createModal.estimatedChargeLabel
      )
    );
  } finally {
    await vite.close();
  }
});
