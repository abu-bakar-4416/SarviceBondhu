import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calendar,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Tv,
  User,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Modal,
  ModalBody,
  type BadgeVariant,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { CustomerJobStatus, CustomerRecord } from '../../customers';
import type { ApplianceRecord } from '../types/appliance.types';
import {
  getApplianceWarrantyStatus,
  isWarrantyExpiringSoon,
} from '../utils/applianceHelpers';
import {
  formatApplianceLocaleDate,
  getApplianceAreaLabel,
  getApplianceCustomerStatusLabel,
  getApplianceJobStatusLabel,
  getApplianceServiceTypeLabel,
  getApplianceTypeLabel,
  getApplianceWarrantyLabel,
  getLocalizedAttentionReason,
} from '../utils/applianceL10n';

export interface ApplianceDetailsDrawerProps {
  appliance: ApplianceRecord | null;
  customer: CustomerRecord | null;
  canEditAppliance?: boolean;
  onClose: () => void;
  onEditAppliance: (appliance: ApplianceRecord) => void;
  onNavigateToCustomer: (customerId: string) => void;
}

const jobStatusVariantMap: Record<CustomerJobStatus, BadgeVariant> = {
  Pending: 'warning',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'warning',
  Completed: 'success',
  Cancelled: 'danger',
};

