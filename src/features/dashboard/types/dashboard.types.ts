export type JobStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';

export type JobPriority = 'Normal' | 'Urgent';

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export type DashboardPaymentStatus =
  | PaymentStatus
  | 'Unbilled'
  | 'Advance Collected'
  | 'No Charge';

export type ApplianceCategory =
  | 'AC'
  | 'Refrigerator'
  | 'Water Purifier'
  | 'Washing Machine'
  | 'IPS';

export type TechnicianAvailability = 'In Field' | 'Available' | 'On Leave';

export interface DashboardBusinessInfo {
  shopName: string;
  cityLabel: string;
  dateLabel: string;
  summaryNote: string;
}

export interface DashboardKpiMetric {
  id:
    | 'todays-jobs'
    | 'active-jobs'
    | 'monthly-collection'
    | 'total-due'
    | 'assigned-customers'
    | 'completed-jobs';
  label: string;
  value: string;
  subtext: string;
  tone: 'primary' | 'info' | 'success' | 'danger';
}

export interface JobStatusCount {
  status: JobStatus;
  count: number;
}

export interface RecentServiceJob {
  id: string;
  jobNumber: string;
  customerName: string;
  customerPhone: string;
  area: string;
  applianceCategory: ApplianceCategory;
  applianceModel: string;
  issueSummary: string;
  technicianName: string | null;
  scheduledLabel: string;
  priority: JobPriority;
  status: JobStatus;
  totalAmount: number | null;
  paymentStatus: DashboardPaymentStatus | null;
}

export interface OutstandingPaymentItem {
  id: string;
  jobNumber: string;
  customerName: string;
  customerPhone: string;
  serviceLabel: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: Extract<PaymentStatus, 'Unpaid' | 'Partial'>;
  dueSinceLabel: string;
}

export interface TechnicianOverviewItem {
  id: string;
  name: string;
  phone: string;
  specializations: ApplianceCategory[];
  activeJobsCount: number;
  completedThisMonth: number;
  availability: TechnicianAvailability;
  currentArea: string;
}

export interface DashboardMockData {
  business: DashboardBusinessInfo;
  kpis: DashboardKpiMetric[];
  statusBreakdown: JobStatusCount[];
  recentJobs: RecentServiceJob[];
  outstandingPayments: OutstandingPaymentItem[];
  technicians: TechnicianOverviewItem[];
}

export interface LiveDashboardSummary {
  organizationId: string;
  memberRole: 'owner' | 'manager' | 'technician';
  canViewFinancials: boolean;
  bdtToday: string;
  totalCustomers: number;
  totalAppliances: number;
  totalServiceJobs: number;
  todaysJobsCount: number;
  todaysCompletedCount: number;
  monthlyCollectedAmount: number | null;
  todayCollectedAmount: number | null;
  totalOutstandingDue: number | null;
  outstandingJobsCount: number | null;
  statusBreakdown: JobStatusCount[];
  recentJobs: RecentServiceJob[];
  outstandingPayments: OutstandingPaymentItem[];
  technicians: TechnicianOverviewItem[];
}

export interface LiveDashboardState {
  summary: LiveDashboardSummary | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void | Promise<void>;
}
