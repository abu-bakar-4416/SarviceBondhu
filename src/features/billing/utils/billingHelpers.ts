import type { ServiceJobRecord } from '../../service-jobs';
import type { TechnicianRecord } from '../../technicians';
import type {
  CollectorOption,
  PaymentMethod,
  PaymentRecord,
} from '../types/billing.types';

export const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'bKash',
  'Nagad',
  'Rocket',
  'Bank Transfer',
];

export const TECHNICIAN_ALLOWED_PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'bKash',
  'Nagad',
];

export const DESK_COLLECTORS: CollectorOption[] = [
  { id: 'shop-owner', name: 'Shop Owner', role: 'Owner' },
  { id: 'shop-manager', name: 'Shop Manager', role: 'Manager' },
];

export function isDigitalPaymentMethod(method: PaymentMethod): boolean {
  return method !== 'Cash';
}

export function getEligibleCollectors(
  technicians: TechnicianRecord[]
): CollectorOption[] {
  const eligibleTechs: CollectorOption[] = technicians
    .filter(
      (tech) => tech.accountStatus === 'Active' && tech.canCollectPayment
    )
    .map((tech) => ({
      id: tech.id,
      name: tech.name,
      role: 'Technician',
    }));

  return [...DESK_COLLECTORS, ...eligibleTechs];
}

export function getAllowedMethodsForCollector(
  collectorId: string,
  technicians: TechnicianRecord[]
): PaymentMethod[] {
  const isTechnician = technicians.some((t) => t.id === collectorId);
  return isTechnician
    ? TECHNICIAN_ALLOWED_PAYMENT_METHODS
    : ALL_PAYMENT_METHODS;
}

export function isJobEligibleForPayment(job: ServiceJobRecord): boolean {
  if (job.status === 'Cancelled') return false;
  if (job.paymentStatus === 'No Charge' || job.billAmount <= 0) return false;
  return job.billAmount - job.paidAmount > 0;
}

export function computeBillingSummary(
  serviceJobs: ServiceJobRecord[],
  payments: PaymentRecord[]
) {
  const billableJobs = serviceJobs.filter((j) => j.status !== 'Cancelled');

  const totalBilled = billableJobs.reduce(
    (sum, job) => sum + Math.max(0, job.billAmount),
    0
  );

  // Sum derived directly from valid payments, staying consistent with job.paidAmount
  const validPayments = payments.filter((p) => p.status === 'Valid');
  const totalCollected = validPayments.reduce((sum, p) => sum + p.amount, 0);

  const outstandingJobs = billableJobs.filter((job) =>
    isJobEligibleForPayment(job)
  );
  const outstandingDue = outstandingJobs.reduce(
    (sum, job) => sum + Math.max(0, job.billAmount - job.paidAmount),
    0
  );

  const partialJobsCount = billableJobs.filter(
    (job) => job.paymentStatus === 'Partial'
  ).length;
  const unpaidJobsCount = billableJobs.filter(
    (job) => job.paymentStatus === 'Unpaid' && job.billAmount > 0
  ).length;
  const paidJobsCount = billableJobs.filter(
    (job) => job.paymentStatus === 'Paid'
  ).length;
  const noChargeJobsCount = billableJobs.filter(
    (job) => job.paymentStatus === 'No Charge'
  ).length;

  return {
    totalBilled,
    totalCollected,
    outstandingDue,
    outstandingJobs,
    partialJobsCount,
    unpaidJobsCount,
    paidJobsCount,
    noChargeJobsCount,
    validPaymentsCount: validPayments.length,
  };
}
