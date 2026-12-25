import { useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Briefcase,
  Calendar,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Tv,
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
import { resolveCustomersErrorMessage } from '../services/customersApi';
import type { CustomerJobStatus, CustomerRecord } from '../types/customer.types';
import {
  formatCustomerDateLabel,
  getCustomerApplianceLabel,
  getCustomerJobStatusLabel,
  getCustomerStatusLabel,
  getLocalizedDhakaArea,
  getWarrantyStatusLabel,
} from '../utils/customerL10n';

export interface CustomerDetailsDrawerProps {
  customer: CustomerRecord | null;
  onClose: () => void;
  onNewJobClick: () => void;
  onToggleCustomerStatus: (customer: CustomerRecord) => void | Promise<void>;
  isLiveMode?: boolean;
  canManageStatus?: boolean;
  isUpdatingStatus?: boolean;
  statusError?: string | null;
  onClearStatusError?: () => void;
}

const jobStatusVariantMap: Record<CustomerJobStatus, BadgeVariant> = {
  Pending: 'warning',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'warning',
  Completed: 'success',
  Cancelled: 'danger',
};

export function CustomerDetailsDrawer({
  customer,
  onClose,
  onNewJobClick,
  onToggleCustomerStatus,
  isLiveMode = false,
  canManageStatus = true,
  isUpdatingStatus = false,
  statusError = null,
  onClearStatusError,
}: CustomerDetailsDrawerProps) {
  const { locale, t, formatCurrency, formatNumber, formatPhone } = useI18n();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [localUpdating, setLocalUpdating] = useState(false);
  const [localStatusError, setLocalStatusError] = useState<string | null>(null);

  const isArchived = customer?.status === 'Archived';
  const busy = isUpdatingStatus || localUpdating;
  const activeStatusError = statusError || localStatusError;

  const handleConfirmStatusToggle = async () => {
    if (!customer || busy) return;
    if (!isLiveMode) {
      onToggleCustomerStatus(customer);
      setConfirmOpen(false);
      return;
    }

    setLocalUpdating(true);
    setLocalStatusError(null);
    onClearStatusError?.();
    try {
      await onToggleCustomerStatus(customer);
      setConfirmOpen(false);
    } catch (err) {
      setLocalStatusError(resolveCustomersErrorMessage(err, t));
    } finally {
      setLocalUpdating(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(customer)}
        onClose={() => {
          if (busy) return;
          setConfirmOpen(false);
          setLocalStatusError(null);
          onClearStatusError?.();
          onClose();
        }}
        variant="drawer"
        size="lg"
        title={customer ? customer.name : t('customers.drawer.fallbackTitle')}
        description={
          customer
            ? t('customers.drawer.codeLocationSubtitle', {
                code: customer.customerCode,
                area: getLocalizedDhakaArea(customer.area, t),
                city: t('customers.dhakaCityLabel'),
              })
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {customer && canManageStatus ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={
                  isArchived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
                onClick={() => {
                  setLocalStatusError(null);
                  onClearStatusError?.();
                  setConfirmOpen(true);
                }}
              >
                {isArchived
                  ? t('customers.drawer.reactivateButton')
                  : t('customers.drawer.archiveButton')}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmOpen(false);
                  onClose();
                }}
              >
                {t('common.close')}
              </Button>
              <Button
                variant="primary"
                disabled={isArchived}
                title={
                  isArchived
                    ? t('customers.drawer.disabledNewJobTitle')
                    : undefined
                }
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => {
                  onClose();
                  onNewJobClick();
                }}
              >
                {t('topbar.newJobButton')}
              </Button>
            </div>
          </div>
        }
      >
        {customer && (
          <ModalBody className="space-y-6">
            {isArchived && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-xs leading-5 text-warning-text"
              >
                <Archive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {t('customers.drawer.archivedBannerTitle')}
                  </p>
                  <p className="mt-0.5">
                    {t('customers.drawer.archivedBannerBody')}
                  </p>
                </div>
              </div>
            )}

            {/* Contact & Address Block */}
            <section className="rounded-xl border border-border-default bg-canvas p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={customer.status === 'Active' ? 'success' : 'neutral'}
                    dot
                  >
                    {getCustomerStatusLabel(customer.status, t)}
                  </Badge>
                  {customer.isNewThisMonth && (
                    <Badge variant="primary" pill={false}>
                      {t('customers.drawer.newThisMonthBadge')}
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-text-muted">
                  {t('customers.drawer.lastServiceLabel', {
                    date: formatCustomerDateLabel(
                      customer.lastServiceDate,
                      t,
                      locale
                    ),
                  })}
                </span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href={toBdTelHref(customer.phone)}
                    className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {formatPhone(customer.phone)}
                  </a>

                  {customer.alternativePhone && (
                    <a
                      href={toBdTelHref(customer.alternativePhone)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary-600 hover:underline tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {t('customers.list.altPhonePrefix')}{' '}
                      {formatPhone(customer.alternativePhone)}
                    </a>
                  )}
                </div>

                <p className="flex items-start gap-1.5 text-xs leading-5 text-text-secondary">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-text-primary">
                      {getLocalizedDhakaArea(customer.area, t)}:
                    </strong>{' '}
                    {customer.address}
                  </span>
                </p>

                {customer.notes && (
                  <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                    <strong className="font-medium text-text-primary">
                      {t('customers.drawer.noteLabel')}
                    </strong>{' '}
                    {customer.notes}
                  </p>
                )}
              </div>
            </section>

            {/* Mini Key Metrics */}
            <section
              aria-label={t('customers.drawer.metricsAriaLabel')}
              className="grid grid-cols-3 gap-3"
            >
              <div className="rounded-xl border border-border-default bg-surface p-3.5">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('customers.list.columns.appliances')}
                </p>
                <p className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                  {formatNumber(customer.appliances.length)}
                </p>
              </div>

              <div className="rounded-xl border border-border-default bg-surface p-3.5">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('customers.list.columns.totalJobs')}
                </p>
                <p className="mt-1 text-lg font-bold text-text-primary tabular-nums">
                  {formatNumber(customer.totalJobs)}
                </p>
              </div>

              <div className="rounded-xl border border-border-default bg-surface p-3.5">
                <p className="text-[11px] font-medium text-text-muted">
                  {t('customers.list.columns.outstandingDue')}
                </p>
                <p
                  className={cn(
                    'mt-1 text-lg font-bold tabular-nums',
                    customer.outstandingDue > 0
                      ? 'text-danger-text'
                      : 'text-success-text'
                  )}
                >
                  {formatCurrency(customer.outstandingDue)}
                </p>
              </div>
            </section>

            {/* Registered Appliances */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                  <Tv className="h-4 w-4 text-primary-600" aria-hidden="true" />
                  {t('customers.drawer.appliancesHeading', {
                    count: formatNumber(customer.appliances.length),
                  })}
                </h3>
              </div>

              {customer.appliances.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center text-xs text-text-muted">
                  {isLiveMode
                    ? t('customers.live.noAppliancesLive')
                    : t('customers.drawer.noAppliances')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {customer.appliances.map((appliance) => (
                    <div
                      key={appliance.id}
                      className="rounded-xl border border-border-default bg-surface p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="neutral" pill={false}>
                            {getCustomerApplianceLabel(appliance.category, t)}
                          </Badge>
                          <span className="text-sm font-medium text-text-primary">
                            {appliance.brandModel}
                          </span>
                        </div>

                        <Badge
                          variant={
                            appliance.warrantyStatus === 'In Warranty'
                              ? 'success'
                              : 'neutral'
                          }
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {getWarrantyStatusLabel(appliance.warrantyStatus, t)}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                        <span className="tabular-nums">
                          {t('customers.drawer.serialLabel')}{' '}
                          <strong className="font-medium text-text-secondary">
                            {appliance.serialNumber}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {t('customers.drawer.installedLabel')}{' '}
                          {formatCustomerDateLabel(
                            appliance.installedDate,
                            t,
                            locale
                          )}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Service History */}
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Briefcase className="h-4 w-4 text-primary-600" aria-hidden="true" />
                {t('customers.drawer.serviceHistoryHeading', {
                  count: formatNumber(customer.recentHistory.length),
                })}
              </h3>

              {customer.recentHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center text-xs text-text-muted">
                  {t('customers.drawer.noServiceHistory')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {customer.recentHistory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border-default bg-surface p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-text-primary tabular-nums">
                            {item.jobNumber}
                          </span>
                          <span className="text-xs text-text-muted">
                            · {formatCustomerDateLabel(item.dateLabel, t, locale)}
                          </span>
                        </div>

                        <Badge variant={jobStatusVariantMap[item.status]} dot>
                          {getCustomerJobStatusLabel(item.status, t)}
                        </Badge>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-text-primary">
                          {item.applianceLabel}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-text-secondary">
                          {item.workSummary}
                        </p>
                      </div>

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

      {/* Archive / Reactivate Confirmation Dialog */}
      <Modal
        open={confirmOpen && Boolean(customer)}
        onClose={() => {
          if (busy) return;
          setLocalStatusError(null);
          onClearStatusError?.();
          setConfirmOpen(false);
        }}
        closeOnBackdrop={!busy}
        title={
          isArchived
            ? t('customers.drawer.confirmReactivateTitle')
            : t('customers.drawer.confirmArchiveTitle')
        }
        description={
          customer ? `${customer.name} (${customer.customerCode})` : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                if (busy) return;
                setLocalStatusError(null);
                onClearStatusError?.();
                setConfirmOpen(false);
              }}
              disabled={busy}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant={isArchived ? 'primary' : 'danger'}
              onClick={() => void handleConfirmStatusToggle()}
              disabled={busy}
            >
              {busy
                ? t('customers.live.updatingStatusButton')
                : isArchived
                  ? t('customers.drawer.confirmReactivateButton')
                  : t('customers.drawer.confirmArchiveButton')}
            </Button>
          </>
        }
      >
        <ModalBody className="space-y-3">
          <p className="text-sm leading-6 text-text-secondary">
            {isArchived
              ? t('customers.drawer.confirmReactivateBody')
              : t('customers.drawer.confirmArchiveBody')}
          </p>

          {activeStatusError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs leading-5 text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{activeStatusError}</span>
            </div>
          )}
        </ModalBody>
      </Modal>
    </>
  );
}
