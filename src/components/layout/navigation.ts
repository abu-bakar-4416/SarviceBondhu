import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  CreditCard,
  History,
  LayoutDashboard,
  Settings,
  Tv,
  Users,
  Wrench,
} from 'lucide-react';
import type { TranslationKey } from '../../i18n';

export type NavRouteId =
  | 'dashboard'
  | 'jobs'
  | 'customers'
  | 'appliances'
  | 'technicians'
  | 'billing'
  | 'history'
  | 'settings';

export interface NavItem {
  id: NavRouteId;
  label: string;
  labelKey: TranslationKey;
  path: string;
  icon: LucideIcon;
  description: string;
  descriptionKey: TranslationKey;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    labelKey: 'nav.dashboard.label',
    path: '/dashboard',
    icon: LayoutDashboard,
    description: 'Business overview, active jobs summary, and daily metrics.',
    descriptionKey: 'nav.dashboard.description',
  },
  {
    id: 'jobs',
    label: 'Service Jobs',
    labelKey: 'nav.jobs.label',
    path: '/jobs',
    icon: Briefcase,
    description: 'Manage service tickets, assignments, and job progress.',
    descriptionKey: 'nav.jobs.description',
  },
  {
    id: 'customers',
    label: 'Customers',
    labelKey: 'nav.customers.label',
    path: '/customers',
    icon: Users,
    description: 'Directory of service customers, phone numbers, and areas.',
    descriptionKey: 'nav.customers.description',
  },
  {
    id: 'appliances',
    label: 'Appliances',
    labelKey: 'nav.appliances.label',
    path: '/appliances',
    icon: Tv,
    description: 'Registered AC, Refrigerator, RO Purifier, and IPS units.',
    descriptionKey: 'nav.appliances.description',
  },
  {
    id: 'technicians',
    label: 'Technicians',
    labelKey: 'nav.technicians.label',
    path: '/technicians',
    icon: Wrench,
    description: 'Technician roster, specializations, and active workload.',
    descriptionKey: 'nav.technicians.description',
  },
  {
    id: 'billing',
    label: 'Billing & Payments',
    labelKey: 'nav.billing.label',
    path: '/billing',
    icon: CreditCard,
    description: 'Service charges, collections, payment methods, and due tracking.',
    descriptionKey: 'nav.billing.description',
  },
  {
    id: 'history',
    label: 'Service History',
    labelKey: 'nav.history.label',
    path: '/history',
    icon: History,
    description: 'Chronological log of completed appliance servicing records.',
    descriptionKey: 'nav.history.description',
  },
];

export const SECONDARY_NAV_ITEMS: NavItem[] = [
  {
    id: 'settings',
    label: 'Settings',
    labelKey: 'nav.settings.label',
    path: '/settings',
    icon: Settings,
    description: 'Organization profile, team roles, language, and preferences.',
    descriptionKey: 'nav.settings.description',
  },
];

export const ALL_NAV_ITEMS: NavItem[] = [
  ...PRIMARY_NAV_ITEMS,
  ...SECONDARY_NAV_ITEMS,
];
