import {
  AirVent,
  BatteryCharging,
  Droplets,
  Refrigerator,
  WashingMachine,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../../../i18n';
import type { ApplianceType } from '../types/appliance.types';

export interface ApplianceCategoryDefinition {
  type: ApplianceType;
  slug: string;
  icon: LucideIcon;
  descriptionKey: TranslationKey;
  iconClassName: string;
  glowClassName: string;
  selectedClassName: string;
}

/**
 * Single reusable registry for appliance category sections.
 * Add a future category here (and its type/i18n labels) to surface it in the
 * category navigation without duplicating page markup.
 */
export const APPLIANCE_CATEGORY_DEFINITIONS: readonly ApplianceCategoryDefinition[] =
  [
    {
      type: 'AC',
      slug: 'ac',
      icon: AirVent,
      descriptionKey: 'appliancesModule.categories.descriptions.ac',
      iconClassName: 'bg-sky-50 text-sky-700 ring-sky-100',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(2,132,199,0.55)]',
      selectedClassName: 'border-sky-300 bg-sky-50/70 ring-sky-200',
    },
    {
      type: 'Refrigerator',
      slug: 'refrigerator',
      icon: Refrigerator,
      descriptionKey: 'appliancesModule.categories.descriptions.refrigerator',
      iconClassName: 'bg-cyan-50 text-cyan-700 ring-cyan-100',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(8,145,178,0.55)]',
      selectedClassName: 'border-cyan-300 bg-cyan-50/70 ring-cyan-200',
    },
    {
      type: 'Water Purifier',
      slug: 'water-purifier',
      icon: Droplets,
      descriptionKey: 'appliancesModule.categories.descriptions.waterPurifier',
      iconClassName: 'bg-teal-50 text-teal-700 ring-teal-100',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(13,148,136,0.55)]',
      selectedClassName: 'border-teal-300 bg-teal-50/70 ring-teal-200',
    },
    {
      type: 'Washing Machine',
      slug: 'washing-machine',
      icon: WashingMachine,
      descriptionKey: 'appliancesModule.categories.descriptions.washingMachine',
      iconClassName: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(79,70,229,0.5)]',
      selectedClassName: 'border-indigo-300 bg-indigo-50/70 ring-indigo-200',
    },
    {
      type: 'IPS',
      slug: 'ips-inverter',
      icon: BatteryCharging,
      descriptionKey: 'appliancesModule.categories.descriptions.ips',
      iconClassName: 'bg-amber-50 text-amber-700 ring-amber-100',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(217,119,6,0.5)]',
      selectedClassName: 'border-amber-300 bg-amber-50/70 ring-amber-200',
    },
    {
      type: 'Other',
      slug: 'other-appliances',
      icon: Wrench,
      descriptionKey: 'appliancesModule.categories.descriptions.other',
      iconClassName: 'bg-slate-100 text-slate-700 ring-slate-200',
      glowClassName: 'group-hover:shadow-[0_18px_42px_-24px_rgba(71,85,105,0.5)]',
      selectedClassName: 'border-slate-300 bg-slate-50 ring-slate-200',
    },
  ] as const;