export function ApplianceDetailsDrawer({
  appliance,
  customer,
  canEditAppliance = true,
  onClose,
  onEditAppliance,
  onNavigateToCustomer,
}: ApplianceDetailsDrawerProps) {
  const { locale, t, formatCurrency, formatNumber, formatPhone } = useI18n();
  const warrantyStatus = appliance
    ? getApplianceWarrantyStatus(appliance)
    : 'Out of Warranty';
  const expiringSoon = appliance ? isWarrantyExpiringSoon(appliance) : false;
  const attentionReason = appliance
    ? getLocalizedAttentionReason(appliance, t, locale)
    : null;

  return (
    <Modal
      open={Boolean(appliance)}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={
        appliance
          ? `${appliance.brand} ${appliance.model}`
          : t('appliancesModule.drawer.title')
      }
      description={
        appliance
          ? `${appliance.applianceCode} · ${getApplianceTypeLabel(
              appliance.applianceType,
              t
            )}`
          : undefined
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {appliance && canEditAppliance ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => onEditAppliance(appliance)}
            >
              {t('appliancesModule.drawer.editButton')}
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={onClose}>
              {t('appliancesModule.drawer.closeButton')}
            </Button>
            {customer && (
              <Button
                variant="primary"
                rightIcon={
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                }
                onClick={() => {
                  onClose();
                  onNavigateToCustomer(customer.id);
                }}
              >
                {t('appliancesModule.drawer.viewCustomerButton')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {appliance && (
        <ModalBody className="space-y-6">
          {attentionReason && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-xs leading-5 text-warning-text"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  {t('appliancesModule.drawer.requiresAttention')}
                </p>
                <p className="mt-0.5">{attentionReason}</p>
              </div>
            </div>
          )}

          {/* Appliance Identity & Warranty Summary */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary" pill={false} className="tabular-nums">
                  {appliance.applianceCode}
                </Badge>
                <Badge variant="neutral" pill={false}>
                  <Tv className="h-3 w-3" aria-hidden="true" />
                  {getApplianceTypeLabel(appliance.applianceType, t)}
                </Badge>
              </div>

              <Badge
                variant={
                  warrantyStatus === 'Under Warranty' ? 'success' : 'neutral'
                }
                dot
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {getApplianceWarrantyLabel(warrantyStatus, t)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.brandAndModel')}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-text-primary">
                  {appliance.brand} · {appliance.model}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.serialNumber')}
                </p>
                <p className="mt-0.5 text-sm font-medium text-text-primary tabular-nums">
                  {appliance.serialNumber ??
                    t('appliancesModule.drawer.notProvided')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-border-default pt-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.purchaseDate')}
                </p>
                <p className="mt-0.5 font-medium text-text-primary tabular-nums">
                  {formatApplianceLocaleDate(
                    appliance.purchaseDate,
                    t,
                    locale
                  )}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.installedDate')}
                </p>
                <p className="mt-0.5 font-medium text-text-primary tabular-nums">
                  {formatApplianceLocaleDate(
                    appliance.installationDate,
                    t,
                    locale
                  )}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.warrantyStart')}
                </p>
                <p className="mt-0.5 font-medium text-text-primary tabular-nums">
                  {formatApplianceLocaleDate(
                    appliance.warrantyStartDate,
                    t,
                    locale
                  )}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">
                  {t('appliancesModule.drawer.warrantyExpiry')}
                </p>
                <p
                  className={cn(
                    'mt-0.5 font-semibold tabular-nums',
                    expiringSoon
                      ? 'text-warning-text'
                      : warrantyStatus === 'Under Warranty'
                        ? 'text-success-text'
                        : 'text-text-secondary'
                  )}
                >
                  {formatApplianceLocaleDate(
                    appliance.warrantyExpiryDate,
                    t,
                    locale
                  )}
                </p>
              </div>
            </div>

            <div className="border-t border-border-default pt-3">
              <p className="flex items-start gap-1.5 text-xs leading-5 text-text-secondary">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-text-primary">
                    {t('appliancesModule.drawer.installationAddress')}
                  </strong>{' '}
                  {appliance.installationAddress}
                </span>
              </p>
            </div>

            {appliance.notes && (
              <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                <strong className="font-medium text-text-primary">
                  {t('appliancesModule.drawer.note')}
                </strong>{' '}
                {appliance.notes}
              </p>
            )}
          </section>

          {/* Linked Customer Block */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="h-4 w-4 text-primary-600" aria-hidden="true" />
              {t('appliancesModule.drawer.linkedCustomer')}
            </h3>

            {customer ? (
              <div className="space-y-2.5 rounded-xl border border-border-default bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-text-primary">
                        {customer.name}
                      </p>
                      <Badge
                        variant={
                          customer.status === 'Active' ? 'success' : 'neutral'
                        }
                        dot
                      >
                        {getApplianceCustomerStatusLabel(customer.status, t)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                      {customer.customerCode} ·{' '}
                      {getApplianceAreaLabel(customer.area, t)},{' '}
                      {t('customers.dhakaCityLabel')}
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t(
                      'appliancesModule.drawer.openInCustomersAria',
                      { name: customer.name }
                    )}
                    rightIcon={
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => {
                      onClose();
                      onNavigateToCustomer(customer.id);
                    }}
                  >
                    {t('appliancesModule.drawer.openInCustomers')}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <a
                    href={toBdTelHref(customer.phone)}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {formatPhone(customer.phone)}
                  </a>

                  {customer.alternativePhone && (
                    <a
                      href={toBdTelHref(customer.alternativePhone)}
                      className="inline-flex items-center gap-1.5 font-medium text-text-secondary hover:text-primary-600 hover:underline tabular-nums"
                    >
                      <Phone
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {t('appliancesModule.drawer.altPhonePrefix')}{' '}
                      {formatPhone(customer.alternativePhone)}
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-5 text-center text-xs text-text-muted">
                {t('appliancesModule.drawer.unresolvedCustomer', {
                  id: appliance.customerId,
                })}
              </div>
            )}
          </section>

          {/* Service History */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Briefcase
                  className="h-4 w-4 text-primary-600"
                  aria-hidden="true"
                />
                {t('appliancesModule.drawer.recentServiceHistory', {
                  count: formatNumber(appliance.serviceHistory.length),
                })}
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-text-muted tabular-nums">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {t('appliancesModule.drawer.lastServicePrefix')}{' '}
                {formatApplianceLocaleDate(
                  appliance.lastServiceDate,
                  t,
                  locale
                )}
              </span>
            </div>

            {appliance.serviceHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center text-xs text-text-muted">
                {t('appliancesModule.drawer.noServiceHistory')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {appliance.serviceHistory.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-border-default bg-surface p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-text-primary tabular-nums">
                          {item.jobNumber}
                        </span>
                        <Badge variant="neutral" pill={false}>
                          {getApplianceServiceTypeLabel(item.serviceType, t)}
                        </Badge>
                        <span className="text-xs text-text-muted tabular-nums">
                          · {formatApplianceLocaleDate(item.date, t, locale)}
                        </span>
                      </div>

                      <Badge variant={jobStatusVariantMap[item.status]} dot>
                        {getApplianceJobStatusLabel(item.status, t)}
                      </Badge>
                    </div>

                    <p className="text-xs leading-5 text-text-secondary">
                      {item.workSummary}
                    </p>

                    <div className="flex items-center justify-between border-t border-subtle pt-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-text-muted">
                        <Wrench className="h-3 w-3" aria-hidden="true" />
                        {item.technicianName}
                      </span>
                      <span className="font-semibold text-text-primary tabular-nums">
                        {formatCurrency(item.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </ModalBody>
      )}
    </Modal>
  );
}
