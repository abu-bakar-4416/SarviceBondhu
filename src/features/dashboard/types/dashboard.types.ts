export type JobStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type JobPriority = 'Normal' | 'Urgent';

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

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
  id: 'todays-jobs' | 'active-jobs' | 'monthly-collection' | 'total-due';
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
  totalAmount: number;
  paymentStatus: PaymentStatus;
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
