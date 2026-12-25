import { MOCK_DASHBOARD_DATA } from '../../dashboard/data/mockDashboardData';
import type { TechnicianRecord } from '../types/technician.types';

const TECHNICIAN_DEMO_META: Record<
  string,
  Pick<
    TechnicianRecord,
    'technicianCode' | 'accountStatus' | 'canCollectPayment' | 'notes'
  >
> = {
  'tech-1': {
    technicianCode: 'TECH-101',
    accountStatus: 'Active',
    canCollectPayment: true,
    notes: 'Senior AC & refrigeration specialist; authorized for Cash, bKash & Nagad collection.',
  },
  'tech-2': {
    technicianCode: 'TECH-102',
    accountStatus: 'Active',
    canCollectPayment: true,
    notes: 'Covers Mirpur & Pallabi zone; handles compressor & PCB diagnostics.',
  },
  'tech-3': {
    technicianCode: 'TECH-103',
    accountStatus: 'Active',
    canCollectPayment: false,
    notes: 'RO purifier & supporting AC technician; payment collection handled by shop desk.',
  },
  'tech-4': {
    technicianCode: 'TECH-104',
    accountStatus: 'Active',
    canCollectPayment: true,
    notes: 'IPS inverter & front-load washing machine specialist.',
  },
};

/**
 * Derives the initial Technicians registry directly from MOCK_DASHBOARD_DATA.technicians
 * so technician IDs (`tech-1` .. `tech-4`) remain 100% consistent across Dashboard,
 * Service Jobs, and Technicians Management.
 */
export const MOCK_TECHNICIANS_DATA: TechnicianRecord[] =
  MOCK_DASHBOARD_DATA.technicians.map((tech, index) => {
    const meta = TECHNICIAN_DEMO_META[tech.id];
    return {
      ...tech,
      technicianCode: meta?.technicianCode ?? `TECH-${101 + index}`,
      accountStatus: meta?.accountStatus ?? 'Active',
      canCollectPayment: meta?.canCollectPayment ?? false,
      notes: meta?.notes,
    };
  });
