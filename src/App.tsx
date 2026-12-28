import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useI18n } from './i18n';
import { formatBDT } from './utils/formatters';
import { useAuth } from './features/auth/context/AuthContext';
import {
  ALL_NAV_ITEMS,
  AppShell,
  type NavRouteId,
} from './components/layout';
import { Card } from './components/ui';
import {
  createShopAppliance,
  deriveApplianceDisplayCode,
  fetchShopAppliances,
  resolveAppliancesErrorMessage,
} from './features/appliances/services/appliancesApi';
import { DEMO_REFERENCE_DATE } from './features/appliances/utils/applianceHelpers';
import { MOCK_APPLIANCES_DATA } from './features/appliances/data/mockAppliancesData';
import type {
  ApplianceRecord,
  ApplianceType,
} from './features/appliances/types/appliance.types';
import {
  createShopCustomer,
  deriveCustomerDisplayCode,
  fetchShopCustomers,
  resolveCustomersErrorMessage,
} from './features/customers/services/customersApi';
import { MOCK_CUSTOMERS_DATA } from './features/customers/data/mockCustomersData';
import type { CustomerRecord } from './features/customers/types/customer.types';
import { MOCK_PAYMENTS_DATA } from './features/billing/data/mockPaymentsData';
import type {
  PaymentRecord,
  RecordPaymentFormValues,
} from './features/billing/types/billing.types';
import {
  fetchLiveOrganizationProfile,
  type LiveOrganizationProfile,
} from './features/settings/services/settingsApi';
import {
  INITIAL_BUSINESS_PROFILE,
  MOCK_MANAGEMENT_USERS,
  MOCK_SUPPORT_ACCESS_REQUEST,
} from './features/settings/data/mockSettingsData';
import type {
  BusinessProfileData,
  ShopStaffMember,
  SupportAccessRequest,
  SupportAccessStatus,
} from './features/settings/types/settings.types';
import {
  fetchLiveDashboardSummary,
  resolveDashboardErrorMessage,
} from './features/dashboard/services/dashboardApi';
import type { LiveDashboardSummary } from './features/dashboard/types/dashboard.types';
import { MOCK_TECHNICIANS_DATA } from './features/technicians/data/mockTechniciansData';
import type { TechnicianRecord } from './features/technicians/types/technician.types';
import {
  createShopServiceJob,
  fetchShopServiceJobs,
  fetchShopTechniciansForJobs,
  resolveServiceJobsErrorMessage,
} from './features/service-jobs/services/serviceJobsApi';
import { derivePaymentStatus } from './features/service-jobs/utils/serviceJobHelpers';
import { MOCK_SERVICE_JOBS_DATA } from './features/service-jobs/data/mockServiceJobsData';
import type {
  CreateJobPrefill,
  SelectableTechnician,
} from './features/service-jobs/components/CreateServiceJobModal';
import type { ServiceJobsLiveNotice } from './features/service-jobs/ServiceJobsPage';
import type {
  CancelReasonCode,
  CreateServiceJobFormValues,
  JobAssignmentHistoryEntry,
  OnHoldReasonCode,
  ServiceJobRecord,
  ServiceJobStatus,
} from './features/service-jobs/types/serviceJob.types';

const AuthPortal = lazy(() =>
  import('./features/auth/AuthPortal').then((m) => ({
    default: m.AuthPortal,
  }))
);
const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  }))
);
const ServiceJobsPage = lazy(() =>
  import('./features/service-jobs/ServiceJobsPage').then((m) => ({
    default: m.ServiceJobsPage,
  }))
);
const CustomersPage = lazy(() =>
  import('./features/customers/CustomersPage').then((m) => ({
    default: m.CustomersPage,
  }))
);
const AppliancesPage = lazy(() =>
  import('./features/appliances/AppliancesPage').then((m) => ({
    default: m.AppliancesPage,
  }))
);
const TechniciansPage = lazy(() =>
  import('./features/technicians/TechniciansPage').then((m) => ({
    default: m.TechniciansPage,
  }))
);
const BillingPage = lazy(() =>
  import('./features/billing/BillingPage').then((m) => ({
    default: m.BillingPage,
  }))
);
const ServiceHistoryPage = lazy(() =>
  import('./features/service-history/ServiceHistoryPage').then((m) => ({
    default: m.ServiceHistoryPage,
  }))
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);
const CreateServiceJobModal = lazy(() =>
  import('./features/service-jobs/components/CreateServiceJobModal').then(
    (m) => ({
      default: m.CreateServiceJobModal,
    })
  )
);

