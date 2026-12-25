import type { CustomerJobStatus } from '../../customers';
import type { ApplianceCategory } from '../../dashboard';

export type ApplianceType = ApplianceCategory | 'Other';

export type ApplianceWarrantyStatus = 'Under Warranty' | 'Out of Warranty';

export type ApplianceAttentionStatus = 'Needs Attention' | 'Normal';

export interface ApplianceServiceHistoryRecord {
  id: string;
  jobNumber: string;
  date: string;
  serviceType: string;
  workSummary: string;
  technicianName: string;
  amount: number;
  status: CustomerJobStatus;
}

export interface ApplianceRecord {
  id: string;
  applianceCode: string;
  customerId: string;
  applianceType: ApplianceType;
  brand: string;
  model: string;
  serialNumber?: string;
  purchaseDate: string;
  installationDate: string;
  warrantyStartDate?: string;
  warrantyExpiryDate?: string;
  installationAddress: string;
  lastServiceDate?: string;
  notes?: string;
  serviceHistory: ApplianceServiceHistoryRecord[];
}

export interface ApplianceFormValues {
  customerId: string;
  applianceType: ApplianceType | '';
  brand: string;
  model: string;
  serialNumber: string;
  purchaseDate: string;
  installationDate: string;
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  installationAddress: string;
  notes: string;
}
