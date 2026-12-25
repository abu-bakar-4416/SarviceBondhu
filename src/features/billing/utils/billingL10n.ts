import type { SupportedLocale, TranslationKey, TranslationParams } from '../../../i18n';
import { getServiceJobPaymentStatusLabel } from '../../service-jobs/utils/serviceJobL10n';
import type {
  CollectorRole,
  PaymentMethod,
  PaymentRecordStatus,
} from '../types/billing.types';

type TranslateFn = (
  key: TranslationKey | (string & {}),
  params?: TranslationParams,
  fallback?: string
) => string;

const PAYMENT_METHOD_KEY_MAP: Record<PaymentMethod, TranslationKey> = {
  Cash: 'billingModule.methods.cash',
  bKash: 'billingModule.methods.bkash',
  Nagad: 'billingModule.methods.nagad',
  Rocket: 'billingModule.methods.rocket',
  'Bank Transfer': 'billingModule.methods.bankTransfer',
};

const PAYMENT_RECORD_STATUS_KEY_MAP: Record<PaymentRecordStatus, TranslationKey> = {
  Valid: 'billingModule.recordStatus.valid',
  Voided: 'billingModule.recordStatus.voided',
};

const COLLECTOR_ROLE_KEY_MAP: Record<CollectorRole, TranslationKey> = {
  Owner: 'roles.owner',
  Manager: 'roles.manager',
  Technician: 'roles.technician',
};

export function getPaymentMethodLabel(
  method: PaymentMethod,
  t: TranslateFn
): string {
  return t(PAYMENT_METHOD_KEY_MAP[method]);
}

export function getPaymentRecordStatusLabel(
  status: PaymentRecordStatus,
  t: TranslateFn
): string {
  return t(PAYMENT_RECORD_STATUS_KEY_MAP[status]);
}

export function getCollectorRoleLabel(
  role: CollectorRole,
  t: TranslateFn
): string {
  return t(COLLECTOR_ROLE_KEY_MAP[role]);
}

export function getCollectorDisplayName(
  name: string,
  t: TranslateFn
): string {
  if (name === 'Shop Owner') {
    return t('topbar.roleOwnerLabel');
  }
  if (name === 'Shop Manager') {
    return t('billingModule.deskManagerName');
  }
  return name;
}

export function formatCollectorOptionLabel(
  name: string,
  role: CollectorRole,
  t: TranslateFn
): string {
  return `${getCollectorDisplayName(name, t)} (${getCollectorRoleLabel(role, t)})`;
}

export function formatPaymentOptionStatusLabel(
  paymentStatus: Parameters<typeof getServiceJobPaymentStatusLabel>[0],
  t: TranslateFn
): string {
  return getServiceJobPaymentStatusLabel(paymentStatus, t);
}

export function localizeBillingDemoNotice(
  notice: string | null,
  t: TranslateFn,
  formatCurrency: (amount: number) => string,
  _locale: SupportedLocale
): string | null {
  if (!notice) return null;

  const match =
    /^Demo payment ([A-Z]+-\d+) \(([^)]+)\) recorded for (#[A-Z]+-\d+) · Remaining due: ([^.]+)\.?$/i.exec(
      notice.trim()
    );
  if (!match) return notice;

  const parseNumeric = (raw: string) => {
    const asciiDigits = raw.replace(/[০-৯]/g, (ch) =>
      String('০১২৩৪৫৬৭৮৯'.indexOf(ch))
    );
    const cleaned = asciiDigits.replace(/[^\d.]/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  };

  const paidNum = parseNumeric(match[2]);
  const dueNum = parseNumeric(match[4]);

  return t('billingModule.notices.recorded', {
    paymentCode: match[1],
    amount: paidNum !== null ? formatCurrency(paidNum) : match[2],
    jobNumber: match[3],
    remainingDue: dueNum !== null ? formatCurrency(dueNum) : match[4],
  });
}
