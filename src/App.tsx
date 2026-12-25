import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { useI18n } from './i18n';
import { formatBDT } from './utils/formatters';
import { AuthPortal, useAuth } from './features/auth';
import {
  ALL_NAV_ITEMS,
  AppShell,
  type NavRouteId,
} from './components/layout';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './components/ui';
import {
  AppliancesPage,
  createShopAppliance,
  DEMO_REFERENCE_DATE,
  deriveApplianceDisplayCode,
  fetchShopAppliances,
  getDhakaTodayIso,
  MOCK_APPLIANCES_DATA,
  resolveAppliancesErrorMessage,
} from './features/appliances';
import type {
  ApplianceRecord,
  ApplianceType,
} from './features/appliances/types/appliance.types';
import {
  createShopCustomer,
  CustomersPage,
  deriveCustomerDisplayCode,
  fetchShopCustomers,
  MOCK_CUSTOMERS_DATA,
  resolveCustomersErrorMessage,
  type CustomerRecord,
} from './features/customers';
import {
  BillingPage,
  MOCK_PAYMENTS_DATA,
  type PaymentRecord,
  type RecordPaymentFormValues,
} from './features/billing';
import { ServiceHistoryPage } from './features/service-history';
import {
  fetchLiveOrganizationProfile,
  INITIAL_BUSINESS_PROFILE,
  MOCK_MANAGEMENT_USERS,
  MOCK_SUPPORT_ACCESS_REQUEST,
  SettingsPage,
  type BusinessProfileData,
  type LiveOrganizationProfile,
  type ShopStaffMember,
  type SupportAccessRequest,
  type SupportAccessStatus,
} from './features/settings';
import { DashboardPage } from './features/dashboard';
import {
  MOCK_TECHNICIANS_DATA,
  TechniciansPage,
  type TechnicianRecord,
} from './features/technicians';
import {
  CreateServiceJobModal,
  createShopServiceJob,
  derivePaymentStatus,
  fetchShopServiceJobs,
  fetchShopTechniciansForJobs,
  MOCK_SERVICE_JOBS_DATA,
  resolveServiceJobsErrorMessage,
  ServiceJobsPage,
  type CancelReasonCode,
  type CreateJobPrefill,
  type CreateServiceJobFormValues,
  type JobAssignmentHistoryEntry,
  type OnHoldReasonCode,
  type SelectableTechnician,
  type ServiceJobRecord,
  type ServiceJobStatus,
  type ServiceJobsLiveNotice,
} from './features/service-jobs';

