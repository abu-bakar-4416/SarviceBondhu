import type { TranslationKey, TranslationParams } from '../../../i18n';
import type { ApplianceType } from '../../appliances/types/appliance.types';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import type { ApplianceCategory, TechnicianAvailability } from '../../dashboard';
import type { TechnicianAccountStatus } from '../types/technician.types';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const AVAILABILITY_KEY_MAP: Record<TechnicianAvailability, TranslationKey> = {
  Available: 'techniciansModule.availability.available',
  'In Field': 'techniciansModule.availability.inField',
  'On Leave': 'techniciansModule.availability.onLeave',
};

const ACCOUNT_STATUS_KEY_MAP: Record<TechnicianAccountStatus, TranslationKey> = {
  Active: 'common.active',
  Suspended: 'common.suspended',
};

const EXTRA_AREA_KEY_MAP: Record<string, TranslationKey> = {
  'Mirpur-10': 'techniciansModule.extraAreas.mirpur10',
  'Uttara Base': 'techniciansModule.extraAreas.uttaraBase',
};

export function getTechnicianAvailabilityStatusLabel(
  availability: TechnicianAvailability,
  t: TranslateFn
): string {
  return t(AVAILABILITY_KEY_MAP[availability]);
}

export function getTechnicianAccountStatusLabel(
  status: TechnicianAccountStatus,
  t: TranslateFn
): string {
  return t(ACCOUNT_STATUS_KEY_MAP[status]);
}

export function getTechnicianSpecializationLabel(
  spec: ApplianceCategory,
  t: TranslateFn
): string {
  return getApplianceTypeLabel(spec as ApplianceType, t);
}

export function getTechnicianPaymentLabel(
  canCollectPayment: boolean,
  t: TranslateFn
): string {
  return t(
    canCollectPayment
      ? 'techniciansModule.paymentPermission.allowed'
      : 'techniciansModule.paymentPermission.restricted'
  );
}

export function getTechnicianWorkingAreaLabel(
  area: string,
  t: TranslateFn
): string {
  const trimmed = area.trim();
  if (!trimmed) return t('techniciansModule.live.areaNotSet');
  if (trimmed in EXTRA_AREA_KEY_MAP) {
    return t(EXTRA_AREA_KEY_MAP[trimmed]);
  }
  return getLocalizedDhakaArea(trimmed, t);
}
