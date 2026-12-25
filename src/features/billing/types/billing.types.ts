import type { BadgeVariant } from '../../../components/ui';

export type PaymentMethod =
  | 'Cash'
  | 'bKash'
  | 'Nagad'
  | 'Rocket'
  | 'Bank Transfer';

export type PaymentRecordStatus = 'Valid' | 'Voided';

export type CollectorRole = 'Owner' | 'Manager' | 'Technician';

export interface PaymentRecord {
  id: string;
  paymentCode: string;
  jobId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  entryAt: string;
  collectedById: string;
  collectedByName: string;
  collectedByRole: CollectorRole;
  recordedByName: string;
  transactionId?: string;
  referenceNote?: string;
  notes?: string;
  status: PaymentRecordStatus;
  isAdvance?: boolean;
  voidedAt?: string;
  voidReason?: string;
  voidedByName?: string;
}

export interface RecordPaymentFormValues {
  jobId: string;
  amount: string;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  collectedById: string;
  transactionId: string;
  referenceNote: string;
  notes: string;
}

export interface CollectorOption {
  id: string;
  name: string;
  role: CollectorRole;
}

export const PAYMENT_METHOD_BADGE_VARIANT: Record<PaymentMethod, BadgeVariant> =
  {
    Cash: 'success',
    bKash: 'primary',
    Nagad: 'warning',
    Rocket: 'info',
    'Bank Transfer': 'neutral',
  };