export function App() {
  const { t } = useI18n();
  const { workspaceMode, activeShop, refreshSessionAndShops } = useAuth();
  const [activeRoute, setActiveRoute] = useState<NavRouteId>('dashboard');

  const isLiveMode = workspaceMode === 'live' && Boolean(activeShop);
  const liveContext = isLiveMode && activeShop
    ? {
        organizationId: activeShop.organization_id,
        shopName: activeShop.shop_name,
        memberRole: activeShop.member_role,
        memberId: activeShop.member_id,
      }
    : null;

  // Shared live customers list synchronized across Customers, Appliances, and Service Jobs
  const [liveCustomers, setLiveCustomers] = useState<CustomerRecord[]>([]);
  const [liveCustomersLoading, setLiveCustomersLoading] = useState(false);
  const [liveCustomersError, setLiveCustomersError] = useState<string | null>(
    null
  );
  const liveCustomersSeqRef = useRef(0);

  // Shared live service jobs, appliances, and technicians synchronized in live mode
  const [liveServiceJobs, setLiveServiceJobs] = useState<ServiceJobRecord[]>(
    []
  );
  const [liveAppliances, setLiveAppliances] = useState<ApplianceRecord[]>([]);
  const [liveTechnicians, setLiveTechnicians] = useState<
    SelectableTechnician[]
  >([]);
  const [liveServiceJobsLoading, setLiveServiceJobsLoading] = useState(false);
  const [liveServiceJobsError, setLiveServiceJobsError] = useState<
    string | null
  >(null);
  const liveJobsSeqRef = useRef(0);

  const [liveBusinessProfile, setLiveBusinessProfile] =
    useState<LiveOrganizationProfile | null>(null);
  const liveProfileSeqRef = useRef(0);
  const tRef = useRef(t);
  tRef.current = t;

  const liveOrgId = activeShop?.organization_id ?? null;
  const liveMemberRole = activeShop?.member_role;

  const loadLiveBusinessProfile = useCallback(async () => {
    if (!isLiveMode || !liveOrgId) return;
    const seq = ++liveProfileSeqRef.current;
    try {
      const profile = await fetchLiveOrganizationProfile(liveOrgId);
      if (seq !== liveProfileSeqRef.current) return;
      setLiveBusinessProfile(profile);
    } catch {
      if (seq !== liveProfileSeqRef.current) return;
      setLiveBusinessProfile(null);
    }
  }, [isLiveMode, liveOrgId]);

  const handleLiveBusinessProfileUpdated = useCallback(async () => {
    await Promise.all([loadLiveBusinessProfile(), refreshSessionAndShops()]);
  }, [loadLiveBusinessProfile, refreshSessionAndShops]);

  const loadLiveCustomers = useCallback(async () => {
    if (!isLiveMode || !liveOrgId) return;
    const seq = ++liveCustomersSeqRef.current;
    setLiveCustomersLoading(true);
    setLiveCustomersError(null);
    try {
      const records = await fetchShopCustomers(liveOrgId, {
        memberRole: liveMemberRole,
      });
      if (seq !== liveCustomersSeqRef.current) return;
      setLiveCustomers(records);
    } catch (err) {
      if (seq !== liveCustomersSeqRef.current) return;
      setLiveCustomers([]);
      setLiveCustomersError(resolveCustomersErrorMessage(err, tRef.current));
    } finally {
      if (seq === liveCustomersSeqRef.current) {
        setLiveCustomersLoading(false);
      }
    }
  }, [isLiveMode, liveMemberRole, liveOrgId]);

  const loadLiveServiceJobsWorkspace = useCallback(async () => {
    if (!isLiveMode || !liveOrgId) return;
    const seq = ++liveJobsSeqRef.current;
    setLiveServiceJobsLoading(true);
    setLiveServiceJobsError(null);
    try {
      const [jobsData, appliancesData, techniciansData] = await Promise.all([
        fetchShopServiceJobs(liveOrgId, {
          memberRole: liveMemberRole,
        }),
        fetchShopAppliances(liveOrgId, {
          memberRole: liveMemberRole,
        }),
        fetchShopTechniciansForJobs(liveOrgId),
      ]);
      if (seq !== liveJobsSeqRef.current) return;
      setLiveServiceJobs(jobsData);
      setLiveAppliances(appliancesData);
      setLiveTechnicians(techniciansData);
    } catch (err) {
      if (seq !== liveJobsSeqRef.current) return;
      setLiveServiceJobs([]);
      setLiveAppliances([]);
      setLiveTechnicians([]);
      setLiveServiceJobsError(
        resolveServiceJobsErrorMessage(err, tRef.current)
      );
    } finally {
      if (seq === liveJobsSeqRef.current) {
        setLiveServiceJobsLoading(false);
      }
    }
  }, [isLiveMode, liveMemberRole, liveOrgId]);

  const refreshLiveJobsAndRelated = useCallback(async () => {
    await Promise.all([loadLiveServiceJobsWorkspace(), loadLiveCustomers()]);
  }, [loadLiveCustomers, loadLiveServiceJobsWorkspace]);

  useEffect(() => {
    if (!isLiveMode || !activeShop?.organization_id) {
      setLiveCustomers([]);
      setLiveCustomersLoading(false);
      setLiveCustomersError(null);
      setLiveServiceJobs([]);
      setLiveAppliances([]);
      setLiveTechnicians([]);
      setLiveServiceJobsLoading(false);
      setLiveServiceJobsError(null);
      setLiveBusinessProfile(null);
      setJobsLiveNotice(null);
      return;
    }
    void loadLiveCustomers();
    void loadLiveServiceJobsWorkspace();
    void loadLiveBusinessProfile();
  }, [
    activeShop?.organization_id,
    isLiveMode,
    loadLiveBusinessProfile,
    loadLiveCustomers,
    loadLiveServiceJobsWorkspace,
  ]);

  // Shared in-memory demo entities so Customers, Appliances, and Service Jobs stay synchronized
  const [customers, setCustomers] =
    useState<CustomerRecord[]>(MOCK_CUSTOMERS_DATA);
  const [appliances, setAppliances] =
    useState<ApplianceRecord[]>(MOCK_APPLIANCES_DATA);
  const [serviceJobs, setServiceJobs] =
    useState<ServiceJobRecord[]>(MOCK_SERVICE_JOBS_DATA);
  const [technicians, setTechnicians] =
    useState<TechnicianRecord[]>(MOCK_TECHNICIANS_DATA);
  const [payments, setPayments] =
    useState<PaymentRecord[]>(MOCK_PAYMENTS_DATA);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileData>(
    INITIAL_BUSINESS_PROFILE
  );
  const [managementUsers, setManagementUsers] = useState<ShopStaffMember[]>(
    MOCK_MANAGEMENT_USERS
  );
  const [supportRequest, setSupportRequest] = useState<SupportAccessRequest>(
    MOCK_SUPPORT_ACCESS_REQUEST
  );

  const [newJobModalOpen, setNewJobModalOpen] = useState(false);
  const [newJobPrefill, setNewJobPrefill] = useState<CreateJobPrefill | null>(
    null
  );
  const [jobsDemoNotice, setJobsDemoNotice] = useState<string | null>(null);
  const [jobsLiveNotice, setJobsLiveNotice] =
    useState<ServiceJobsLiveNotice | null>(null);
  const [billingDemoNotice, setBillingDemoNotice] = useState<string | null>(
    null
  );

  const [linkedCustomerId, setLinkedCustomerId] = useState<string | null>(null);
  const [linkedApplianceId, setLinkedApplianceId] = useState<string | null>(
    null
  );
  const [linkedJobId, setLinkedJobId] = useState<string | null>(null);

  const currentSection =
    ALL_NAV_ITEMS.find((item) => item.id === activeRoute) ?? ALL_NAV_ITEMS[0];

  const handleOpenCreateJob = (prefill: CreateJobPrefill | null = null) => {
    if (isLiveMode && activeShop?.member_role === 'technician') {
      return;
    }
    if (isLiveMode) {
      void refreshLiveJobsAndRelated();
    }
    setNewJobPrefill(prefill);
    setNewJobModalOpen(true);
  };

  const handleNavigateToCustomer = (customerId: string) => {
    setLinkedCustomerId(customerId);
    setActiveRoute('customers');
  };

  const handleNavigateToAppliance = (applianceId: string) => {
    setLinkedApplianceId(applianceId);
    setActiveRoute('appliances');
  };

  const handleNavigateToJob = (jobId: string) => {
    setLinkedJobId(jobId);
    setActiveRoute('jobs');
  };

  const handleQuickAddCustomer = async (payload: {
    name: string;
    phone: string;
    area: string;
    address: string;
  }): Promise<CustomerRecord> => {
    if (isLiveMode && activeShop) {
      try {
        const result = await createShopCustomer(activeShop.organization_id, {
          name: payload.name,
          phone: payload.phone,
          alternativePhone: '',
          address: payload.address,
          area: payload.area,
          notes: '',
        });
        await loadLiveCustomers();
        return {
          id: result.customerId,
          customerCode: deriveCustomerDisplayCode(result.customerId),
          name: payload.name,
          phone: payload.phone,
          address: payload.address,
          area: payload.area,
          status: 'Active',
          isNewThisMonth: true,
          totalJobs: 0,
          outstandingDue: 0,
          lastServiceDate: 'Not serviced yet',
          appliances: [],
          recentHistory: [],
        };
      } catch (err) {
        throw new Error(resolveCustomersErrorMessage(err, t));
      }
    }

    const nextNumber = 101 + customers.length;
    const newCustomer: CustomerRecord = {
      id: `cust-demo-${Date.now()}`,
      customerCode: `CUST-${nextNumber}`,
      name: payload.name,
      phone: payload.phone,
      address: payload.address,
      area: payload.area,
      status: 'Active',
      isNewThisMonth: true,
      totalJobs: 0,
      outstandingDue: 0,
      lastServiceDate: 'Not serviced yet',
      appliances: [],
      recentHistory: [],
    };
    setCustomers((prev) => [newCustomer, ...prev]);
    return newCustomer;
  };

  const handleQuickAddAppliance = async (payload: {
    customerId: string;
    applianceType: ApplianceType;
    brand: string;
    model: string;
    serialNumber: string;
    installationAddress: string;
  }): Promise<ApplianceRecord> => {
    if (isLiveMode && activeShop) {
      const todayIso = getDhakaTodayIso();
      try {
        const applianceId = await createShopAppliance(
          activeShop.organization_id,
          {
            customerId: payload.customerId,
            applianceType: payload.applianceType,
            brand: payload.brand,
            model: payload.model,
            serialNumber: payload.serialNumber,
            purchaseDate: todayIso,
            installationDate: todayIso,
            warrantyStartDate: '',
            warrantyExpiryDate: '',
            installationAddress: payload.installationAddress,
            notes: '',
          }
        );
        await refreshLiveJobsAndRelated();
        return {
          id: applianceId,
          applianceCode: deriveApplianceDisplayCode(applianceId),
          customerId: payload.customerId,
          applianceType: payload.applianceType,
          brand: payload.brand,
          model: payload.model,
          serialNumber: payload.serialNumber || undefined,
          purchaseDate: todayIso,
          installationDate: todayIso,
          installationAddress: payload.installationAddress,
          serviceHistory: [],
        };
      } catch (err) {
        throw new Error(resolveAppliancesErrorMessage(err, t));
      }
    }

    const nextNumber = 101 + appliances.length;
    const newAppliance: ApplianceRecord = {
      id: `app-demo-${Date.now()}`,
      applianceCode: `APP-${nextNumber}`,
      customerId: payload.customerId,
      applianceType: payload.applianceType,
      brand: payload.brand,
      model: payload.model,
      serialNumber: payload.serialNumber || undefined,
      purchaseDate: DEMO_REFERENCE_DATE,
      installationDate: DEMO_REFERENCE_DATE,
      installationAddress: payload.installationAddress,
      serviceHistory: [],
    };
    setAppliances((prev) => [newAppliance, ...prev]);
    return newAppliance;
  };

  const handleCreateJob = async (values: CreateServiceJobFormValues) => {
    if (isLiveMode && activeShop) {
      try {
        const created = await createShopServiceJob(
          activeShop.organization_id,
          values
        );
        await refreshLiveJobsAndRelated();
        setJobsLiveNotice({
          kind: 'created',
          jobNumber: created.jobNumber,
          status: created.status,
        });
        return;
      } catch (err) {
        throw new Error(resolveServiceJobsErrorMessage(err, t));
      }
    }
    const nextJobSeq = 1049 + (serviceJobs.length - MOCK_SERVICE_JOBS_DATA.length);
    const jobNumber = `#JOB-${nextJobSeq}`;
    const hasPrimary = Boolean(values.primaryTechnicianId);
    const initialStatus: ServiceJobStatus = hasPrimary ? 'Assigned' : 'Pending';
    const billAmount = values.estimatedCharge
      ? Math.max(0, Math.round(Number(values.estimatedCharge)))
      : 0;
    const nowLabel = '24 Dec 2026, Just now';

    const assignmentHistory: JobAssignmentHistoryEntry[] = [];
    if (values.primaryTechnicianId) {
      const primaryTech = technicians.find(
        (t) => t.id === values.primaryTechnicianId
      );
      if (primaryTech) {
        assignmentHistory.push({
          id: `ah-${Date.now()}-p`,
          technicianId: primaryTech.id,
          technicianName: primaryTech.name,
          role: 'Primary',
          action: 'Assigned',
          changedBy: 'Shop Owner',
          changedAt: nowLabel,
        });
      }
      values.supportingTechnicianIds.forEach((supId, idx) => {
        const supTech = technicians.find((t) => t.id === supId);
        if (supTech) {
          assignmentHistory.push({
            id: `ah-${Date.now()}-s-${idx}`,
            technicianId: supTech.id,
            technicianName: supTech.name,
            role: 'Supporting',
            action: 'Assigned',
            changedBy: 'Shop Owner',
            changedAt: nowLabel,
          });
        }
      });
    }

    const newJob: ServiceJobRecord = {
      id: `job-demo-${Date.now()}`,
      jobNumber,
      customerId: values.customerId,
      applianceId: values.applianceId,
      serviceType: values.serviceType,
      issueSummary: values.issueSummary,
      priority: values.priority,
      scheduledDate: values.scheduledDate,
      scheduledTime: values.scheduledTime,
      status: initialStatus,
      primaryTechnicianId: values.primaryTechnicianId || null,
      supportingTechnicianIds: values.supportingTechnicianIds,
      billAmount,
      paidAmount: 0,
      paymentStatus: derivePaymentStatus(billAmount, 0),
      notes: values.notes || undefined,
      followUpOfJobId: values.followUpOfJobId,
      followUpOfJobNumber: values.followUpOfJobNumber,
      createdAt: nowLabel,
      statusHistory: [
        {
          id: `sh-${Date.now()}`,
          fromStatus: null,
          toStatus: initialStatus,
          changedBy: 'Shop Owner',
          changedAt: nowLabel,
        },
      ],
      assignmentHistory,
      workNotes: [],
    };

    setServiceJobs((prev) => [newJob, ...prev]);
    setJobsDemoNotice(
      `Demo service job ${newJob.jobNumber} (${initialStatus}) created in local in-memory state.`
    );
    setActiveRoute('jobs');
  };

  const handleUpdateJobStatus = (
    jobId: string,
    nextStatus: ServiceJobStatus,
    options?: {
      reasonCode?: OnHoldReasonCode | CancelReasonCode;
      note?: string;
      isWorkflowException?: boolean;
    }
  ) => {
    const nowLabel = '24 Dec 2026, Just now';
    let updatedNumber = '';

    setServiceJobs((prev) =>
      prev.map((job) => {
        if (job.id !== jobId) return job;
        updatedNumber = job.jobNumber;

        const previousActiveStatus =
          nextStatus === 'On Hold' &&
          job.status !== 'On Hold' &&
          job.status !== 'Completed' &&
          job.status !== 'Cancelled'
            ? job.status
            : job.previousStatus;

        return {
          ...job,
          status: nextStatus,
          previousStatus:
            nextStatus === 'On Hold' ? previousActiveStatus : undefined,
          statusReasonCode:
            nextStatus === 'On Hold' || nextStatus === 'Cancelled'
              ? options?.reasonCode
              : undefined,
          statusReasonNote:
            nextStatus === 'On Hold' || nextStatus === 'Cancelled'
              ? options?.note
              : undefined,
          statusHistory: [
            ...job.statusHistory,
            {
              id: `sh-${Date.now()}`,
              fromStatus: job.status,
              toStatus: nextStatus,
              changedBy: 'Shop Owner',
              changedAt: nowLabel,
              reasonCode: options?.reasonCode,
              note: options?.note,
              isWorkflowException: options?.isWorkflowException,
            },
          ],
        };
      })
    );

    if (updatedNumber) {
      setJobsDemoNotice(
        `${updatedNumber} status updated to "${nextStatus}" in local demo state.`
      );
    }
  };

  const handleUpdateJobAssignment = (
    jobId: string,
    primaryTechnicianId: string | null,
    supportingTechnicianIds: string[]
  ) => {
    const nowLabel = '24 Dec 2026, Just now';
    let updatedNumber = '';

    setServiceJobs((prev) =>
      prev.map((job) => {
        if (job.id !== jobId) return job;
        updatedNumber = job.jobNumber;

        const nextEntries: JobAssignmentHistoryEntry[] = [];
        const techName = (id: string) =>
          technicians.find((t) => t.id === id)?.name ?? id;

        if (job.primaryTechnicianId && job.primaryTechnicianId !== primaryTechnicianId) {
          nextEntries.push({
            id: `ah-${Date.now()}-oldp`,
            technicianId: job.primaryTechnicianId,
            technicianName: techName(job.primaryTechnicianId),
            role: 'Primary',
            action: supportingTechnicianIds.includes(job.primaryTechnicianId)
              ? 'Demoted to Supporting'
              : 'Unassigned',
            changedBy: 'Shop Owner',
            changedAt: nowLabel,
          });
        }

        if (primaryTechnicianId && primaryTechnicianId !== job.primaryTechnicianId) {
          const wasSupporting = job.supportingTechnicianIds.includes(
            primaryTechnicianId
          );
          nextEntries.push({
            id: `ah-${Date.now()}-newp`,
            technicianId: primaryTechnicianId,
            technicianName: techName(primaryTechnicianId),
            role: 'Primary',
            action: wasSupporting ? 'Promoted to Primary' : 'Assigned',
            changedBy: 'Shop Owner',
            changedAt: nowLabel,
          });
        }

        supportingTechnicianIds.forEach((id, idx) => {
          if (
            !job.supportingTechnicianIds.includes(id) &&
            id !== job.primaryTechnicianId
          ) {
            nextEntries.push({
              id: `ah-${Date.now()}-add-${idx}`,
              technicianId: id,
              technicianName: techName(id),
              role: 'Supporting',
              action: 'Assigned',
              changedBy: 'Shop Owner',
              changedAt: nowLabel,
            });
          }
        });

        let nextStatus = job.status;
        const nextStatusHistory = [...job.statusHistory];
        if (!primaryTechnicianId && job.status !== 'Pending') {
          nextStatus = 'Pending';
          nextStatusHistory.push({
            id: `sh-${Date.now()}-unassign`,
            fromStatus: job.status,
            toStatus: 'Pending',
            changedBy: 'Shop Owner',
            changedAt: nowLabel,
            note: 'Returned to Pending after primary technician unassignment',
          });
        } else if (primaryTechnicianId && job.status === 'Pending') {
          nextStatus = 'Assigned';
          nextStatusHistory.push({
            id: `sh-${Date.now()}-assign`,
            fromStatus: 'Pending',
            toStatus: 'Assigned',
            changedBy: 'Shop Owner',
            changedAt: nowLabel,
          });
        }

        return {
          ...job,
          status: nextStatus,
          primaryTechnicianId,
          supportingTechnicianIds,
          statusHistory: nextStatusHistory,
          assignmentHistory: [...job.assignmentHistory, ...nextEntries],
        };
      })
    );

    if (updatedNumber) {
      setJobsDemoNotice(
        `Technician assignment updated for ${updatedNumber} in local demo state.`
      );
    }
  };

  const handleAddWorkNote = (jobId: string, note: string) => {
    const nowLabel = '24 Dec 2026, Just now';
    setServiceJobs((prev) =>
      prev.map((job) =>
        job.id === jobId
          ? {
              ...job,
              workNotes: [
                {
                  id: `wn-${Date.now()}`,
                  authorName: 'Shop Owner',
                  authorRole: 'Owner',
                  note,
                  createdAt: nowLabel,
                },
                ...job.workNotes,
              ],
            }
          : job
      )
    );
  };

  const handleRecordPayment = (values: RecordPaymentFormValues) => {
    const targetJob = serviceJobs.find((j) => j.id === values.jobId);
    if (!targetJob) return;

    const parsedAmount = Number(values.amount);
    const remainingDue = Math.max(0, targetJob.billAmount - targetJob.paidAmount);
    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > remainingDue ||
      targetJob.paymentStatus === 'No Charge' ||
      targetJob.status === 'Cancelled'
    ) {
      return;
    }

    const matchedTech = technicians.find((t) => t.id === values.collectedById);
    const collectorName = matchedTech
      ? matchedTech.name
      : values.collectedById === 'shop-manager'
        ? 'Shop Manager'
        : 'Shop Owner';
    const collectorRole = matchedTech
      ? 'Technician'
      : values.collectedById === 'shop-manager'
        ? 'Manager'
        : 'Owner';

    const nextSeq = 1001 + payments.length;
    const newPayment: PaymentRecord = {
      id: `pay-demo-${Date.now()}`,
      paymentCode: `PAY-${nextSeq}`,
      jobId: targetJob.id,
      amount: parsedAmount,
      paymentMethod: values.paymentMethod,
      paymentDate: values.paymentDate,
      entryAt: '24 Dec 2026, Just now',
      collectedById: values.collectedById,
      collectedByName: collectorName,
      collectedByRole: collectorRole,
      recordedByName: 'Shop Owner',
      transactionId: values.transactionId || undefined,
      referenceNote: values.referenceNote || undefined,
      notes: values.notes || undefined,
      status: 'Valid',
    };

    const nextPaidAmount = targetJob.paidAmount + parsedAmount;
    const nextPaymentStatus = derivePaymentStatus(
      targetJob.billAmount,
      nextPaidAmount
    );
    const nextDueAmount = Math.max(0, targetJob.billAmount - nextPaidAmount);

    setPayments((prev) => [newPayment, ...prev]);
    setServiceJobs((prev) =>
      prev.map((job) =>
        job.id === targetJob.id
          ? {
              ...job,
              paidAmount: nextPaidAmount,
              paymentStatus: nextPaymentStatus,
            }
          : job
      )
    );

    setBillingDemoNotice(
      `Demo payment ${newPayment.paymentCode} (${formatBDT(parsedAmount)}) recorded for ${targetJob.jobNumber} · Remaining due: ${formatBDT(nextDueAmount)}.`
    );
  };

  const handleUpdateSupportStatus = (nextStatus: SupportAccessStatus) => {
    setSupportRequest((prev) => ({
      ...prev,
      status: nextStatus,
      approvedAt: nextStatus === 'Active' ? '24 Dec 2026, Just now' : prev.approvedAt,
      expiresLabel:
        nextStatus === 'Active' ? 'Expires in 60 minutes (Demo)' : undefined,
    }));
  };

  if (workspaceMode === 'auth' || workspaceMode === 'shop-select') {
    return <AuthPortal />;
  }

  return (
    <AppShell
      activeRoute={activeRoute}
      onSelectRoute={setActiveRoute}
      onNewJobClick={() => handleOpenCreateJob(null)}
    >
      {activeRoute === 'dashboard' ? (
        <DashboardPage
          onNewJobClick={() => handleOpenCreateJob(null)}
          onNavigate={setActiveRoute}
          serviceJobs={serviceJobs}
          payments={payments}
          customers={customers}
          appliances={appliances}
          businessOverride={
            isLiveMode
              ? {
                  shopName:
                    liveBusinessProfile?.shopName ??
                    activeShop?.shop_name ??
                    '',
                  cityLabel: liveBusinessProfile?.area ?? '',
                  summaryNote:
                    liveBusinessProfile?.invoiceFooterNote ?? '',
                }
              : {
                  shopName: businessProfile.shopName,
                  cityLabel: businessProfile.cityLabel,
                  summaryNote: businessProfile.summaryNote,
                }
          }
        />
      ) : activeRoute === 'jobs' ? (
        <ServiceJobsPage
          jobs={isLiveMode ? liveServiceJobs : serviceJobs}
          customers={isLiveMode ? liveCustomers : customers}
          appliances={isLiveMode ? liveAppliances : appliances}
          technicians={isLiveMode ? liveTechnicians : technicians}
          initialJobId={linkedJobId}
          onInitialJobHandled={() => setLinkedJobId(null)}
          demoNotice={isLiveMode ? null : jobsDemoNotice}
          onDismissNotice={() => setJobsDemoNotice(null)}
          liveContext={liveContext}
          externalLiveState={
            isLiveMode
              ? {
                  isLoading: liveServiceJobsLoading,
                  error: liveServiceJobsError,
                  onRefresh: refreshLiveJobsAndRelated,
                }
              : undefined
          }
          liveNotice={isLiveMode ? jobsLiveNotice : null}
          onDismissLiveNotice={() => setJobsLiveNotice(null)}
          onNewJobClick={() => handleOpenCreateJob(null)}
          onCreateFollowUpJob={(job) =>
            handleOpenCreateJob({
              customerId: job.customerId,
              applianceId: job.applianceId,
              serviceType: job.serviceType,
              issueSummary: `Follow-up for ${job.jobNumber}: ${job.issueSummary}`,
              followUpOfJobId: job.id,
              followUpOfJobNumber: job.jobNumber,
            })
          }
          onUpdateStatus={handleUpdateJobStatus}
          onUpdateAssignment={handleUpdateJobAssignment}
          onAddWorkNote={handleAddWorkNote}
          onNavigateToCustomer={handleNavigateToCustomer}
          onNavigateToAppliance={handleNavigateToAppliance}
        />
      ) : activeRoute === 'customers' ? (
        <CustomersPage
          customers={isLiveMode ? liveCustomers : customers}
          onCustomersChange={setCustomers}
          onNewJobClick={(customerId) =>
            handleOpenCreateJob(customerId ? { customerId } : null)
          }
          initialCustomerId={linkedCustomerId}
          onInitialCustomerHandled={() => setLinkedCustomerId(null)}
          liveContext={liveContext}
          externalLiveState={
            isLiveMode
              ? {
                  isLoading: liveCustomersLoading,
                  error: liveCustomersError,
                  onRefresh: loadLiveCustomers,
                }
              : undefined
          }
        />
      ) : activeRoute === 'appliances' ? (
        <AppliancesPage
          appliances={isLiveMode ? undefined : appliances}
          customers={isLiveMode ? liveCustomers : customers}
          onAppliancesChange={isLiveMode ? undefined : setAppliances}
          onNavigateToCustomer={handleNavigateToCustomer}
          initialApplianceId={linkedApplianceId}
          onInitialApplianceHandled={() => setLinkedApplianceId(null)}
          liveContext={liveContext}
          onRefreshLiveCustomers={isLiveMode ? loadLiveCustomers : undefined}
        />
      ) : activeRoute === 'technicians' ? (
        <TechniciansPage
          technicians={isLiveMode ? undefined : technicians}
          onTechniciansChange={isLiveMode ? undefined : setTechnicians}
          serviceJobs={isLiveMode ? liveServiceJobs : serviceJobs}
          customers={isLiveMode ? liveCustomers : customers}
          liveContext={liveContext}
          onRefreshRelated={isLiveMode ? refreshLiveJobsAndRelated : undefined}
          onNavigateToJob={handleNavigateToJob}
        />
      ) : activeRoute === 'billing' ? (
        <BillingPage
          serviceJobs={isLiveMode ? liveServiceJobs : serviceJobs}
          payments={isLiveMode ? [] : payments}
          customers={isLiveMode ? liveCustomers : customers}
          appliances={isLiveMode ? liveAppliances : appliances}
          technicians={technicians}
          demoNotice={isLiveMode ? null : billingDemoNotice}
          onDismissNotice={() => setBillingDemoNotice(null)}
          liveContext={liveContext}
          onRefreshRelated={isLiveMode ? refreshLiveJobsAndRelated : undefined}
          onRecordPayment={handleRecordPayment}
          onNavigateToJob={handleNavigateToJob}
          onNavigateToCustomer={handleNavigateToCustomer}
        />
      ) : activeRoute === 'history' ? (
        <ServiceHistoryPage
          serviceJobs={isLiveMode ? liveServiceJobs : serviceJobs}
          customers={isLiveMode ? liveCustomers : customers}
          appliances={isLiveMode ? liveAppliances : appliances}
          technicians={isLiveMode ? liveTechnicians : technicians}
          liveContext={liveContext}
          externalLiveState={
            isLiveMode
              ? {
                  isLoading: liveServiceJobsLoading || liveCustomersLoading,
                  error: liveServiceJobsError ?? liveCustomersError,
                  onRefresh: refreshLiveJobsAndRelated,
                }
              : undefined
          }
          onNavigateToJob={handleNavigateToJob}
          onNavigateToCustomer={handleNavigateToCustomer}
          onNavigateToAppliance={handleNavigateToAppliance}
        />
      ) : activeRoute === 'settings' ? (
        <SettingsPage
          businessProfile={businessProfile}
          onUpdateBusinessProfile={setBusinessProfile}
          managementUsers={managementUsers}
          onManagementUsersChange={setManagementUsers}
          technicians={technicians}
          onTechniciansChange={setTechnicians}
          supportRequest={supportRequest}
          onUpdateSupportStatus={handleUpdateSupportStatus}
          liveContext={liveContext}
          onBusinessProfileUpdatedLive={
            isLiveMode ? handleLiveBusinessProfileUpdated : undefined
          }
          onRefreshRelated={isLiveMode ? refreshLiveJobsAndRelated : undefined}
        />
      ) : (
        <div className="space-y-6">
          {/* Page Title Area */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
                  {currentSection.label}
                </h2>
                <Badge variant="info" dot>
                  Layout Foundation
                </Badge>
              </div>
              <p className="mt-1 text-sm text-text-secondary">
                {currentSection.description}
              </p>
            </div>
          </div>

          {/* Simple Placeholder Content Area */}
          <Card padded={false}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <CardTitle>
                  {currentSection.label} — Placeholder Content Area
                </CardTitle>
              </div>
              <CardDescription>
                Route target:{' '}
                <span className="font-medium text-text-primary">
                  {currentSection.path}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="max-w-2xl text-sm leading-6 text-text-secondary">
                This is the initial ServiceBondhu App Shell and design system
                foundation. Feature screens, data tables, authentication, and
                backend integrations are intentionally deferred to upcoming
                steps.
              </p>

              <div className="rounded-lg border border-dashed border-border-strong bg-canvas px-4 py-8 text-center">
                <p className="text-sm font-medium text-text-primary">
                  {currentSection.label} workspace will be built here
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  Use the sidebar navigation or the + New Job action in the top
                  bar to verify responsive layout and modal interactions.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Global Create New Service Job Modal */}
      <CreateServiceJobModal
        open={newJobModalOpen}
        onClose={() => {
          setNewJobModalOpen(false);
          setNewJobPrefill(null);
        }}
        customers={isLiveMode ? liveCustomers : customers}
        appliances={isLiveMode ? liveAppliances : appliances}
        technicians={isLiveMode ? liveTechnicians : technicians}
        isLiveMode={isLiveMode}
        liveShopName={activeShop?.shop_name}
        prefill={newJobPrefill}
        onQuickAddCustomer={handleQuickAddCustomer}
        onQuickAddAppliance={handleQuickAddAppliance}
        onCreateJob={handleCreateJob}
      />
    </AppShell>
  );
}

export default App;
