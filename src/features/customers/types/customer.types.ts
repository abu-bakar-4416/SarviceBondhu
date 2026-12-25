import type { ApplianceCategory, JobStatus } from '../../dashboard';

export type CustomerStatus = 'Active' | 'Archived';

export type CustomerJobStatus = JobStatus | 'On Hold';

export type CustomerWarrantyStatus = 'In Warranty' | 'Expired';

export interface CustomerApplianceRecord {
  id: string;
  category: ApplianceCategory;
  brandModel: string;
  serialNumber: string;
  installedDate: string;
  warrantyStatus: CustomerWarrantyStatus;
}

export interface CustomerServiceHistoryRecord {
  id: string;
  jobNumber: string;
  dateLabel: string;
  applianceLabel: string;
  workSummary: string;
  technicianName: string;
  amount: number;
  status: CustomerJobStatus;
}

export interface CustomerRecord {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  alternativePhone?: string;
  address: string;
  area: string;
  notes?: string;
  status: CustomerStatus;
  isNewThisMonth: boolean;
  totalJobs: number;
  outstandingDue: number;
  lastServiceDate: string;
  appliances: CustomerApplianceRecord[];
  recentHistory: CustomerServiceHistoryRecord[];
}

export interface NewCustomerFormValues {
  name: string;
  phone: string;
  alternativePhone: string;
  area: string;
  address: string;
  notes: string;
}
