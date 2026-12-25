import type { ApplianceCategory, TechnicianAvailability } from '../../dashboard';
import type { ServiceJobRecord } from '../../service-jobs';
import type { TechnicianRecord } from '../types/technician.types';

export const TECHNICIAN_SPECIALIZATION_OPTIONS: ApplianceCategory[] = [
  'AC',
  'Refrigerator',
  'Water Purifier',
  'Washing Machine',
  'IPS',
];

export const TECHNICIAN_AVAILABILITY_OPTIONS: TechnicianAvailability[] = [
  'Available',
  'In Field',
  'On Leave',
];

export interface TechnicianJobSummary {
  activeJobs: { job: ServiceJobRecord; role: 'Primary' | 'Supporting' }[];
  completedJobs: { job: ServiceJobRecord; role: 'Primary' | 'Supporting' }[];
  primaryActiveCount: number;
  supportingActiveCount: number;
}

export function getTechnicianJobSummary(
  technician: Pick<TechnicianRecord, 'id'>,
  jobs: ServiceJobRecord[]
): TechnicianJobSummary {
  const activeJobs: { job: ServiceJobRecord; role: 'Primary' | 'Supporting' }[] =
    [];
  const completedJobs: {
    job: ServiceJobRecord;
    role: 'Primary' | 'Supporting';
  }[] = [];

  let primaryActiveCount = 0;
  let supportingActiveCount = 0;

  for (const job of jobs) {
    const role: 'Primary' | 'Supporting' | null =
      job.primaryTechnicianId === technician.id
        ? 'Primary'
        : job.supportingTechnicianIds.includes(technician.id)
          ? 'Supporting'
          : null;

    if (!role) continue;

    if (job.status === 'Completed') {
      completedJobs.push({ job, role });
    } else if (job.status !== 'Cancelled') {
      activeJobs.push({ job, role });
      if (role === 'Primary') {
        primaryActiveCount += 1;
      } else {
        supportingActiveCount += 1;
      }
    }
  }

  return {
    activeJobs,
    completedJobs,
    primaryActiveCount,
    supportingActiveCount,
  };
}