function routeFromLocation(): NavRouteId {
  if (typeof window === 'undefined') return 'dashboard';
  const hashPath = window.location.hash.replace(/^#/, '');
  const candidate = hashPath || window.location.pathname;
  const match = ALL_NAV_ITEMS.find((item) => item.path === candidate);
  return match?.id ?? 'dashboard';
}

function routeHash(route: NavRouteId): string {
  const item = ALL_NAV_ITEMS.find((navItem) => navItem.id === route);
  return `#${item?.path ?? '/dashboard'}`;
}

function formatDemoNowLabel(): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    return `${formatted} (Just now)`;
  } catch {
    return 'Just now';
  }
}

export function App() {
  const { t } = useI18n();
  const { workspaceMode, activeShop, refreshSessionAndShops } = useAuth();
  const [activeRoute, setActiveRoute] = useState<NavRouteId>(routeFromLocation);

  const navigateToRoute = useCallback((route: NavRouteId, replace = false) => {
    setActiveRoute(route);
    if (typeof window === 'undefined') return;
    const nextHash = routeHash(route);
    if (window.location.hash === nextHash) return;
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
    if (replace) {
      window.history.replaceState(null, '', nextUrl);
    } else {
      window.history.pushState(null, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    const syncRouteFromUrl = () => {
      if (window.location.hash === '#main-content') return;
      setActiveRoute(routeFromLocation());
    };
    if (!window.location.hash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${routeHash(routeFromLocation())}`
      );
    }
    window.addEventListener('hashchange', syncRouteFromUrl);
    window.addEventListener('popstate', syncRouteFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromUrl);
      window.removeEventListener('popstate', syncRouteFromUrl);
    };
  }, []);

  const isLiveMode = workspaceMode === 'live' && Boolean(activeShop);
  const activeShopOrgId = activeShop?.organization_id ?? null;
  const activeShopName = activeShop?.shop_name ?? '';
  const activeShopRole = activeShop?.member_role;
  const activeShopMemberId = activeShop?.member_id;

  const liveContext = useMemo(
    () =>
      isLiveMode && activeShopOrgId && activeShopRole
        ? {
            organizationId: activeShopOrgId,
            shopName: activeShopName,
            memberRole: activeShopRole,
            memberId: activeShopMemberId,
          }
        : null,
    [isLiveMode, activeShopOrgId, activeShopName, activeShopRole, activeShopMemberId]
  );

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
  const [liveDashboardSummary, setLiveDashboardSummary] =
    useState<LiveDashboardSummary | null>(null);
  const [liveDashboardLoading, setLiveDashboardLoading] = useState(false);
  const [liveDashboardError, setLiveDashboardError] = useState<string | null>(
    null
  );
  const liveDashboardSeqRef = useRef(0);
  const tRef = useRef(t);
  tRef.current = t;

  const liveOrgId = activeShop?.organization_id ?? null;
  const liveMemberRole = activeShop?.member_role;

  const loadLiveDashboardSummary = useCallback(async () => {
    if (!isLiveMode || !liveOrgId) return;
    const seq = ++liveDashboardSeqRef.current;
    setLiveDashboardLoading(true);
    setLiveDashboardError(null);
    try {
      const summary = await fetchLiveDashboardSummary(liveOrgId);
      if (seq !== liveDashboardSeqRef.current) return;
      setLiveDashboardSummary(summary);
    } catch (err) {
      if (seq !== liveDashboardSeqRef.current) return;
      setLiveDashboardSummary(null);
      setLiveDashboardError(resolveDashboardErrorMessage(err, tRef.current));
    } finally {
      if (seq === liveDashboardSeqRef.current) {
        setLiveDashboardLoading(false);
      }
    }
  }, [isLiveMode, liveOrgId]);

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
    await Promise.all([
      loadLiveServiceJobsWorkspace(),
      loadLiveCustomers(),
      loadLiveDashboardSummary(),
    ]);
  }, [loadLiveCustomers, loadLiveDashboardSummary, loadLiveServiceJobsWorkspace]);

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
      setLiveDashboardSummary(null);
      setLiveDashboardLoading(false);
      setLiveDashboardError(null);
      setJobsLiveNotice(null);
      return;
    }
    void loadLiveCustomers();
    void loadLiveServiceJobsWorkspace();
    void loadLiveBusinessProfile();
    void loadLiveDashboardSummary();
  }, [
    activeShop?.organization_id,
    isLiveMode,
    loadLiveBusinessProfile,
    loadLiveCustomers,
    loadLiveDashboardSummary,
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
  const [linkedJobApplianceType, setLinkedJobApplianceType] =
    useState<ApplianceType | null>(null);
  const [linkedApplianceType, setLinkedApplianceType] =
    useState<ApplianceType | null>(null);

  // Clear cross-module navigation, modals & route when leaving Live Mode or switching shop/account
  const liveIdentityKey = isLiveMode
    ? `${activeShopOrgId ?? ''}:${activeShopMemberId ?? ''}`
    : workspaceMode;
  const prevIdentityKeyRef = useRef(liveIdentityKey);
  useEffect(() => {
    if (prevIdentityKeyRef.current !== liveIdentityKey) {
      prevIdentityKeyRef.current = liveIdentityKey;
      setLinkedCustomerId(null);
      setLinkedApplianceId(null);
      setLinkedJobId(null);
      setLinkedJobApplianceType(null);
      setLinkedApplianceType(null);
      setNewJobModalOpen(false);
      setNewJobPrefill(null);
      navigateToRoute('dashboard', true);
    }
  }, [liveIdentityKey, navigateToRoute]);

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
    navigateToRoute('customers');
  };

  const handleNavigateToAppliance = (applianceId: string) => {
    setLinkedApplianceId(applianceId);
    navigateToRoute('appliances');
  };

  const handleNavigateToJob = (jobId: string) => {
    setLinkedJobId(jobId);
    navigateToRoute('jobs');
  };

  const handleNavigateToCategoryJobs = (type: ApplianceType) => {
    setLinkedJobApplianceType(type);
    navigateToRoute('jobs');
  };

  const handleNavigateToCategoryAppliances = (type: ApplianceType) => {
    setLinkedApplianceType(type);
    navigateToRoute('appliances');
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
      try {
        const applianceId = await createShopAppliance(
          activeShop.organization_id,
          {
            customerId: payload.customerId,
            applianceType: payload.applianceType,
            brand: payload.brand,
            model: payload.model,
            serialNumber: payload.serialNumber,
            purchaseDate: '',
            installationDate: '',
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
          purchaseDate: '',
          installationDate: '',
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
    const nowLabel = formatDemoNowLabel();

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
    navigateToRoute('jobs');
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
    const nowLabel = formatDemoNowLabel();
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
    const nowLabel = formatDemoNowLabel();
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
    const nowLabel = formatDemoNowLabel();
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
      entryAt: formatDemoNowLabel(),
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
      approvedAt: nextStatus === 'Active' ? formatDemoNowLabel() : prev.approvedAt,
      expiresLabel:
        nextStatus === 'Active' ? 'Expires in 60 minutes (Demo)' : undefined,
    }));
  };

  const routeFallback = (
    <Card className="p-8 text-center" role="status" aria-live="polite">
      <div className="mx-auto mb-4 h-2 w-40 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-primary-500" />
      </div>
      <p className="text-sm font-medium text-text-secondary">
        {t('common.loading')}
      </p>
    </Card>
  );

  if (workspaceMode === 'auth' || workspaceMode === 'shop-select') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-canvas p-8 text-center text-sm text-text-secondary">{t('common.loading')}</div>}>
        <AuthPortal />
      </Suspense>
    );
  }

  return (
    <AppShell
      activeRoute={activeRoute}
      onSelectRoute={(nextRoute) => {
        navigateToRoute(nextRoute);
        if (isLiveMode && nextRoute === 'dashboard') {
          void loadLiveDashboardSummary();
        }
      }}
      onNewJobClick={() => handleOpenCreateJob(null)}
    >
      <Suspense fallback={routeFallback}>
      {activeRoute === 'dashboard' ? (
        <DashboardPage
          onNewJobClick={() => handleOpenCreateJob(null)}
          onNavigate={navigateToRoute}
          serviceJobs={isLiveMode ? liveServiceJobs : serviceJobs}
          payments={isLiveMode ? undefined : payments}
          customers={isLiveMode ? undefined : customers}
          appliances={isLiveMode ? liveAppliances : appliances}
          onViewCategoryAppliances={handleNavigateToCategoryAppliances}
          onViewCategoryJobs={handleNavigateToCategoryJobs}
          isLiveMode={isLiveMode}
          liveDashboard={
            isLiveMode
              ? {
                  summary: liveDashboardSummary,
                  isLoading: liveDashboardLoading,
                  error: liveDashboardError,
                  onRefresh: loadLiveDashboardSummary,
                }
              : undefined
          }
          businessOverride={
            isLiveMode
              ? {
                  shopName:
                    liveBusinessProfile?.shopName ??
                    activeShop?.shop_name ??
                    '',
                  cityLabel: liveBusinessProfile?.area ?? '',
                  summaryNote: '',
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
          initialApplianceType={linkedJobApplianceType}
          onInitialApplianceTypeHandled={() => setLinkedJobApplianceType(null)}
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
          initialApplianceType={linkedApplianceType}
          onInitialApplianceTypeHandled={() => setLinkedApplianceType(null)}
          liveContext={liveContext}
          onRefreshLiveCustomers={isLiveMode ? loadLiveCustomers : undefined}
          serviceJobs={isLiveMode ? liveServiceJobs : serviceJobs}
          onViewCategoryJobs={handleNavigateToCategoryJobs}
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
      ) : (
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
      )}
      </Suspense>

      {/* Global Create New Service Job Modal */}
      {newJobModalOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}
    </AppShell>
  );
}

export default App;
